import { useMemo, useRef, useState } from "react";
import {
  Upload,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Columns3,
  X,
} from "lucide-react";
import { ALL_CATEGORIES } from "../data/constants";
import { formatCurrency, formatDate } from "../utils/finance";
import { parseTransactionsCsvFile, SAMPLE_BANK_CSV } from "../utils/csvParser";

const PREVIEW_PAGE_SIZE = 50;

export default function CsvImportModal({
  existingTransactions,
  onClose,
  onConfirmImport,
}) {
  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileName, setFileName] = useState("");
  const [fatalError, setFatalError] = useState("");
  const [rowErrors, setRowErrors] = useState([]);
  const [previewRows, setPreviewRows] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, rowsParsed: 0 });
  const [page, setPage] = useState(1);

  const [mappingState, setMappingState] = useState(null);
  const [fallbackMapping, setFallbackMapping] = useState(null);

  const selectedCount = useMemo(
    () =>
      previewRows.reduce((count, row) => (row.selected ? count + 1 : count), 0),
    [previewRows]
  );

  const duplicateCount = useMemo(
    () =>
      previewRows.reduce(
        (count, row) => (row.isDuplicate ? count + 1 : count),
        0
      ),
    [previewRows]
  );

  const totalPages = Math.max(
    1,
    Math.ceil(previewRows.length / PREVIEW_PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(() => {
    const start = (safePage - 1) * PREVIEW_PAGE_SIZE;
    return previewRows.slice(start, start + PREVIEW_PAGE_SIZE);
  }, [previewRows, safePage]);

  const runParse = async (file, customMapping = null) => {
    if (!file) return;

    setSelectedFile(file);
    setFileName(file.name);
    setFatalError("");
    setRowErrors([]);
    setPreviewRows([]);
    setPage(1);
    setIsParsing(true);
    setProgress({ percent: 0, rowsParsed: 0 });

    try {
      const result = await parseTransactionsCsvFile(file, existingTransactions, {
        onProgress: (info) => setProgress(info),
        customMapping,
      });

      if (result.needsMapping) {
        setMappingState({
          headers: result.headers,
          sampleRows: result.sampleRows,
          cols: { ...result.guessedCols },
          mappingError: "",
        });
        setFallbackMapping(null);
      } else {
        setMappingState(null);
        setFatalError(result.fatalError);
        setRowErrors(result.errors);
        setPreviewRows(result.records);
        setFallbackMapping(
          result.headers
            ? {
                headers: result.headers,
                sampleRows: result.sampleRows || [],
                cols: { ...result.guessedCols },
                mappingError: "",
              }
            : null
        );
      }
    } catch {
      setFatalError("Could not read this file. Please try another CSV.");
      setPreviewRows([]);
      setRowErrors([]);
      setMappingState(null);
    } finally {
      setIsParsing(false);
    }
  };

  const processFile = (file) => {
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const validMime =
      file.type === "text/csv" ||
      file.type === "application/vnd.ms-excel" ||
      file.type === "text/plain" ||
      file.type === "";

    if (!lowerName.endsWith(".csv") && !validMime) {
      setFatalError("Invalid file type. Please upload a .csv file.");
      setPreviewRows([]);
      setRowErrors([]);
      setMappingState(null);
      return;
    }

    runParse(file, null);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    processFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    processFile(file);
  };

  const updateMappingCol = (key, value) => {
    setMappingState((prev) => ({
      ...prev,
      mappingError: "",
      cols: {
        ...prev.cols,
        [key]: Number(value),
      },
    }));
  };

  const handleApplyMapping = (e) => {
    e.preventDefault();
    if (!mappingState || !selectedFile) return;

    const { cols } = mappingState;
    const hasAmount =
      cols.amountCol !== -1 || cols.debitCol !== -1 || cols.creditCol !== -1;

    if (cols.dateCol === -1) {
      setMappingState((prev) => ({
        ...prev,
        mappingError:
          "Please select a Date column (or choose 'Use Today's Date').",
      }));
      return;
    }

    if (!hasAmount) {
      setMappingState((prev) => ({
        ...prev,
        mappingError:
          "Please select at least one Amount, Debit, or Credit column.",
      }));
      return;
    }

    runParse(selectedFile, cols);
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_BANK_CSV], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "spendly-sample-statement.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const toggleRow = (id) => {
    setPreviewRows((prev) =>
      prev.map((row) =>
        row.id === id ? { ...row, selected: !row.selected } : row
      )
    );
  };

  const toggleAll = () => {
    const shouldSelectAll = selectedCount < previewRows.length;
    setPreviewRows((prev) =>
      prev.map((row) => ({ ...row, selected: shouldSelectAll }))
    );
  };

  const updateRowCategory = (id, category) => {
    setPreviewRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, category } : row))
    );
  };

  const handleConfirm = () => {
    const toImport = [];
    for (const row of previewRows) {
      if (!row.selected) continue;
      toImport.push({
        id: row.id,
        title: row.title,
        amount: row.amount,
        type: row.type,
        category: row.category,
        date: row.date,
        paymentMethod: row.paymentMethod,
        description: row.description,
      });
    }

    if (toImport.length === 0) return;
    onConfirmImport(toImport);
  };

  const resetUpload = () => {
    setSelectedFile(null);
    setFileName("");
    setFatalError("");
    setRowErrors([]);
    setPreviewRows([]);
    setMappingState(null);
    setPage(1);
    setProgress({ percent: 0, rowsParsed: 0 });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const renderColumnOptions = (includeNone = true) => (
    <>
      {includeNone && <option value={-1}>-- Not in this file --</option>}
      {mappingState?.headers.map((headerName, idx) => {
        const sampleVal = mappingState.sampleRows[0]?.[idx];
        const previewText = sampleVal ? ` (e.g. "${sampleVal.slice(0, 24)}")` : "";
        return (
          <option key={`${headerName}-${idx}`} value={idx}>
            {headerName || `Column ${idx + 1}`}
            {previewText}
          </option>
        );
      })}
    </>
  );

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card modal-card-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="csv-modal-title">Import Bank / Dataset CSV</h2>
            <p className="muted">
              Upload any CSV dataset or bank statement — streamed safely in your
              browser with no file size limit.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close CSV import"
          >
            <X size={18} />
          </button>
        </div>

        <div className="security-banner">
          <ShieldCheck size={17} />
          <span>
            Streamed locally with binary-file check and spreadsheet
            formula-injection protection. Never upload UPI PINs, passwords, or
            OTPs.
          </span>
        </div>

        {isParsing ? (
          <div className="csv-progress-card">
            <strong>Reading {fileName}...</strong>
            <p className="muted">
              {progress.rowsParsed.toLocaleString("en-IN")} rows scanned (
              {progress.percent}%)
            </p>
            <div className="csv-progress-track">
              <div
                className="csv-progress-fill"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        ) : mappingState ? (
          <form className="csv-mapping-stage" onSubmit={handleApplyMapping}>
            <div className="mapping-intro">
              <Columns3 size={18} />
              <div>
                <strong>Match your CSV columns ({fileName})</strong>
                <p className="muted">
                  Your dataset uses custom column names. Tell Spendly which
                  columns hold your Date, Amount, and details.
                </p>
              </div>
            </div>

            {mappingState.mappingError && (
              <div className="form-error">{mappingState.mappingError}</div>
            )}

            <div className="form-grid">
              <label className="form-field">
                <span>Date Column *</span>
                <select
                  value={mappingState.cols.dateCol}
                  onChange={(e) => updateMappingCol("dateCol", e.target.value)}
                >
                  <option value={-1}>-- Select Date Column --</option>
                  <option value={-2}>
                    No Date Column (Use Today&apos;s Date)
                  </option>
                  {renderColumnOptions(false)}
                </select>
              </label>

              <label className="form-field">
                <span>Amount Column (or use Debit/Credit below) *</span>
                <select
                  value={mappingState.cols.amountCol}
                  onChange={(e) =>
                    updateMappingCol("amountCol", e.target.value)
                  }
                >
                  {renderColumnOptions(true)}
                </select>
              </label>

              <label className="form-field">
                <span>Title / Description / Merchant</span>
                <select
                  value={mappingState.cols.titleCol}
                  onChange={(e) => updateMappingCol("titleCol", e.target.value)}
                >
                  {renderColumnOptions(true)}
                </select>
              </label>

              <label className="form-field">
                <span>Type (Income / Expense)</span>
                <select
                  value={mappingState.cols.typeCol}
                  onChange={(e) => updateMappingCol("typeCol", e.target.value)}
                >
                  {renderColumnOptions(true)}
                </select>
              </label>

              <label className="form-field">
                <span>Category Column</span>
                <select
                  value={mappingState.cols.categoryCol}
                  onChange={(e) =>
                    updateMappingCol("categoryCol", e.target.value)
                  }
                >
                  {renderColumnOptions(true)}
                </select>
              </label>

              <label className="form-field">
                <span>Payment Method / Account</span>
                <select
                  value={mappingState.cols.paymentCol}
                  onChange={(e) =>
                    updateMappingCol("paymentCol", e.target.value)
                  }
                >
                  {renderColumnOptions(true)}
                </select>
              </label>

              <label className="form-field">
                <span>Debit / Expense Column (if split)</span>
                <select
                  value={mappingState.cols.debitCol}
                  onChange={(e) => updateMappingCol("debitCol", e.target.value)}
                >
                  {renderColumnOptions(true)}
                </select>
              </label>

              <label className="form-field">
                <span>Credit / Income Column (if split)</span>
                <select
                  value={mappingState.cols.creditCol}
                  onChange={(e) =>
                    updateMappingCol("creditCol", e.target.value)
                  }
                >
                  {renderColumnOptions(true)}
                </select>
              </label>
            </div>

            <div className="modal-actions space-between">
              <button
                type="button"
                className="secondary-btn"
                onClick={resetUpload}
              >
                Choose Another File
              </button>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-btn">
                  Continue to Preview
                </button>
              </div>
            </div>
          </form>
        ) : previewRows.length === 0 ? (
          <div className="csv-upload-stage">
            <div
              className={`csv-dropzone ${isDragging ? "dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  fileInputRef.current?.click();
                }
              }}
            >
              <div className="dropzone-icon">
                <Upload size={24} />
              </div>
              <strong>Click to choose a CSV file, or drag and drop</strong>
              <p className="muted">
                Supports any Kaggle dataset or bank statement (comma, semicolon,
                or tab separated)
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                hidden
              />
            </div>

            {fatalError && (
              <div className="form-error-row">
                <div className="form-error">{fatalError}</div>
                {fallbackMapping && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setMappingState(fallbackMapping)}
                  >
                    <Columns3 size={16} />
                    <span>Adjust Column Mapping</span>
                  </button>
                )}
              </div>
            )}

            {rowErrors.length > 0 && (
              <div className="csv-warning-box">
                <div className="csv-warning-title">
                  <AlertTriangle size={16} />
                  <span>Row validation details ({rowErrors.length})</span>
                </div>
                <ul>
                  {rowErrors.slice(0, 6).map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                  {rowErrors.length > 6 && (
                    <li>...and {rowErrors.length - 6} more skipped rows.</li>
                  )}
                </ul>
              </div>
            )}

            <div className="csv-sample-bar">
              <div className="csv-sample-text">
                <FileSpreadsheet size={18} />
                <div>
                  <strong>Want to test first?</strong>
                  <p className="muted">
                    Download a realistic Indian bank-style sample CSV file.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="secondary-btn"
                onClick={handleDownloadSample}
              >
                <Download size={16} />
                <span>Download Sample CSV</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="csv-preview-stage">
            <div className="csv-preview-stats">
              <div className="preview-pill ok">
                <CheckCircle2 size={15} />
                <span>
                  {selectedCount.toLocaleString("en-IN")} of{" "}
                  {previewRows.length.toLocaleString("en-IN")} selected from{" "}
                  <strong>{fileName}</strong>
                </span>
              </div>
              {duplicateCount > 0 && (
                <div className="preview-pill warn">
                  <AlertTriangle size={15} />
                  <span>
                    {duplicateCount.toLocaleString("en-IN")} possible{" "}
                    {duplicateCount === 1 ? "duplicate" : "duplicates"} unchecked
                  </span>
                </div>
              )}
              {rowErrors.length > 0 && (
                <div className="preview-pill err">
                  <AlertTriangle size={15} />
                  <span>
                    {rowErrors.length.toLocaleString("en-IN")} invalid rows
                    skipped
                  </span>
                </div>
              )}
            </div>

            {rowErrors.length > 0 && (
              <div className="csv-warning-box">
                <div className="csv-warning-title">
                  <AlertTriangle size={16} />
                  <span>Skipped invalid rows</span>
                </div>
                <ul>
                  {rowErrors.slice(0, 4).map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                  {rowErrors.length > 4 && (
                    <li>
                      ...and {(rowErrors.length - 4).toLocaleString("en-IN")}{" "}
                      more skipped rows.
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="csv-table-wrap">
              <table className="csv-preview-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={selectedCount === previewRows.length}
                        onChange={toggleAll}
                        aria-label="Select all rows"
                      />
                    </th>
                    <th>Date</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Method</th>
                    <th className="align-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => (
                    <tr
                      key={row.id}
                      className={row.selected ? "" : "row-dimmed"}
                    >
                      <td>
                        <input
                          type="checkbox"
                          checked={row.selected}
                          onChange={() => toggleRow(row.id)}
                          aria-label={`Select ${row.title}`}
                        />
                      </td>
                      <td className="nowrap">{formatDate(row.date)}</td>
                      <td>
                        <div className="csv-title-cell">
                          <strong>{row.title}</strong>
                          {row.isDuplicate && (
                            <span className="dup-badge">Duplicate?</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <select
                          value={row.category}
                          onChange={(e) =>
                            updateRowCategory(row.id, e.target.value)
                          }
                          aria-label={`Category for ${row.title}`}
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>{row.paymentMethod}</td>
                      <td
                        className={`align-right nowrap ${
                          row.type === "income" ? "positive" : "negative"
                        }`}
                      >
                        <strong>
                          {row.type === "income" ? "+" : "-"}
                          {formatCurrency(row.amount)}
                        </strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="pagination-bar">
                <span className="muted">
                  Page {safePage} of {totalPages.toLocaleString("en-IN")} (showing{" "}
                  {PREVIEW_PAGE_SIZE} rows per page)
                </span>
                <div className="pagination-controls">
                  <button
                    type="button"
                    className="secondary-btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="secondary-btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            <div className="modal-actions space-between">
              <button
                type="button"
                className="secondary-btn"
                onClick={resetUpload}
              >
                Choose Another File
              </button>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={onClose}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary-btn"
                  disabled={selectedCount === 0}
                  onClick={handleConfirm}
                >
                  Confirm & Import {selectedCount.toLocaleString("en-IN")}{" "}
                  {selectedCount === 1 ? "Transaction" : "Transactions"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
