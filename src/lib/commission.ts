const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Value of the single installment represented by the enrollment's paid status. */
export function enrollmentInstallmentValue(matricula: any): number {
  const quantidade = matricula.tipo_pagamento === "a_vista"
    ? 1
    : Math.max(1, Number(matricula.quantidade_parcelas ?? 1));
  return Number(matricula.valor_total) / quantidade;
}

/**
 * A paid enrollment generates one commission; an unpaid enrollment generates none.
 * Fixed sellers use the course commission, while percentage sellers use one installment.
 */
export function enrollmentCommission(matricula: any, vendedor = matricula.vendedores): number {
  if (matricula.status !== "pago") return 0;

  if ((vendedor?.modelo_comissao ?? "fixo") === "fixo") {
    return roundMoney(Number(matricula.cursos?.comissao_primeira_parcela ?? 0));
  }

  const percentual = Number(vendedor?.comissao_percentual ?? 15);
  return roundMoney(enrollmentInstallmentValue(matricula) * percentual / 100);
}

/** Monthly traffic is the only deduction in the seller settlement. */
export function sellerNetCommission(comissao: number, trafego: number): number {
  return roundMoney(comissao - trafego);
}
