// Writing and reading CSV text.

/**
 * One CSV cell. Quotes a cell that holds a comma, a quote or a line break, and defuses a cell that a
 * spreadsheet would run as a formula (it starts with = + - @ or a tab or carriage return) by putting an
 * apostrophe in front, except plain numbers.
 * @param {unknown} v
 * @returns {string}
 */
export function csvCell(v) {
  if (v === null || v === undefined) return "";
  let s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * @param {readonly string[]} columns
 * @param {Array<Record<string, unknown>>} rows
 * @returns {string} CSV text with a header line and CRLF line ends (RFC 4180)
 */
export function toCsv(columns, rows) {
  return [columns.join(","), ...rows.map(r => columns.map(c => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
}

/**
 * Parse CSV text (RFC 4180: quoted cells, doubled quotes, line breaks inside quotes). A cell that csvCell
 * defused is restored.
 * @param {string} text
 * @returns {Array<Record<string, string>>} one object per data row, keyed by the header
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").replace(/^'(?=[=+\-@\t\r])/, "")])));
}
