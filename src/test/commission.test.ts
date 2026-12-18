import { describe, expect, it } from "vitest";
import { enrollmentCommission, enrollmentInstallmentValue, sellerNetCommission } from "@/lib/commission";

const enrollment = (status: string, modelo = "parcelado") => ({
  status,
  tipo_pagamento: "parcelado",
  valor_total: 1920,
  quantidade_parcelas: 10,
  cursos: { comissao_primeira_parcela: 150 },
  vendedores: { modelo_comissao: modelo, comissao_percentual: 15 },
});

describe("commission from the enrollment payment button", () => {
  it("adds 15% of one installment when a percentage enrollment is paid", () => {
    expect(enrollmentCommission(enrollment("pago"))).toBe(28.8);
  });

  it("gives no percentage commission when the enrollment is not paid", () => {
    expect(enrollmentCommission(enrollment("nao_pago"))).toBe(0);
  });

  it("uses the fixed course commission for a paid fixed-model enrollment", () => {
    expect(enrollmentCommission(enrollment("pago", "fixo"))).toBe(150);
  });

  it("earns one fixed commission per sale even without payment", () => {
    expect(enrollmentCommission(enrollment("nao_pago", "fixo"))).toBe(150);
    const sales = [enrollment("pago", "fixo"), enrollment("nao_pago", "fixo")];
    expect(sales.reduce((total, sale) => total + enrollmentCommission(sale), 0)).toBe(300);
  });

  it("preserves fixed commission when payment is removed, including the seller dashboard override", () => {
    const sale = enrollment("pago", "fixo");
    expect(enrollmentCommission({ ...sale, status: "nao_pago", vendedores: undefined }, sale.vendedores)).toBe(150);
  });

  it("uses the full amount for a cash payment", () => {
    const cash = { ...enrollment("pago"), tipo_pagamento: "a_vista", quantidade_parcelas: null };
    expect(enrollmentInstallmentValue(cash)).toBe(1920);
    expect(enrollmentCommission(cash)).toBe(288);
  });

  it("deducts the informed monthly traffic from the seller commission", () => {
    expect(sellerNetCommission(28.8, 10)).toBe(18.8);
    expect(sellerNetCommission(28.8, 0)).toBe(28.8);
  });
});
