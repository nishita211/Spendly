import { useMemo, useState } from "react";
import {
  Plus,
  Upload,
  Download,
  Search,
  Pencil,
  Trash2,
  RotateCcw,
  Eye,
  X,
} from "lucide-react";
import { downloadTransactionsCsv } from "../utils/csvParser";
import {
  ALL_CATEGORIES,
  PAYMENT_METHODS,
  getCategoryIcon,
} from "../data/constants";
import {
  calculateSummary,
  filterAndSortTransactions,
  formatCurrency,
  formatDate,
  formatMonthLabel,
} from "../utils/finance";

const DEFAULT_FILTERS = {
  search: "",
  type: "ALL",
  category: "ALL",
  paymentMethod: "ALL",
  startDate: "",
  endDate: "",
  sortBy: "date-desc",
};

const PAGE_SIZE = 50;

export default function TransactionsPage({
  transactions,
  selectedMonth,
  onAddClick,
  onImportCsvClick,
  onEditClick,
  onDeleteTransaction,
  onClearAll,
  onLoadStarter,
}) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [scopeToMonth, setScopeToMonth] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [detailTx, setDetailTx] = useState(null);
  const [page, setPage] = useState(1);

  const baseTransactions = useMemo(() => {
    if (!scopeToMonth || selectedMonth === "ALL") return transactions;
    return transactions.filter((tx) => tx.date?.startsWith(selectedMonth));
  }, [transactions, scopeToMonth, selectedMonth]);

  const filteredTransactions = useMemo(
    () => filterAndSortTransactions(baseTransactions, filters),
    [baseTransactions, filters]
  );

  const summary = useMemo(
    () => calculateSummary(filteredTransactions),
    [filteredTransactions]
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const visibleTransactions = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredTransactions.slice(start, start + PAGE_SIZE);
  }, [filteredTransactions, safePage]);

  const hasActiveFilters =
    filters.search !== "" ||
    filters.type !== "ALL" ||
    filters.category !== "ALL" ||
    filters.paymentMethod !== "ALL" ||
    filters.startDate !== "" ||
    filters.endDate !== "" ||
    filters.sortBy !== "date-desc" ||
    scopeToMonth;

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetAllFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setScopeToMonth(false);
    setPage(1);
  };

  return (
    <div className="transactions-page">
      <div className="panel page-toolbar">
        <div>
          <h3>Manage Your Transactions</h3>
          <p className="muted">
            Every change saves automatically and updates your Dashboard in real
            time.
          </p>
        </div>

        <div className="toolbar-actions">
          {transactions.length > 0 ? (
            confirmClearAll ? (
              <div className="inline-confirm">
                <span>Clear all {transactions.length} items?</span>
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    onClearAll();
                    setConfirmClearAll(false);
                  }}
                >
                  Yes, clear
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setConfirmClearAll(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setConfirmClearAll(true)}
              >
                Clear All Data
              </button>
            )
          ) : (
            <button
              type="button"
              className="secondary-btn"
              onClick={onLoadStarter}
            >
              Load Sample Data
            </button>
          )}

          {filteredTransactions.length > 0 && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() =>
                downloadTransactionsCsv(
                  filteredTransactions,
                  `spendly-transactions-${selectedMonth}.csv`
                )
              }
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>
          )}

          <button
            type="button"
            className="secondary-btn"
            onClick={onImportCsvClick}
          >
            <Upload size={16} />
            <span>Import CSV</span>
          </button>

          <button type="button" className="primary-btn" onClick={onAddClick}>
            <Plus size={17} />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      <div className="tx-stats-strip">
        <div className="tx-stat">
          <span>Showing</span>
          <strong>
            {filteredTransactions.length}{" "}
            {filteredTransactions.length === 1 ? "transaction" : "transactions"}
          </strong>
        </div>
        <div className="tx-stat">
          <span>Filtered Income</span>
          <strong className="positive">
            {formatCurrency(summary.totalIncome)}
          </strong>
        </div>
        <div className="tx-stat">
          <span>Filtered Expenses</span>
          <strong className="negative">
            {formatCurrency(summary.totalExpenses)}
          </strong>
        </div>
        <div className="tx-stat">
          <span>Filtered Net</span>
          <strong className={summary.balance >= 0 ? "positive" : "negative"}>
            {formatCurrency(summary.balance)}
          </strong>
        </div>
      </div>

      <section className="panel filters-panel">
        <div className="filters-grid">
          <div className="search-box">
            <Search size={17} />
            <input
              type="text"
              placeholder="Search title, category, payment method, or notes..."
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
            />
          </div>

          <select
            value={filters.type}
            onChange={(e) => updateFilter("type", e.target.value)}
            aria-label="Filter by type"
          >
            <option value="ALL">All Types</option>
            <option value="income">Income Only</option>
            <option value="expense">Expense Only</option>
          </select>

          <select
            value={filters.category}
            onChange={(e) => updateFilter("category", e.target.value)}
            aria-label="Filter by category"
          >
            <option value="ALL">All Categories</option>
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={filters.paymentMethod}
            onChange={(e) => updateFilter("paymentMethod", e.target.value)}
            aria-label="Filter by payment method"
          >
            <option value="ALL">All Payment Methods</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>

          <select
            value={filters.sortBy}
            onChange={(e) => updateFilter("sortBy", e.target.value)}
            aria-label="Sort transactions"
          >
            <option value="date-desc">Newest First</option>
            <option value="date-asc">Oldest First</option>
            <option value="amount-desc">Highest Amount</option>
            <option value="amount-asc">Lowest Amount</option>
          </select>
        </div>

        <div className="filters-secondary">
          <div className="date-range">
            <label>
              <span>From</span>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => updateFilter("startDate", e.target.value)}
              />
            </label>
            <label>
              <span>To</span>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => updateFilter("endDate", e.target.value)}
              />
            </label>
          </div>

          <div className="filters-secondary-right">
            {selectedMonth !== "ALL" && (
              <label className="checkbox-pill">
                <input
                  type="checkbox"
                  checked={scopeToMonth}
                  onChange={(e) => setScopeToMonth(e.target.checked)}
                />
                <span>Only {formatMonthLabel(selectedMonth)}</span>
              </label>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                className="link-btn"
                onClick={resetAllFilters}
              >
                <RotateCcw size={15} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        {filteredTransactions.length === 0 ? (
          <div className="empty-state">
            <h4>
              {transactions.length === 0
                ? "No transactions yet"
                : "No matching transactions"}
            </h4>
            <p className="muted">
              {transactions.length === 0
                ? "Click Add Transaction to enter your first real income or expense."
                : "Try adjusting your search keywords or filters."}
            </p>
            {transactions.length === 0 ? (
              <button
                type="button"
                className="primary-btn"
                onClick={onAddClick}
              >
                <Plus size={17} />
                <span>Add First Transaction</span>
              </button>
            ) : (
              <button
                type="button"
                className="secondary-btn"
                onClick={resetAllFilters}
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="transaction-list">
            {visibleTransactions.map((tx) => {
              const Icon = getCategoryIcon(tx.category);
              const isIncome = tx.type === "income";
              const isConfirming = confirmDeleteId === tx.id;

              return (
                <div className="transaction-row tx-manage-row" key={tx.id}>
                  <div
                    className={`transaction-icon ${isIncome ? "income-icon" : ""}`}
                  >
                    <Icon size={19} />
                  </div>

                  <div className="transaction-name">
                    <strong>{tx.title}</strong>
                    <div className="transaction-meta">
                      <small>{tx.category}</small>
                      <span className="payment-badge">{tx.paymentMethod}</span>
                      {tx.description && (
                        <small className="tx-note-preview">
                          • {tx.description}
                        </small>
                      )}
                    </div>
                  </div>

                  <span className="transaction-date">{formatDate(tx.date)}</span>

                  <strong className={`amount ${isIncome ? "income" : ""}`}>
                    {isIncome ? "+" : "-"}
                    {formatCurrency(tx.amount)}
                  </strong>

                  <div className="row-actions">
                    {isConfirming ? (
                      <div className="inline-confirm">
                        <button
                          type="button"
                          className="danger-btn-sm"
                          onClick={() => {
                            onDeleteTransaction(tx.id);
                            setConfirmDeleteId(null);
                          }}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="secondary-btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="icon-btn"
                          title="View details"
                          aria-label={`View details for ${tx.title}`}
                          onClick={() => setDetailTx(tx)}
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit transaction"
                          aria-label={`Edit ${tx.title}`}
                          onClick={() => onEditClick(tx)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Delete transaction"
                          aria-label={`Delete ${tx.title}`}
                          onClick={() => setConfirmDeleteId(tx.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {totalPages > 1 && (
          <div className="pagination-bar">
            <span className="muted">
              Page {safePage} of {totalPages.toLocaleString("en-IN")} (
              {filteredTransactions.length.toLocaleString("en-IN")} total)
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
      </section>

      {detailTx && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-detail-title"
          onClick={() => setDetailTx(null)}
        >
          <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="tx-detail-title">{detailTx.title}</h2>
                <p className="muted">{formatDate(detailTx.date)}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDetailTx(null)}
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="detail-grid">
              <div className="detail-item">
                <span>Type</span>
                <strong className={detailTx.type === "income" ? "positive" : "negative"}>
                  {detailTx.type === "income" ? "Income" : "Expense"}
                </strong>
              </div>
              <div className="detail-item">
                <span>Amount</span>
                <strong>{formatCurrency(detailTx.amount)}</strong>
              </div>
              <div className="detail-item">
                <span>Category</span>
                <strong>{detailTx.category}</strong>
              </div>
              <div className="detail-item">
                <span>Payment Method</span>
                <strong>{detailTx.paymentMethod}</strong>
              </div>
              <div className="detail-item detail-full">
                <span>Description</span>
                <p>{detailTx.description || "No description provided."}</p>
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  const target = detailTx;
                  setDetailTx(null);
                  onEditClick(target);
                }}
              >
                Edit Transaction
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => setDetailTx(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
