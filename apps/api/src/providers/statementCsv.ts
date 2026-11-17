import type { NormalizedRecordInput } from "@afi/shared-types";
import { CSV_MAX_ROWS } from "@afi/validation";
import { looksLikeText, parseCsv } from "../lib/csv.js";

const HEADERS = {
  date: ["date", "txn date", "transaction date", "value date", "posting date", "tran date"],
  description: ["description", "narration", "details", "particulars", "remarks", "transaction details"],
  amount: ["amount", "amount (inr)", "amount(inr)", "amt", "transaction amount"],
  debit: ["debit", "withdrawal", "withdrawal amt", "withdrawal amount", "withdrawal amt.", "dr", "debit amount"],
  credit: ["credit", "deposit", "deposit amt", "deposit amount", "deposit amt.", "cr", "credit amount"],
  type: ["type", "dr/cr", "cr/dr", "debit/credit", "transaction type"],
  category: ["category"],
} as const;

type Col = keyof typeof HEADERS;

export class CsvFormatError extends Error {}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function validDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1) return null;
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d > dim) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD/MM/YY, DD-Mon-YYYY and DD Mon YYYY. Indian day-first order. */
export function parseStatementDate(raw: string): string | null {
  const v = raw.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v);
  if (m) {
    const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return validDate(y, Number(m[2]), Number(m[1]));
  }
  m = /^(\d{1,2})[\s/-]([A-Za-z]{3})[A-Za-z]*[\s/-](\d{2}|\d{4})$/.exec(v);
  if (m) {
    const month = MONTHS[m[2]!.toLowerCase()];
    if (!month) return null;
    const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return validDate(y, month, Number(m[1]));
  }
  return null;
}

/**
 * Parses a money string into integer paise using string arithmetic only, so
 * "1,234.50" becomes 123450 exactly (DATA-1). Returns a signed value.
 */
export function parseAmountToPaise(raw: string): number | null {
  let v = raw.trim().replace(/[₹,\s]|INR|Rs\.?/gi, "");
  if (v === "" || v === "-") return null;
  let sign = 1;
  if (/^\(.*\)$/.test(v)) {
    sign = -1;
    v = v.slice(1, -1);
  }
  const suffix = /(dr|cr)$/i.exec(v);
  if (suffix) {
    if (suffix[1]!.toLowerCase() === "dr") sign = -sign;
    v = v.slice(0, -2);
  }
  if (v.startsWith("-")) {
    sign = -sign;
    v = v.slice(1);
  } else if (v.startsWith("+")) v = v.slice(1);
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(v);
  if (!m) return null;
  const paise = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return sign * paise;
}

/** Neutralises spreadsheet formula injection and trims noise. */
export function cleanDescription(raw: string): string {
  return raw.replace(/^[=+@\t\r-]+/, "").replace(/\s+/g, " ").trim().slice(0, 140);
}

const CATEGORY_RULES: Array<[RegExp, string]> = [
  [/salary|payroll|stipend/i, "Income"],
  [/swiggy|zomato|restaurant|cafe|starbucks|domino|blinkit|zepto|bigbasket|grocer/i, "Food"],
  [/uber|ola|rapido|metro|irctc|petrol|fuel|fastag|redbus/i, "Transport"],
  [/rent|landlord|maintenance/i, "Housing"],
  [/electric|bescom|broadband|jio|airtel|vodafone|\bvi\b|water bill|gas bill|recharge/i, "Utilities"],
  [/netflix|spotify|hotstar|prime video|youtube premium|subscription/i, "Subscriptions"],
  [/amazon|flipkart|myntra|ajio|meesho|nykaa/i, "Shopping"],
  [/pharma|hospital|clinic|apollo|medplus|1mg|doctor/i, "Health"],
  [/\bsip\b|mutual fund|recurring deposit|\brd\b|fixed deposit|\bppf\b|savings transfer/i, "Savings"],
  [/self transfer|own account|to self/i, "Transfer"],
  [/\bemi\b|loan/i, "Loan EMI"],
];

export function guessCategory(description: string, direction: "credit" | "debit"): string {
  for (const [re, category] of CATEGORY_RULES) {
    if (re.test(description)) {
      if (direction === "credit" && category !== "Income" && category !== "Transfer") continue;
      return category;
    }
  }
  return direction === "credit" ? "Income" : "Other";
}

function findColumns(header: string[]): Partial<Record<Col, number>> {
  const normalized = header.map((h) => h.trim().toLowerCase().replace(/\s+/g, " "));
  const out: Partial<Record<Col, number>> = {};
  for (const col of Object.keys(HEADERS) as Col[]) {
    const idx = normalized.findIndex((h) => (HEADERS[col] as readonly string[]).includes(h));
    if (idx >= 0) out[col] = idx;
  }
  return out;
}

export interface ParsedStatement {
  records: NormalizedRecordInput[];
  rowErrors: { row: number; message: string }[];
  rowCount: number;
}

/**
 * Turns an uploaded statement CSV into normalized record inputs. Errors are
 * per row and never echo cell contents back (they may contain account data).
 */
export function parseStatementCsv(fileName: string, content: string): ParsedStatement {
  if (!looksLikeText(content)) throw new CsvFormatError("This does not look like a text CSV file.");
  const { rows, truncated } = parseCsv(content, CSV_MAX_ROWS);
  if (truncated) throw new CsvFormatError(`The file has more than ${CSV_MAX_ROWS} rows. Split it and import each part.`);
  if (rows.length < 2) throw new CsvFormatError("The file needs a header row and at least one transaction.");

  const cols = findColumns(rows[0]!);
  if (cols.date === undefined) throw new CsvFormatError("Could not find a Date column.");
  if (cols.description === undefined) throw new CsvFormatError("Could not find a Description (or Narration) column.");
  if (cols.amount === undefined && cols.debit === undefined && cols.credit === undefined) {
    throw new CsvFormatError("Could not find an Amount column, or Debit and Credit columns.");
  }

  const records: NormalizedRecordInput[] = [];
  const rowErrors: { row: number; message: string }[] = [];
  const seen = new Map<string, number>();

  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r]!;
    const rowNo = r + 1; // 1-based including header, matches spreadsheet row numbers
    const cell = (c: Col) => (cols[c] === undefined ? "" : (cells[cols[c]!] ?? "").trim());

    const occurredAt = parseStatementDate(cell("date"));
    if (!occurredAt) {
      rowErrors.push({ row: rowNo, message: "Unrecognised date" });
      continue;
    }
    const description = cleanDescription(cell("description"));
    if (!description) {
      rowErrors.push({ row: rowNo, message: "Missing description" });
      continue;
    }

    let signed: number | null = null;
    if (cols.debit !== undefined || cols.credit !== undefined) {
      const debit = cell("debit") ? parseAmountToPaise(cell("debit")) : null;
      const credit = cell("credit") ? parseAmountToPaise(cell("credit")) : null;
      if (debit && Math.abs(debit) > 0) signed = -Math.abs(debit);
      else if (credit && Math.abs(credit) > 0) signed = Math.abs(credit);
    }
    if (signed === null && cols.amount !== undefined) {
      signed = parseAmountToPaise(cell("amount"));
      const type = cell("type").toLowerCase();
      if (signed !== null && type) {
        if (/^(dr|debit|d|withdrawal)$/.test(type)) signed = -Math.abs(signed);
        else if (/^(cr|credit|c|deposit)$/.test(type)) signed = Math.abs(signed);
      }
    }
    if (signed === null || signed === 0) {
      rowErrors.push({ row: rowNo, message: "Missing or unreadable amount" });
      continue;
    }
    if (Math.abs(signed) > 100_000_000_00) {
      rowErrors.push({ row: rowNo, message: "Amount looks implausible" });
      continue;
    }

    const direction = signed < 0 ? "debit" : "credit";
    const amountMinor = Math.abs(signed);
    const provided = cleanDescription(cell("category")).slice(0, 60);
    const category = provided || guessCategory(description, direction);

    const identity = `${occurredAt}|${amountMinor}|${direction}|${description.toLowerCase()}`;
    const occurrence = seen.get(identity) ?? 0;
    seen.set(identity, occurrence + 1);

    records.push({
      occurredAt,
      amountMinor,
      direction,
      description,
      category,
      tag: null,
      sourceRef: `${fileName}#row${rowNo}`,
      occurrence,
    });
  }

  return { records, rowErrors, rowCount: rows.length - 1 };
}
