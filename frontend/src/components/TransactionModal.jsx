import { useState } from "react";
import { X } from "lucide-react";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  getTodayISO,
} from "../data/constants";
import { roundMoney } from "../utils/finance";

export default function TransactionModal({
  initialTransaction,
  onClose,
  onSave,
}) {
  const isEditing = Boolean(initialTransaction);

  const [type, setType] = useState(initialTransaction?.type || "expense");
  const [title, setTitle] = useState(initialTransaction?.title || "");
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : ""
  );
  const [category, setCategory] = useState(
    initialTransaction?.category || "Food"
  );
  const [date, setDate] = useState(initialTransaction?.date || getTodayISO());
  const [paymentMethod, setPaymentMethod] = useState(
    initialTransaction?.paymentMethod || "UPI"
  );
  const [description, setDescription] = useState(
    initialTransaction?.description || ""
  );
  const [error, setError] = useState("");

  const availableCategories =
    type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType) => {
    setType(nextType);
    const nextList =
      nextType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const parsedAmount = roundMoney(amount);

    if (!trimmedTitle) {
      setError("Please enter a transaction title.");
      return;
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid amount greater than 0.");
      return;
    }

    if (!date) {
      setError("Please select a valid date.");
      return;
    }

    onSave({
      id: initialTransaction?.id || `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: trimmedTitle,
      amount: parsedAmount,
      type,
      category,
      date,
      paymentMethod,
      description: description.trim(),
    });
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="tx-modal-title">
              {isEditing ? "Edit Transaction" : "Add Transaction"}
            </h2>
            <p className="muted">
              {isEditing
                ? "Update the details below — your dashboard recalculates automatically."
                : "Record real income or expenses to update your Spendly dashboard."}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="tx-form">
          <div className="type-toggle" role="group" aria-label="Transaction type">
            <button
              type="button"
              className={`type-btn ${type === "expense" ? "active-expense" : ""}`}
              onClick={() => handleTypeChange("expense")}
            >
              Expense
            </button>
            <button
              type="button"
              className={`type-btn ${type === "income" ? "active-income" : ""}`}
              onClick={() => handleTypeChange("income")}
            >
              Income
            </button>
          </div>

          {error && <div className="form-error">{error}</div>}

          <div className="form-grid">
            <label className="form-field form-field-full">
              <span>Transaction Title *</span>
              <input
                type="text"
                placeholder={
                  type === "income"
                    ? "e.g., Monthly Salary, Freelance Project"
                    : "e.g., Grocery Store, Metro Ticket, Electricity Bill"
                }
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError("");
                }}
                autoFocus
              />
            </label>

            <label className="form-field">
              <span>Amount (₹) *</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  if (error) setError("");
                }}
              />
            </label>

            <label className="form-field">
              <span>Date *</span>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (error) setError("");
                }}
              />
            </label>

            <label className="form-field">
              <span>Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {!availableCategories.includes(category) && (
                  <option value={category}>{category}</option>
                )}
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span>Payment Method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field form-field-full">
              <span>Description (optional)</span>
              <textarea
                rows={2}
                placeholder="Add any helpful notes about this transaction..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn">
              {isEditing ? "Save Changes" : "Add Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
