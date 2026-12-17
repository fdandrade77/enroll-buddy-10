import { createClient } from 'npm:@supabase/supabase-js@2.49.1'
import { z } from 'npm:zod@3.24.2'
import { sendTemplateEmail } from '../_shared/transactional-email-templates/send-email.ts'

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const NotificationSchema = z.object({
  record: z.object({ id: z.string().uuid() }),
})

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "method not allowed" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = req.headers.get("x-notification-token");
    if (!token || !z.string().uuid().safeParse(token).success) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const parsed = NotificationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return new Response(JSON.stringify({ error: "invalid payload" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminEmailFallback = Deno.env.get("ADMIN_EMAIL");
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    // A per-enrollment credential generated only by the database trigger.
    const { data: job, error: jobError } = await supabase
      .from("matricula_notification_jobs")
      .select("matricula_id")
      .eq("matricula_id", parsed.data.record.id)
      .eq("token", token)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (jobError || !job) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    // Never trust supplied student, seller or course details.
    const { data: record, error: recordError } = await supabase.from("matriculas")
      .select("id,nome_completo,curso_id,vendedor_id,cpf,email,whatsapp,data_vencimento,tipo_pagamento,quantidade_parcelas,valor_total")
      .eq("id", job.matricula_id).single();
    if (recordError || !record) {
      return new Response(JSON.stringify({ error: "enrollment unavailable" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Read recipient(s) from configuracoes table; fallback to ADMIN_EMAIL secret
    let recipientsRaw = "";
    const { data: cfg } = await supabase
      .from("configuracoes")
      .select("valor")
      .eq("chave", "notification_email")
      .maybeSingle();
    if (cfg?.valor) recipientsRaw = cfg.valor;
    if (!recipientsRaw && adminEmailFallback) recipientsRaw = adminEmailFallback;

    const recipients = recipientsRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (recipients.length === 0) {
      console.error("No notification recipient configured");
      return new Response(JSON.stringify({ ok: false, error: "no recipient" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch curso name
    let cursoNome = "—";
    if (record.curso_id) {
      const { data: curso } = await supabase
        .from("cursos")
        .select("nome")
        .eq("id", record.curso_id)
        .single();
      if (curso) cursoNome = curso.nome;
    }

    // Fetch vendedor (codigo_ref + nome via profile)
    let vendedorLabel = "—";
    if (record.vendedor_id) {
      const { data: vendedor } = await supabase
        .from("vendedores")
        .select("codigo_ref, user_id")
        .eq("id", record.vendedor_id)
        .single();
      if (vendedor) {
        let vendedorNome = "";
        const { data: prof } = await supabase
          .from("profiles")
          .select("nome")
          .eq("user_id", vendedor.user_id)
          .maybeSingle();
        if (prof?.nome) vendedorNome = prof.nome;
        vendedorLabel = vendedorNome
          ? `${vendedorNome} (${vendedor.codigo_ref})`
          : vendedor.codigo_ref;
      }
    }

    const tipoPagamento =
      record.tipo_pagamento === "a_vista"
        ? "À Vista"
        : `Parcelado (${record.quantidade_parcelas}x)`;

    const valorFormatado = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(record.valor_total);

    const vencimentoFormatado = record.data_vencimento
      ? new Date(record.data_vencimento + "T00:00:00").toLocaleDateString("pt-BR")
      : "—";

    const templateData = {
      nome: record.nome_completo,
      curso: cursoNome,
      cpf: record.cpf ?? '—',
      email: record.email ?? '—',
      whatsapp: record.whatsapp ?? '—',
      vencimento: vencimentoFormatado,
      pagamento: tipoPagamento,
      valorTotal: valorFormatado,
      vendedor: vendedorLabel,
    }

    const results = []
    for (let index = 0; index < recipients.length; index += 1) {
      const result = await sendTemplateEmail('nova-matricula', recipients[index], {
        templateData,
        idempotencyKey: `nova-matricula-${record.id}-${index}`,
      })
      results.push(result)
    }

    // Consume authorization after a successful, idempotent delivery.
    await supabase.from("matricula_notification_jobs").delete().eq("matricula_id", record.id).eq("token", token);
    console.log('Matricula notification processed', {
      matricula_id: record.id,
      sent: results.length,
    })

    return new Response(JSON.stringify({ ok: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in notify-matricula:", error);
    return new Response(JSON.stringify({ ok: false, error: "send failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
