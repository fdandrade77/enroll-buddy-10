import { describe, expect, it } from "vitest";
import { enrollmentExportCsv, readExportPages } from "@/lib/enrollment-export";

describe("complete filtered enrollment export", () => {
  const enrollment = (i: number) => ({ id: String(i), nome_completo: `Aluno ${i}`, status: i < 38 ? "pago" : "nao_pago", tipo_pagamento: "parcelado", valor_total: 1200, quantidade_parcelas: 12, cursos: { valor_total: 1200 } });

  it("exports all 126 filtered students, including the 88 unpaid students", () => {
    const students = Array.from({ length: 126 }, (_, i) => enrollment(i));
    const lines = enrollmentExportCsv(students).split("\r\n");
    expect(lines).toHaveLength(127);
    expect(lines.filter((line) => line.endsWith('"Não pago"'))).toHaveLength(88);
    expect(lines[126]).toBe('"Aluno 125";"";"";"";"Não pago"');
  });

  it("exports one paid installment directly from each paid enrollment", () => {
    const csv = enrollmentExportCsv([{ ...enrollment(40), tipo_pagamento: "a_vista", status: "nao_pago" }, enrollment(0)]);
    expect(csv.split("\r\n")).toHaveLength(3);
    expect(csv).toContain('"Aluno 40";"";"";"";"Não pago"');
    expect(csv).toContain('"Aluno 0";"1";"100.00";"";"Pago"');
  });

  it("uses the enrollment amount and its per-installment discount", () => {
    const csv = enrollmentExportCsv([{ ...enrollment(0), valor_total: 1080 }]);
    expect(csv).toContain('"Aluno 0";"1";"90.00";"10.00";"Pago"');
  });

  it("exports the full amount for a paid cash enrollment", () => {
    const csv = enrollmentExportCsv([{ ...enrollment(0), tipo_pagamento: "a_vista", quantidade_parcelas: null }]);
    expect(csv).toContain('"Aluno 0";"1";"1200.00";"";"Pago"');
  });

  it("reads all pages even when the service caps responses below the requested size", async () => {
    const students = Array.from({ length: 126 }, (_, i) => enrollment(i));
    const result = await readExportPages(async (from) => ({ data: students.slice(from, from + 30), error: null }));
    expect(result).toEqual(students);
  });

  it("does not offer a partial export when a later request fails", async () => {
    await expect(readExportPages(async (from) => from === 0 ? { data: [enrollment(0)], error: null } : { data: null, error: new Error("request failed") })).rejects.toThrow("request failed");
  });
});
