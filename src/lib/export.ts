import { taskMinutes } from "@/lib/duration";
import type { Task } from "@/lib/supabase";

export type Cell = string | number;
export type Sheet = { head: string[]; rows: Cell[][] };

/** One row per task. Hours and the date are real numbers so Excel can sum and sort them. */
export function taskSheet(tasks: Task[], head: string[], statusLabel: (s: Task["status"]) => string): Sheet {
  const rows = tasks.map((x): Cell[] => [
    x.task_date,
    x.profiles?.name ?? "",
    x.start_time.slice(0, 5),
    x.end_time.slice(0, 5),
    Math.round((taskMinutes(x) / 60) * 100) / 100,
    x.customer,
    x.description,
    statusLabel(x.status),
    x.lead_note ?? "",
    x.photo_path ? 1 : 0,
  ]);
  return { head, rows };
}

// ---- CSV: ';' + "sep=;" so Excel opens it in columns under any regional setting. BOM keeps UTF-8 accents intact.
const csvCell = (v: Cell) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCsv({ head, rows }: Sheet) {
  const fmt = (r: Cell[]) => r.map((v, c) => csvCell(c === 4 && typeof v === "number" ? v.toFixed(2) : v)).join(";");
  return "\uFEFFsep=;\r\n" + [head, ...rows].map(fmt).join("\r\n");
}

// ---- XLSX: minimal SpreadsheetML written by hand and zipped with fflate (no heavy spreadsheet library).
const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (i: number) => String.fromCharCode(65 + i); // up to 26 columns is plenty here
const serial = (iso: string) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000);
const WIDTHS = [12, 18, 10, 10, 14, 28, 50, 14, 30, 8];
// cell styles: 0 normal, 1 bold header, 2 date, 3 hours 0.00, 4 wrapped text
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

export function sheetXml({ head, rows }: Sheet) {
  const str = (r: number, c: number, v: string, s = 0) => `<c r="${col(c)}${r}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const num = (r: number, c: number, v: number, s: number) => `<c r="${col(c)}${r}" s="${s}"><v>${v}</v></c>`;
  const header = `<row r="1">${head.map((h, c) => str(1, c, h, 1)).join("")}</row>`;
  const body = rows.map((row, i) => {
    const r = i + 2;
    return `<row r="${r}">${row
      .map((v, c) => {
        if (c === 0 && typeof v === "string") return num(r, c, serial(v), 2);
        if (typeof v === "number") return num(r, c, v, c === 4 ? 3 : 0);
        return str(r, c, v, c === 6 || c === 8 ? 4 : 0);
      })
      .join("")}</row>`;
  });
  const cols = `<cols>${WIDTHS.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`;
  const view = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${view}${cols}<sheetData>${header}${body.join("")}</sheetData></worksheet>`;
}

export async function toXlsx(sheet: Sheet, sheetName = "Rekap") {
  const { zipSync, strToU8 } = await import("fflate");
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files = {
    "[Content_Types].xml": `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": STYLES,
    "xl/worksheets/sheet1.xml": sheetXml(sheet),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
