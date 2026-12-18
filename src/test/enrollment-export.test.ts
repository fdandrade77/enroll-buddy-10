import { describe, expect, it } from "vitest";
import { enrollmentExportCsv, readExportPages } from "@/lib/enrollment-export";

describe("complete filtered enrollment export", () => {
  const enrollment = (i: number) => ({ id: String(i), nome_completo: `Aluno ${i}`, status: i < 38 ? "pago" : "nao_pago", tipo_pagamento: "parcelado", valor_total: 1200, quantidade_parcelas: 12, cursos: { valor_total: 1200 } });
  it("exports all 126 filtered students, including the 88 unpaid students", () => {
    const students = Array.from({ length: 126 }, (_, i) => enrollment(i));
    const paid = students.slice(0, 38).map((m) => ({ matricula_id: m.id, status: "pago", numero_parcela: 1, valor_parcela_curso: 100 }));
    const lines = enrollmentExportCsv(students, paid).split("\r\n");
    expect(lines).toHaveLength(127);
    expect(lines.filter((line) => line.endsWith('"Não pago"'))).toHaveLength(88);
    expect(lines[126]).toBe('"Aluno 125";"";"";"";"Não pago"');
  });
  it("includes unpaid cash payments and paid enrollments without commission records", () => {
    const csv = enrollmentExportCsv([{ ...enrollment(40), tipo_pagamento: "a_vista" }, enrollment(0)], []);
    expect(csv.split("\r\n")).toHaveLength(3);
    expect(csv).toContain('"Aluno 40";"";"";"";"Não pago"');
    expect(csv).toContain('"Aluno 0";"";"";"";"Pago"');
  });
  it("preserves every paid installment and its discount", () => {
    const csv = enrollmentExportCsv([{ ...enrollment(0), valor_total: 1080 }], [1, 2].map((n) => ({ matricula_id: "0", status: "pago", numero_parcela: n, valor_parcela_curso: 90 })));
    expect(csv).toContain('"Aluno 0";"1";"90.00";"10.00";"Pago"');
    expect(csv).toContain('"Aluno 0";"2";"90.00";"10.00";"Pago"');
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