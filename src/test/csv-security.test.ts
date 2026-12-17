import { describe, expect, it } from "vitest";
import { buildSafeCsv, csvCell } from "@/lib/csv";

describe("safe exports for administrators and sellers", () => {
  it.each(["=HYPERLINK(\"evil\")", "+SUM(1)", "-1+2", "@SUM(1)", "  =1", "\t=1", "\r=1", "\n=1"]) (
    "neutralizes formula-leading input %j", (value) => {
      expect(csvCell(value)).toBe(`"'${value.replace(/"/g, '""')}"`);
    },
  );
  it("keeps embedded delimiters, quotes and line breaks inside a single cell", () => {
    expect(buildSafeCsv([["Ana;Silva", 'Ana "Silva"', "Ana\nSilva"]])).toBe('"Ana;Silva";"Ana ""Silva""";"Ana\nSilva"');
  });
  it("preserves normal enrollment data and empty discounts", () => {
    expect(buildSafeCsv([["Nome", "Parcela", "Valor", "Desconto"], ["Ana", 2, "190.00", null]]))
      .toBe('"Nome";"Parcela";"Valor";"Desconto"\r\n"Ana";"2";"190.00";""');
  });
});