/** Quote every cell and make user-supplied formulas inert in spreadsheets. */
export function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (/^[\s\uFEFF]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildSafeCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
}