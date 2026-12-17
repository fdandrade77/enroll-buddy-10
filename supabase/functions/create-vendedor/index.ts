import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: roleData } = await adminClient.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").single();
    if (!roleData) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json();
    const { nome, email, password, whatsapp, cpf, chave_pix, cnpj, codigo_ref, modelo_comissao, comissao_percentual, despesa_trafego_padrao, despesa_fateb_padrao } = body;

    if (!nome || !email || !password || !whatsapp || !cpf || !chave_pix || !codigo_ref) {
      return new Response(JSON.stringify({ error: "Missing fields" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Check if user with this email already exists in auth
    const { data: existingUsers } = await adminClient.auth.admin.listUsers();
    const existingUser = existingUsers?.users?.find((u: any) => u.email === email);

    let userId: string;

    if (existingUser) {
      // Reuse existing auth user — update password and metadata
      await adminClient.auth.admin.updateUserById(existingUser.id, {
        password,
        user_metadata: { nome },
      });
      userId = existingUser.id;
    } else {
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { nome },
      });

      if (authError) {
        return new Response(JSON.stringify({ error: "Não foi possível criar a conta. Verifique os dados informados." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      userId = authData.user.id;
    }

    // Create profile
    await adminClient.from("profiles").insert({
      user_id: userId,
      nome,
      email,
    });

    // Assign role
    await adminClient.from("user_roles").insert({ user_id: userId, role: "vendedor" });

    // Create vendedor with senha_gerada
    const { error: vendError } = await adminClient.from("vendedores").insert({
      user_id: userId,
      codigo_ref,
      whatsapp,
      cpf,
      chave_pix,
      cnpj: cnpj || null,
      senha_gerada: password,
      modelo_comissao: modelo_comissao ?? 'fixo',
      comissao_percentual: comissao_percentual ?? 15,
      despesa_trafego_padrao: despesa_trafego_padrao ?? 0,
      despesa_fateb_padrao: despesa_fateb_padrao ?? 0,
    });

    if (vendError) {
      return new Response(JSON.stringify({ error: vendError.code === "23505" ? "Já existe um vendedor com esses dados. Escolha outro código ou confira o cadastro." : "Não foi possível cadastrar o vendedor." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ success: true, user_id: userId }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: "Não foi possível concluir o cadastro. Tente novamente." }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
