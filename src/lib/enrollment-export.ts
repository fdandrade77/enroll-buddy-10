import { buildSafeCsv } from "./csv";

/** Read until empty, including when the service returns less than the requested page. */
export async function readExportPages<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + 499);
    if (error) throw error;
    if (!data?.length) return rows;
    rows.push(...data);
  }
}

export function enrollmentExportCsv(matriculas: any[], comissoesParcelas: any[]): string {
  const rows: (string | number)[][] = [];
  for (const m of matriculas) {
    const parcelas = comissoesParcelas
      .filter((p) => p.matricula_id === m.id && p.status === "pago")
      .sort((a, b) => a.numero_parcela - b.numero_parcela);
    const qtd = m.quantidade_parcelas ?? m.cursos?.max_parcelas ?? 1;
    const desconto = Math.max(0, Number(m.cursos?.valor_total ?? m.valor_total) - Number(m.valor_total)) / qtd;
    const status = m.status === "pago" ? "Pago" : "Não pago";
    if (m.tipo_pagamento === "a_vista" && m.status === "pago") {
      rows.push([m.nome_completo, 1, Number(m.valor_total).toFixed(2), desconto > 0 ? desconto.toFixed(2) : "", status]);
    } else if (m.tipo_pagamento !== "a_vista" && parcelas.length) {
      for (const p of parcelas) {
        rows.push([m.nome_completo, p.numero_parcela, Number(p.valor_parcela_curso).toFixed(2), desconto > 0 ? desconto.toFixed(2) : "", status]);
      }
    } else {
      // No payment is invented: keep the enrollment with empty paid-installment fields.
      rows.push([m.nome_completo, "", "", desconto > 0 ? desconto.toFixed(2) : "", status]);
    }
  }
  return buildSafeCsv([["Nome", "Número da parcela paga", "Valor da parcela paga", "Desconto", "Status"], ...rows]);
}