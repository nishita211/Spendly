import { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  X,
} from "lucide-react";
import { EXPENSE_CATEGORIES, getTodayISO } from "../data/constants";
import {
  calculateBudgetProgress,
  formatCurrency,
  formatMonthLabel,
  getMonthKey,
  roundMoney,
} from "../utils/finance";

const BUDGET_CATEGORY_OPTIONS = ["Overall Monthly", ...EXPENSE_CATEGORIES];

export default function BudgetsPage({
  budgets,
  transactions,
  selectedMonth,
  onSaveBudget,
  onDeleteBudget,
}) {
  const effectiveMonthKey =
    selectedMonth && selectedMonth !== "ALL"
      ? selectedMonth
      : getMonthKey(getTodayISO());
  const [defaultYear, defaultMonth] = effectiveMonthKey.split("-").map(Number);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [category, setCategory] = useState("Food");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(String(defaultYear));
  const [formError, setFormError] = useState("");

  const budgetRows = useMemo(
    () => calculateBudgetProgress(budgets, transactions, effectiveMonthKey),
    [budgets, transactions, effectiveMonthKey]
  );

  const overallBudget = budgetRows.find((b) => b.category === "Overall Monthly");
  const categoryBudgets = budgetRows.filter(
    (b) => b.category !== "Overall Monthly"
  );

  const totals = useMemo(() => {
    const sourceRows = overallBudget ? [overallBudget] : categoryBudgets;
    let totalBudget = 0;
    let totalSpent = 0;

    for (const row of sourceRows) {
      totalBudget = roundMoney(totalBudget + row.budgetAmount);
      totalSpent = roundMoney(totalSpent + row.spent);
    }

    const alerts = budgetRows.filter((b) => b.status !== "healthy").length;
    return {
      totalBudget,
      totalSpent,
      totalRemaining: roundMoney(totalBudget - totalSpent),
      alerts,
    };
  }, [overallBudget, categoryBudgets, budgetRows]);

  const warningRows = budgetRows.filter((b) => b.status !== "healthy");

  const openAddModal = () => {
    setEditingBudget(null);
    setCategory("Food");
    setBudgetAmount("");
    setMonth(defaultMonth);
    setYear(String(defaultYear));
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (budget) => {
    setEditingBudget(budget);
    setCategory(budget.category);
    setBudgetAmount(String(budget.budgetAmount));
    setMonth(budget.month);
    setYear(String(budget.year));
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsedAmount = roundMoney(budgetAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Please enter a valid budget amount greater than 0.");
      return;
    }

    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      setFormError("Please enter a valid year between 2000 and 2100.");
      return;
    }

    const duplicate = budgets.find(
      (b) =>
        b.category === category &&
        b.month === Number(month) &&
        b.year === Number(year) &&
        b.id !== editingBudget?.id
    );
    if (duplicate) {
      setFormError(
        `A budget for ${category} already exists in ${formatMonthLabel(
          `${year}-${String(month).padStart(2, "0")}`
        )}.`
      );
      return;
    }

    await onSaveBudget({
      id:
        editingBudget?.id ||
        `bdg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category,
      budgetAmount: parsedAmount,
      month: Number(month),
      year: Number(year),
    });

    setIsModalOpen(false);
    setEditingBudget(null);
  };

  return (
    <div className="budgets-page">
      <div className="panel page-toolbar">
        <div>
          <h3>Monthly & Category Budgets ({formatMonthLabel(effectiveMonthKey)})</h3>
          <p className="muted">
            Budget usage updates automatically whenever you add, edit, delete,
            or import expenses.
          </p>
        </div>

        <button type="button" className="primary-btn" onClick={openAddModal}>
          <Plus size={17} />
          <span>Set Budget</span>
        </button>
      </div>

      <div className="tx-stats-strip">
        <div className="tx-stat">
          <span>
            {overallBudget ? "Monthly Target Budget" : "Total Category Budgets"}
          </span>
          <strong>{formatCurrency(totals.totalBudget)}</strong>
        </div>
        <div className="tx-stat">
          <span>Spent So Far</span>
          <strong className="negative">{formatCurrency(totals.totalSpent)}</strong>
        </div>
        <div className="tx-stat">
          <span>Remaining</span>
          <strong
            className={totals.totalRemaining >= 0 ? "positive" : "negative"}
          >
            {formatCurrency(totals.totalRemaining)}
          </strong>
        </div>
        <div className="tx-stat">
          <span>Budget Alerts</span>
          <strong className={totals.alerts > 0 ? "negative" : "positive"}>
            {totals.alerts === 0
              ? "All Healthy"
              : `${totals.alerts} ${totals.alerts === 1 ? "Alert" : "Alerts"}`}
          </strong>
        </div>
      </div>

      {warningRows.length > 0 && (
        <div className="budget-alert-banner">
          <AlertTriangle size={18} />
          <div>
            <strong>Budget Warning</strong>
            <p>
              {warningRows
                .map((row) =>
                  row.status === "exceeded"
                    ? `${row.category} exceeded by ${formatCurrency(
                        Math.abs(row.remaining)
                      )}`
                    : `${row.category} is at ${row.percent}% used`
                )
                .join(" • ")}
            </p>
          </div>
        </div>
      )}

      {budgetRows.length === 0 ? (
        <section className="panel empty-state">
          <h4>No budgets set for {formatMonthLabel(effectiveMonthKey)}</h4>
          <p className="muted">
            Create an Overall Monthly budget or category limits (such as Food,
            Shopping, or Transport) to track your spending in real time.
          </p>
          <button type="button" className="primary-btn" onClick={openAddModal}>
            <Plus size={17} />
            <span>Create First Budget</span>
          </button>
        </section>
      ) : (
        <div className="budgets-grid">
          {budgetRows.map((item) => {
            const isConfirming = confirmDeleteId === item.id;
            return (
              <section
                className={`panel budget-card ${item.status}`}
                key={item.id}
              >
                <div className="budget-card-top">
                  <div>
                    <div className="budget-title-row">
                      <h3>{item.category}</h3>
                      {item.status === "exceeded" ? (
                        <span className="budget-badge exceeded">
                          Exceeded ({item.percent}%)
                        </span>
                      ) : item.status === "warning" ? (
                        <span className="budget-badge warning">
                          Approaching ({item.percent}%)
                        </span>
                      ) : (
                        <span className="budget-badge healthy">
                          <CheckCircle2 size={13} />
                          <span>{item.percent}% used</span>
                        </span>
                      )}
                    </div>
                    <p className="muted">
                      Budget: {formatCurrency(item.budgetAmount)}
                    </p>
                  </div>

                  <div className="row-actions">
                    {isConfirming ? (
                      <div className="inline-confirm">
                        <button
                          type="button"
                          className="danger-btn-sm"
                          onClick={() => {
                            onDeleteBudget(item.id);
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
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.category} budget`}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Delete ${item.category} budget`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="budget-progress-track">
                  <div
                    className={`budget-progress-fill ${item.status}`}
                    style={{ width: `${item.barPercent}%` }}
                  />
                </div>

                <div className="budget-metrics">
                  <div>
                    <small className="muted">Spent</small>
                    <strong>{formatCurrency(item.spent)}</strong>
                  </div>
                  <div className="align-right">
                    <small className="muted">
                      {item.remaining >= 0 ? "Remaining" : "Over budget"}
                    </small>
                    <strong
                      className={item.remaining >= 0 ? "positive" : "negative"}
                    >
                      {formatCurrency(Math.abs(item.remaining))}
                    </strong>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {isModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="budget-modal-title"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="modal-card modal-card-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="budget-modal-title">
                  {editingBudget ? "Edit Budget" : "Set Monthly Budget"}
                </h2>
                <p className="muted">
                  Set an overall monthly limit or category-wise budget.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="tx-form">
              {formError && <div className="form-error">{formError}</div>}

              <div className="form-grid">
                <label className="form-field form-field-full">
                  <span>Budget Category *</span>
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      if (formError) setFormError("");
                    }}
                  >
                    {BUDGET_CATEGORY_OPTIONS.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field form-field-full">
                  <span>Budget Limit (₹) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    placeholder="e.g., 4000"
                    value={budgetAmount}
                    onChange={(e) => {
                      setBudgetAmount(e.target.value);
                      if (formError) setFormError("");
                    }}
                    autoFocus
                  />
                </label>

                <label className="form-field">
                  <span>Month</span>
                  <select
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                  >
                    {Array.from({ length: 12 }, (_, idx) => {
                      const m = idx + 1;
                      const label = new Date(2026, idx, 1).toLocaleDateString(
                        "en-IN",
                        { month: "long" }
                      );
                      return (
                        <option key={m} value={m}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="form-field">
                  <span>Year</span>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  />
                </label>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-btn">
                  {editingBudget ? "Save Budget" : "Create Budget"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
