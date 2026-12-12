import {
  ALL_CATEGORIES,
  PAYMENT_METHODS,
  getTodayISO,
} from "../data/constants.js";
import { roundMoney } from "./finance.js";

const CHUNK_SIZE_BYTES = 1024 * 1024; // 1 MB streaming chunks
const MAX_CELL_LENGTH = 2000; // Guard against malformed unclosed quotes

const MONTH_MAP = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * Neutralizes spreadsheet formula injection (CSV cells starting with =, +, -, @, tab, CR).
 */
export function sanitizeCellText(value) {
  const cleaned = String(value ?? "").trim();
  if (!cleaned) return "";
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return cleaned.replace(/^[=+\-@\t\r]+/, "").trim();
  }
  return cleaned;
}

/**
 * Auto-detects the most likely delimiter (comma, semicolon, tab, or pipe) from sample text.
 */
export function detectDelimiter(sampleText) {
  const clean = String(sampleText || "").replace(/^\uFEFF/, "");
  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);

  if (lines.length === 0) return ",";

  const candidates = [",", ";", "\t", "|"];
  let bestDelimiter = ",";
  let bestScore = 0;

  for (const delim of candidates) {
    const counts = lines.map((line) => {
      let inQuotes = false;
      let count = 0;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (!inQuotes && ch === delim) count += 1;
      }
      return count;
    });

    const maxCount = Math.max(...counts);
    if (maxCount === 0) continue;

    // Prefer delimiters that appear consistently across lines
    const nonZeroLines = counts.filter((c) => c > 0).length;
    const score = nonZeroLines * 100 + maxCount;
    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

/**
 * Incremental stateful CSV row parser supporting custom delimiters and chunk boundaries.
 */
function createCsvStreamParser(delimiter = ",") {
  let currentRow = [];
  let currentField = "";
  let inQuotes = false;
  let pendingQuoteInQuotes = false;
  let pendingCR = false;
  let isFirstChunk = true;

  const pushField = () => {
    currentRow.push(currentField);
    currentField = "";
  };

  const pushRowIfNonEmpty = (outRows) => {
    if (currentRow.some((cell) => cell.trim() !== "")) {
      outRows.push(currentRow);
    }
    currentRow = [];
  };

  const feed = (rawChunk) => {
    let chunk = rawChunk;
    if (isFirstChunk) {
      chunk = chunk.replace(/^\uFEFF/, "");
      isFirstChunk = false;
    }

    const completedRows = [];

    for (let i = 0; i < chunk.length; i += 1) {
      const ch = chunk[i];

      if (pendingQuoteInQuotes) {
        pendingQuoteInQuotes = false;
        if (ch === '"') {
          if (currentField.length < MAX_CELL_LENGTH) currentField += '"';
          continue;
        }
        inQuotes = false;
      }

      if (pendingCR) {
        pendingCR = false;
        if (ch === "\n") {
          continue;
        }
      }

      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < chunk.length) {
            if (chunk[i + 1] === '"') {
              if (currentField.length < MAX_CELL_LENGTH) currentField += '"';
              i += 1;
            } else {
              inQuotes = false;
            }
          } else {
            pendingQuoteInQuotes = true;
          }
        } else if (currentField.length < MAX_CELL_LENGTH) {
          currentField += ch;
        }
      } else if (ch === '"') {
        if (currentField === "") {
          inQuotes = true;
        } else if (currentField.length < MAX_CELL_LENGTH) {
          currentField += ch;
        }
      } else if (ch === delimiter) {
        pushField();
      } else if (ch === "\r") {
        pushField();
        pushRowIfNonEmpty(completedRows);
        pendingCR = true;
      } else if (ch === "\n") {
        pushField();
        pushRowIfNonEmpty(completedRows);
      } else if (currentField.length < MAX_CELL_LENGTH) {
        currentField += ch;
      }
    }

    return completedRows;
  };

  const flush = () => {
    pendingQuoteInQuotes = false;
    inQuotes = false;
    const completedRows = [];
    if (currentField !== "" || currentRow.length > 0) {
      pushField();
      pushRowIfNonEmpty(completedRows);
    }
    return completedRows;
  };

  return { feed, flush };
}

/**
 * Parses a full CSV string synchronously with auto-detected delimiter.
 */
export function parseCsvRows(rawText, delimiter) {
  if (!rawText || typeof rawText !== "string") return [];
  const delim = delimiter || detectDelimiter(rawText.slice(0, 8192));
  const parser = createCsvStreamParser(delim);
  const rows = parser.feed(rawText);
  return rows.concat(parser.flush());
}

function normalizeHeader(header) {
  return String(header || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findColumnIndex(headers, aliases, sampleRows = [], validatorFn = null) {
  const matchesValidator = (colIdx) => {
    if (!validatorFn || sampleRows.length === 0) return true;
    const nonEmpty = sampleRows
      .map((r) => r[colIdx])
      .filter((v) => String(v ?? "").trim() !== "");
    if (nonEmpty.length === 0) return true;
    return nonEmpty.some((v) => validatorFn(v));
  };

  // 1. Exact normalized header match
  for (const alias of aliases) {
    for (let i = 0; i < headers.length; i += 1) {
      if (headers[i] === alias && matchesValidator(i)) return i;
    }
  }

  // 2. Whole-word match (prevents "cr" matching "description" or "dr" matching "address")
  for (const alias of aliases) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const wordRegex = new RegExp(`\\b${escaped}\\b`);
    for (let i = 0; i < headers.length; i += 1) {
      if (wordRegex.test(headers[i]) && matchesValidator(i)) return i;
    }
  }

  // 3. Fallback without validator in case sample rows happened to be sparse
  if (validatorFn && sampleRows.length > 0) {
    return findColumnIndex(headers, aliases, [], null);
  }

  return -1;
}

/**
 * Parses common ISO, US/Indian bank, dot-separated, and Kaggle datetime strings into "YYYY-MM-DD".
 */
export function normalizeDateString(rawDate) {
  const input = String(rawDate || "").trim();
  if (!input) return null;

  const datePart = input.split(/[T ]/)[0].trim();

  const validateYMD = (year, month, day) => {
    if (year < 1970 || year > 2100) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const probe = new Date(year, month - 1, day);
    if (
      probe.getFullYear() !== year ||
      probe.getMonth() !== month - 1 ||
      probe.getDate() !== day
    ) {
      return null;
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(
      2,
      "0"
    )}`;
  };

  // YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  let match = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (match) {
    return validateYMD(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, MM/DD/YYYY
  match = datePart.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    const day = second > 12 ? second : first;
    const month = second > 12 ? first : second;
    return validateYMD(year, month, day);
  }

  // Compact YYYYMMDD (e.g. 20261212)
  match = datePart.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) {
    return validateYMD(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  // YYYY-MM or YYYY/MM (month-only datasets)
  match = datePart.match(/^(\d{4})[-/](\d{1,2})$/);
  if (match) {
    return validateYMD(Number(match[1]), Number(match[2]), 1);
  }

  // DD MMM YYYY or DD-MMM-YYYY
  match = input.match(/^(\d{1,2})[-\s]([A-Za-z]+)[-\s,]+\s*(\d{2,4})/);
  if (match) {
    const day = Number(match[1]);
    const month = MONTH_MAP[match[2].toLowerCase()];
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    if (month) return validateYMD(year, month, day);
  }

  // MMM YYYY (e.g. "Dec 2026")
  match = input.match(/^([A-Za-z]+)[-\s,]+(\d{4})$/);
  if (match) {
    const month = MONTH_MAP[match[1].toLowerCase()];
    const year = Number(match[2]);
    if (month) return validateYMD(year, month, 1);
  }

  // MMM DD, YYYY or MMMM DD YYYY (e.g. "Dec 12, 2026" or "January 5 2025")
  match = input.match(/^([A-Za-z]+)[-\s]+(\d{1,2})[,\s]+(\d{2,4})/);
  if (match) {
    const month = MONTH_MAP[match[1].toLowerCase()];
    const day = Number(match[2]);
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    if (month) return validateYMD(year, month, day);
  }

  // Unix epoch seconds (10 digits) or milliseconds (13 digits)
  if (/^\d{10}(\.\d+)?$/.test(input)) {
    const d = new Date(Number(input) * 1000);
    if (d.getFullYear() >= 2000 && d.getFullYear() <= 2050) {
      return validateYMD(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
  }
  if (/^\d{13}$/.test(input)) {
    const d = new Date(Number(input));
    if (d.getFullYear() >= 2000 && d.getFullYear() <= 2050) {
      return validateYMD(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
  }

  // Fallback for full natural date strings containing a 4-digit year
  if (/\b(19|20)\d{2}\b/.test(input)) {
    const parsed = new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      return validateYMD(
        parsed.getFullYear(),
        parsed.getMonth() + 1,
        parsed.getDate()
      );
    }
  }

  return null;
}

/**
 * Parses currency strings such as "₹1,250.50", "-450", "(1,200.00)", "INR 500".
 */
export function parseAmountValue(rawValue) {
  const input = String(rawValue ?? "").trim();
  if (!input) return null;

  const isParenthesesNegative = /^\(.*\)$/.test(input);
  const cleaned = input
    .replace(/[₹$€£,\s()]/g, "")
    .replace(/^(INR|USD|EUR)/i, "");
  if (!cleaned || cleaned === "-" || cleaned === "+") return null;

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;

  return isParenthesesNegative ? -Math.abs(num) : num;
}

export function inferCategory(text, type) {
  const lower = String(text || "").toLowerCase();

  if (type === "income") {
    if (/(salary|payroll|stipend|wages|allowance)/.test(lower)) return "Salary";
    if (/(freelance|upwork|fiverr|consult|invoice)/.test(lower)) {
      return "Freelance";
    }
    if (/(business|sales|revenue|client|dividend|interest)/.test(lower)) {
      return "Business";
    }
    return "Other";
  }

  if (
    /(zomato|swiggy|cafe|coffee|restaurant|food|blinkit|zepto|bigbasket|dmart|grocer|bakery|pizza|burger|biryani|tea|dining|lunch|dinner|breakfast)/.test(
      lower
    )
  ) {
    return "Food";
  }
  if (
    /(uber|ola|rapido|metro|irctc|railway|flight|indigo|airlines|petrol|diesel|fuel|fastag|cab|auto|bus|travel|transport|gas_transport)/.test(
      lower
    )
  ) {
    return "Transport";
  }
  if (
    /(amazon|flipkart|myntra|ajio|nykaa|meesho|mall|store|shopping|ikea|decathlon|apparel|clothes|shopping_net|shopping_pos)/.test(
      lower
    )
  ) {
    return "Shopping";
  }
  if (
    /(netflix|spotify|prime|hotstar|youtube|bookmyshow|pvr|inox|cinema|movie|game|steam|entertainment)/.test(
      lower
    )
  ) {
    return "Entertainment";
  }
  if (
    /(electric|bescom|tata power|airtel|jio|vodafone|broadband|wifi|internet|gas|water|rent|maintenance|recharge|bill|emi|utilities|subscription)/.test(
      lower
    )
  ) {
    return "Bills";
  }
  if (
    /(apollo|pharmeasy|1mg|medplus|hospital|clinic|pharmacy|medical|doctor|lab|dental|health)/.test(
      lower
    )
  ) {
    return "Healthcare";
  }
  if (
    /(udemy|coursera|school|college|university|tuition|books|course|exam|fees|education)/.test(
      lower
    )
  ) {
    return "Education";
  }

  return "Other";
}

export function inferPaymentMethod(rawMethod, narration) {
  const explicit = String(rawMethod || "").trim();
  if (explicit) {
    const matched = PAYMENT_METHODS.find(
      (m) => m.toLowerCase() === explicit.toLowerCase()
    );
    if (matched) return matched;
  }

  const lower = `${explicit} ${narration || ""}`.toLowerCase();
  if (/(upi|gpay|phonepe|paytm|bhim|vpa)/.test(lower)) return "UPI";
  if (/(credit|cc )/.test(lower)) return "Credit Card";
  if (/(debit|pos|card|visa|mastercard|rupay)/.test(lower)) return "Debit Card";
  if (/(neft|imps|rtgs|bank|transfer|ach|savings|account)/.test(lower)) {
    return "Bank Transfer";
  }
  if (/(cash|atm|withdrawal|wallet)/.test(lower)) return "Cash";
  return "Other";
}

function makeDuplicateKey(tx) {
  return `${tx.date}|${tx.type}|${roundMoney(tx.amount)}|${String(tx.title || "")
    .trim()
    .toLowerCase()}`;
}

export function guessColumnsFromHeaders(headerRow, sampleRows = []) {
  const headers = headerRow.map(normalizeHeader);
  const isValidDateSample = (val) => normalizeDateString(val) !== null;
  const isValidNumberSample = (val) => parseAmountValue(val) !== null;

  // Mask non-amount headers like "credit card" or "debit card" so they aren't confused with debit/credit columns
  const amountSafeHeaders = headers.map((h) =>
    /(card|score|limit|type|mode|method|flag|id|number|name)/.test(h) ? "" : h
  );

  return {
    dateCol: findColumnIndex(
      headers,
      [
        "date",
        "transaction date",
        "txn date",
        "trans date",
        "trans date trans time",
        "date time",
        "datetime",
        "timestamp",
        "value date",
        "posted date",
        "posting date",
        "booking date",
        "created at",
        "created",
        "time",
        "day",
        "period",
        "month",
        "dt",
      ],
      sampleRows,
      isValidDateSample
    ),
    titleCol: findColumnIndex(headers, [
      "title",
      "description",
      "narration",
      "particulars",
      "merchant",
      "remarks",
      "remark",
      "details",
      "name",
      "item",
      "subcategory",
      "note",
    ]),
    amountCol: findColumnIndex(
      amountSafeHeaders,
      [
        "amount",
        "amt",
        "txn amount",
        "transaction amount",
        "inr",
        "usd",
        "price",
        "cost",
        "total",
        "value",
      ],
      sampleRows,
      isValidNumberSample
    ),
    debitCol: findColumnIndex(
      amountSafeHeaders,
      ["debit", "withdrawal", "withdrawal amt", "dr", "outflow", "expense"],
      sampleRows,
      isValidNumberSample
    ),
    creditCol: findColumnIndex(
      amountSafeHeaders,
      ["credit", "deposit", "deposit amt", "cr", "inflow", "income"],
      sampleRows,
      isValidNumberSample
    ),
    typeCol: findColumnIndex(headers, [
      "income expense",
      "type",
      "dr cr",
      "transaction type",
      "flow",
    ]),
    categoryCol: findColumnIndex(headers, ["category", "cat"]),
    paymentCol: findColumnIndex(headers, [
      "payment method",
      "payment",
      "mode",
      "channel",
      "account",
    ]),
    noteCol: findColumnIndex(headers, [
      "notes",
      "note",
      "memo",
      "subcategory",
    ]),
  };
}

function resolveColumns(headerRow, sampleRows, customMapping) {
  if (customMapping) {
    return {
      needsMapping: false,
      cols: customMapping,
    };
  }

  const guessed = guessColumnsFromHeaders(headerRow, sampleRows);
  const hasDate = guessed.dateCol !== -1;
  const hasAmount =
    guessed.amountCol !== -1 ||
    guessed.debitCol !== -1 ||
    guessed.creditCol !== -1;

  if (!hasDate || !hasAmount) {
    return {
      needsMapping: true,
      guessedCols: guessed,
    };
  }

  return {
    needsMapping: false,
    cols: guessed,
  };
}

function mapCsvRowToRecord(row, rowNum, cols, existingKeys, importBatchId) {
  const fallbackDate = getTodayISO();
  const normalizedDate =
    cols.dateCol === -2
      ? fallbackDate
      : normalizeDateString(row[cols.dateCol]);

  if (!normalizedDate) {
    return {
      error: `Row ${rowNum}: Invalid or missing date "${row[cols.dateCol] || ""}".`,
    };
  }

  let type = "expense";
  let parsedAmount = null;

  if (cols.debitCol !== -1 || cols.creditCol !== -1) {
    const debitVal =
      cols.debitCol !== -1 ? parseAmountValue(row[cols.debitCol]) : null;
    const creditVal =
      cols.creditCol !== -1 ? parseAmountValue(row[cols.creditCol]) : null;

    if (creditVal !== null && Math.abs(creditVal) > 0) {
      type = "income";
      parsedAmount = roundMoney(Math.abs(creditVal));
    } else if (debitVal !== null && Math.abs(debitVal) > 0) {
      type = "expense";
      parsedAmount = roundMoney(Math.abs(debitVal));
    }
  }

  if (parsedAmount === null && cols.amountCol !== -1) {
    const rawAmt = parseAmountValue(row[cols.amountCol]);
    if (rawAmt !== null && rawAmt !== 0) {
      parsedAmount = roundMoney(Math.abs(rawAmt));
      if (rawAmt < 0) {
        type = "expense";
      } else if (cols.typeCol !== -1) {
        const typeText = String(row[cols.typeCol] || "").trim().toLowerCase();
        type = /(credit|\bcr\b|income|deposit)/.test(typeText)
          ? "income"
          : "expense";
      } else {
        const narrationHint = String(
          cols.titleCol !== -1 ? row[cols.titleCol] : ""
        ).toLowerCase();
        type = /(salary|refund|cashback|interest|freelance|credit)/.test(
          narrationHint
        )
          ? "income"
          : "expense";
      }
    }
  }

  if (parsedAmount === null || parsedAmount <= 0) {
    return {
      error: `Row ${rowNum}: Missing or zero transaction amount.`,
    };
  }

  if (cols.typeCol !== -1 && cols.debitCol === -1 && cols.creditCol === -1) {
    const typeText = String(row[cols.typeCol] || "").trim().toLowerCase();
    if (/(income|credit|\bcr\b|deposit)/.test(typeText)) {
      type = "income";
    } else if (/(expense|debit|\bdr\b|withdrawal)/.test(typeText)) {
      type = "expense";
    }
  }

  const rawCat =
    cols.categoryCol !== -1 ? sanitizeCellText(row[cols.categoryCol]) : "";
  const rawTitle =
    cols.titleCol !== -1 ? sanitizeCellText(row[cols.titleCol]) : "";
  const title = rawTitle || rawCat || "CSV Transaction";

  const rawNote =
    cols.noteCol !== -1 && cols.noteCol !== cols.titleCol
      ? sanitizeCellText(row[cols.noteCol])
      : "";

  const matchedCategory = ALL_CATEGORIES.find(
    (c) => c.toLowerCase() === rawCat.toLowerCase()
  );
  const category = matchedCategory || inferCategory(`${title} ${rawCat}`, type);

  const rawMethod =
    cols.paymentCol !== -1 ? sanitizeCellText(row[cols.paymentCol]) : "";
  const paymentMethod = inferPaymentMethod(rawMethod, `${title} ${rawNote}`);

  const candidate = {
    id: `csv-${importBatchId}-${rowNum}`,
    title,
    amount: parsedAmount,
    type,
    category,
    date: normalizedDate,
    paymentMethod,
    description: rawNote || "Imported via CSV",
  };

  const isDuplicate = existingKeys.has(makeDuplicateKey(candidate));

  return {
    record: {
      ...candidate,
      rowNum,
      isDuplicate,
      selected: !isDuplicate,
    },
  };
}

/**
 * Synchronous parser for raw CSV strings.
 */
export function parseTransactionsCsv(
  rawText,
  existingTransactions = [],
  customMapping = null
) {
  const delimiter = detectDelimiter(rawText.slice(0, 8192));
  const rows = parseCsvRows(rawText, delimiter);
  if (rows.length < 2) {
    return {
      fatalError:
        "This CSV needs a header row and at least one transaction row.",
      records: [],
      errors: [],
    };
  }

  const resolved = resolveColumns(rows[0], rows.slice(1, 6), customMapping);
  if (resolved.needsMapping) {
    return {
      needsMapping: true,
      headers: rows[0],
      sampleRows: rows.slice(1, 4),
      guessedCols: resolved.guessedCols,
      records: [],
      errors: [],
      fatalError: "",
    };
  }

  const existingKeys = new Set(existingTransactions.map(makeDuplicateKey));
  const batchId = Date.now().toString(36);
  const records = [];
  const errors = [];

  for (let i = 1; i < rows.length; i += 1) {
    const mapped = mapCsvRowToRecord(
      rows[i],
      i + 1,
      resolved.cols,
      existingKeys,
      batchId
    );
    if (mapped.error) {
      errors.push(mapped.error);
    } else if (mapped.record) {
      records.push(mapped.record);
    }
  }

  if (records.length === 0 && errors.length > 0) {
    return {
      fatalError:
        "No valid transactions could be read with the current column mapping. Check the row errors below or adjust your column mapping.",
      headers: rows[0],
      sampleRows: rows.slice(1, 4),
      guessedCols: resolved.cols,
      records: [],
      errors,
    };
  }

  return { fatalError: "", records, errors };
}

/**
 * Streams and parses arbitrarily large CSV File/Blob objects in 1 MB chunks,
 * auto-detecting delimiters and pausing for manual column mapping if headers differ.
 */
export async function parseTransactionsCsvFile(
  file,
  existingTransactions = [],
  { onProgress, customMapping = null } = {}
) {
  if (!file || file.size === 0) {
    return {
      fatalError: "This CSV file is empty.",
      records: [],
      errors: [],
    };
  }

  // Peek first 32 KB to detect delimiter and verify plain-text CSV
  const peekText = await file.slice(0, Math.min(file.size, 32768)).text();
  if (peekText.includes("\u0000")) {
    return {
      fatalError:
        "This file appears to be binary rather than a plain-text CSV.",
      records: [],
      errors: [],
    };
  }

  const delimiter = detectDelimiter(peekText);
  const peekRows = parseCsvRows(peekText, delimiter);
  if (peekRows.length === 0) {
    return {
      fatalError: "No readable rows found in this CSV file.",
      records: [],
      errors: [],
    };
  }

  const resolved = resolveColumns(
    peekRows[0],
    peekRows.slice(1, 6),
    customMapping
  );
  if (resolved.needsMapping) {
    return {
      needsMapping: true,
      headers: peekRows[0],
      sampleRows: peekRows.slice(1, 4),
      guessedCols: resolved.guessedCols,
      records: [],
      errors: [],
      fatalError: "",
    };
  }

  const cols = resolved.cols;
  const existingKeys = new Set(existingTransactions.map(makeDuplicateKey));
  const batchId = Date.now().toString(36);
  const streamParser = createCsvStreamParser(delimiter);

  let rowIndex = 0;
  const records = [];
  const errors = [];

  for (let offset = 0; offset < file.size; offset += CHUNK_SIZE_BYTES) {
    const slice = file.slice(offset, offset + CHUNK_SIZE_BYTES);
    const chunkText = await slice.text();

    const parsedChunkRows = streamParser.feed(chunkText);
    for (const row of parsedChunkRows) {
      if (rowIndex > 0) {
        const mapped = mapCsvRowToRecord(
          row,
          rowIndex + 1,
          cols,
          existingKeys,
          batchId
        );
        if (mapped.error) {
          errors.push(mapped.error);
        } else if (mapped.record) {
          records.push(mapped.record);
        }
      }
      rowIndex += 1;
    }

    if (onProgress) {
      const percent = Math.min(
        99,
        Math.round(((offset + slice.size) / file.size) * 100)
      );
      onProgress({ percent, rowsParsed: Math.max(0, rowIndex - 1) });
    }

    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const remainingRows = streamParser.flush();
  for (const row of remainingRows) {
    if (rowIndex > 0) {
      const mapped = mapCsvRowToRecord(
        row,
        rowIndex + 1,
        cols,
        existingKeys,
        batchId
      );
      if (mapped.error) {
        errors.push(mapped.error);
      } else if (mapped.record) {
        records.push(mapped.record);
      }
    }
    rowIndex += 1;
  }

  if (onProgress) {
    onProgress({ percent: 100, rowsParsed: Math.max(0, rowIndex - 1) });
  }

  if (rowIndex < 2) {
    return {
      fatalError:
        "This CSV needs a header row and at least one transaction row.",
      records: [],
      errors: [],
    };
  }

  if (records.length === 0 && errors.length > 0) {
    return {
      fatalError:
        "No valid transactions could be read with the current column mapping. Check the row errors below or adjust your column mapping.",
      headers: peekRows[0],
      sampleRows: peekRows.slice(1, 4),
      guessedCols: cols,
      records: [],
      errors,
    };
  }

  return { fatalError: "", records, errors };
}

export const SAMPLE_BANK_CSV = `Date,Description,Debit,Credit,Payment Method
12/12/2026,Zomato Order #4821,385.50,,UPI
11/12/2026,Freelance UI Project,,18500.00,Bank Transfer
10/12/2026,Airtel Fiber Broadband,799.00,,UPI
09/12/2026,Uber Auto Ride,145.00,,UPI
08/12/2026,Apollo Pharmacy,620.00,,Debit Card
07/12/2026,Spotify Premium,119.00,,Credit Card
`;

/**
 * Safely serializes transactions to CSV with spreadsheet formula-injection defense.
 */
export function buildSafeCsvContent(transactions) {
  const escapeCell = (raw) => {
    const str = String(raw ?? "");
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const lines = [
    "Date,Title,Category,Type,Amount,Payment Method,Description",
  ];

  for (const tx of transactions) {
    lines.push(
      [
        escapeCell(tx.date),
        escapeCell(tx.title),
        escapeCell(tx.category),
        escapeCell(tx.type),
        Number(tx.amount || 0).toFixed(2),
        escapeCell(tx.paymentMethod),
        escapeCell(tx.description || ""),
      ].join(",")
    );
  }

  return `${lines.join("\n")}\n`;
}

export function downloadTransactionsCsv(transactions, filename) {
  const csv = buildSafeCsvContent(transactions);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
