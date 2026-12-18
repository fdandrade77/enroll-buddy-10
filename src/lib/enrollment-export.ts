import { buildSafeCsv } from "./csv";
import { enrollmentInstallmentValue } from "./commission";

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

export function enrollmentExportCsv(matriculas: any[]): string {
  const rows: (string | number)[][] = [];
  for (const m of matriculas) {
    const qtd = m.tipo_pagamento === "a_vista" ? 1 : (m.quantidade_parcelas ?? 1);
    const desconto = Math.max(0, Number(m.cursos?.valor_total ?? m.valor_total) - Number(m.valor_total)) / qtd;
    const pago = m.status === "pago";
    const status = pago ? "Pago" : "Não pago";

    rows.push([
      m.nome_completo,
      pago ? 1 : "",
      pago ? enrollmentInstallmentValue(m).toFixed(2) : "",
      desconto > 0 ? desconto.toFixed(2) : "",
      status,
    ]);
  }
  return buildSafeCsv([["Nome", "Número da parcela paga", "Valor da parcela paga", "Desconto", "Status"], ...rows]);
}
