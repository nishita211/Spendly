import { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Repeat,
  CalendarClock,
  Check,
  PauseCircle,
  PlayCircle,
  X,
} from "lucide-react";
import { EXPENSE_CATEGORIES, getTodayISO } from "../data/constants";
import {
  advanceBillingDate,
  formatCurrency,
  formatDate,
  getDaysUntil,
  getMonthlyEquivalent,
  roundMoney,
} from "../utils/finance";

const BILLING_CYCLES = ["Monthly", "Yearly", "Quarterly", "Weekly"];

export default function SubscriptionsPage({
  subscriptions,
  transactions,
  onSaveSubscription,
  onDeleteSubscription,
  onLogSubscriptionPayment,
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [billingCycle, setBillingCycle] = useState("Monthly");
  const [nextPaymentDate, setNextPaymentDate] = useState(getTodayISO());
  const [category, setCategory] = useState("Entertainment");
  const [status, setStatus] = useState("active");
  const [formError, setFormError] = useState("");

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === "active"),
    [subscriptions]
  );

  const monthlyTotal = useMemo(
    () =>
      activeSubs.reduce(
        (sum, s) =>
          roundMoney(sum + getMonthlyEquivalent(s.amount, s.billingCycle)),
        0
      ),
    [activeSubs]
  );

  const upcomingPayments = useMemo(() => {
    return [...activeSubs]
      .map((s) => ({
        ...s,
        daysUntil: getDaysUntil(s.nextPaymentDate),
      }))
      .sort((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate));
  }, [activeSubs]);

  const dueSoonCount = upcomingPayments.filter(
    (s) => s.daysUntil !== null && s.daysUntil <= 7
  ).length;

  const subscriptionHistory = useMemo(() => {
    const subNames = subscriptions.map((s) => s.name.trim().toLowerCase());
    return transactions
      .filter((tx) => {
        if (tx.type !== "expense") return false;
        const lowerTitle = (tx.title || "").toLowerCase();
        const lowerDesc = (tx.description || "").toLowerCase();
        return (
          lowerDesc.includes("subscription payment") ||
          subNames.some((n) => n && lowerTitle.includes(n))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 10);
  }, [subscriptions, transactions]);

  const openAddModal = () => {
    setEditingSub(null);
    setName("");
    setAmount("");
    setBillingCycle("Monthly");
    setNextPaymentDate(getTodayISO());
    setCategory("Entertainment");
    setStatus("active");
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (sub) => {
    setEditingSub(sub);
    setName(sub.name);
    setAmount(String(sub.amount));
    setBillingCycle(sub.billingCycle);
    setNextPaymentDate(sub.nextPaymentDate);
    setCategory(sub.category);
    setStatus(sub.status);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    const parsedAmount = roundMoney(amount);

    if (!trimmed) {
      setFormError("Please enter a subscription name.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Please enter a valid amount greater than 0.");
      return;
    }
    if (!nextPaymentDate) {
      setFormError("Please select the next payment date.");
      return;
    }

    await onSaveSubscription({
      id:
        editingSub?.id ||
        `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      amount: parsedAmount,
      billingCycle,
      nextPaymentDate,
      category,
      status,
    });

    setIsModalOpen(false);
    setEditingSub(null);
  };

  const handleToggleStatus = async (sub) => {
    await onSaveSubscription({
      ...sub,
      status: sub.status === "active" ? "paused" : "active",
    });
  };

  const handleMarkPaid = async (sub) => {
    const nextDate = advanceBillingDate(sub.nextPaymentDate, sub.billingCycle);
    await onLogSubscriptionPayment(sub, nextDate);
  };

  const formatDueLabel = (daysUntil) => {
    if (daysUntil === null) return "Scheduled";
    if (daysUntil < 0) return `Overdue by ${Math.abs(daysUntil)}d`;
    if (daysUntil === 0) return "Due today";
    if (daysUntil === 1) return "Due tomorrow";
    return `In ${daysUntil} days`;
  };

  return (
    <div className="subscriptions-page">
      <div className="panel page-toolbar">
        <div>
          <h3>Recurring Payments & Subscriptions</h3>
          <p className="muted">
            Track Netflix, Spotify, gym memberships, and recurring bills so
            renewals never catch you off guard.
          </p>
        </div>

        <button type="button" className="primary-btn" onClick={openAddModal}>
          <Plus size={17} />
          <span>Add Subscription</span>
        </button>
      </div>

      <div className="tx-stats-strip">
        <div className="tx-stat">
          <span>Monthly Subscription Total</span>
          <strong>{formatCurrency(monthlyTotal)}</strong>
        </div>
        <div className="tx-stat">
          <span>Annual Projection</span>
          <strong>{formatCurrency(roundMoney(monthlyTotal * 12))}</strong>
        </div>
        <div className="tx-stat">
          <span>Active Subscriptions</span>
          <strong className="positive">{activeSubs.length}</strong>
        </div>
        <div className="tx-stat">
          <span>Due Within 7 Days</span>
          <strong className={dueSoonCount > 0 ? "negative" : "positive"}>
            {dueSoonCount}
          </strong>
        </div>
      </div>

      {subscriptions.length === 0 ? (
        <section className="panel empty-state">
          <h4>No subscriptions tracked yet</h4>
          <p className="muted">
            Add your recurring services like Netflix, Spotify, Amazon Prime, or
            Gym membership to monitor monthly costs and upcoming renewals.
          </p>
          <button type="button" className="primary-btn" onClick={openAddModal}>
            <Plus size={17} />
            <span>Add First Subscription</span>
          </button>
        </section>
      ) : (
        <div className="subs-layout">
          <section className="panel">
            <div className="section-heading">
              <div>
                <h3>Active & Paused Subscriptions</h3>
                <p className="muted">
                  All recurring commitments ({subscriptions.length} total)
                </p>
              </div>
            </div>

            <div className="transaction-list">
              {subscriptions.map((sub) => {
                const isConfirming = confirmDeleteId === sub.id;
                return (
                  <div
                    className={`transaction-row tx-manage-row ${
                      sub.status === "paused" ? "row-dimmed" : ""
                    }`}
                    key={sub.id}
                  >
                    <div className="transaction-icon">
                      <Repeat size={18} />
                    </div>

                    <div className="transaction-name">
                      <strong>{sub.name}</strong>
                      <div className="transaction-meta">
                        <small>{sub.category}</small>
                        <span className="payment-badge">{sub.billingCycle}</span>
                        {sub.status === "paused" && (
                          <span className="dup-badge">Paused</span>
                        )}
                      </div>
                    </div>

                    <span className="transaction-date">
                      Next: {formatDate(sub.nextPaymentDate)}
                    </span>

                    <strong className="amount">
                      {formatCurrency(sub.amount)}
                    </strong>

                    <div className="row-actions">
                      {isConfirming ? (
                        <div className="inline-confirm">
                          <button
                            type="button"
                            className="danger-btn-sm"
                            onClick={() => {
                              onDeleteSubscription(sub.id);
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
                            title={
                              sub.status === "active"
                                ? "Pause subscription"
                                : "Resume subscription"
                            }
                            onClick={() => handleToggleStatus(sub)}
                          >
                            {sub.status === "active" ? (
                              <PauseCircle size={16} />
                            ) : (
                              <PlayCircle size={16} />
                            )}
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="Edit subscription"
                            onClick={() => openEditModal(sub)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger"
                            title="Delete subscription"
                            onClick={() => setConfirmDeleteId(sub.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel">
            <div className="section-heading">
              <div>
                <h3>Upcoming Payments</h3>
                <p className="muted">
                  Click &ldquo;Mark Paid&rdquo; to log the expense and advance
                  the renewal date.
                </p>
              </div>
              <CalendarClock size={20} className="muted" />
            </div>

            {upcomingPayments.length === 0 ? (
              <p className="muted">No active upcoming subscriptions.</p>
            ) : (
              <div className="upcoming-list">
                {upcomingPayments.map((sub) => {
                  const isUrgent = sub.daysUntil !== null && sub.daysUntil <= 7;
                  return (
                    <div className="upcoming-item" key={sub.id}>
                      <div>
                        <strong>{sub.name}</strong>
                        <div className="transaction-meta">
                          <small>{formatDate(sub.nextPaymentDate)}</small>
                          <span
                            className={`due-pill ${
                              isUrgent ? "urgent" : "normal"
                            }`}
                          >
                            {formatDueLabel(sub.daysUntil)}
                          </span>
                        </div>
                      </div>

                      <div className="upcoming-right">
                        <strong>{formatCurrency(sub.amount)}</strong>
                        <button
                          type="button"
                          className="secondary-btn-sm"
                          onClick={() => handleMarkPaid(sub)}
                        >
                          <Check size={14} />
                          <span>Mark Paid</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <section className="panel">
        <div className="section-heading">
          <div>
            <h3>Subscription Payment History</h3>
            <p className="muted">
              Matching recurring payments recorded in your transactions
            </p>
          </div>
        </div>

        {subscriptionHistory.length === 0 ? (
          <p className="muted">
            No subscription payments recorded yet. Logging a payment or
            importing statements with subscription names will show up here.
          </p>
        ) : (
          <div className="transaction-list">
            {subscriptionHistory.map((tx) => (
              <div className="transaction-row" key={tx.id}>
                <div className="transaction-icon">
                  <Repeat size={17} />
                </div>
                <div className="transaction-name">
                  <strong>{tx.title}</strong>
                  <div className="transaction-meta">
                    <small>{tx.category}</small>
                    <span className="payment-badge">{tx.paymentMethod}</span>
                  </div>
                </div>
                <span className="transaction-date">{formatDate(tx.date)}</span>
                <strong className="amount">-{formatCurrency(tx.amount)}</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      {isModalOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sub-modal-title"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="modal-card modal-card-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="sub-modal-title">
                  {editingSub ? "Edit Subscription" : "Add Subscription"}
                </h2>
                <p className="muted">
                  Track recurring services, bills, and memberships.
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
                  <span>Subscription Name *</span>
                  <input
                    type="text"
                    placeholder="e.g., Netflix, Spotify, Gym Membership"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formError) setFormError("");
                    }}
                    autoFocus
                  />
                </label>

                <label className="form-field">
                  <span>Amount (₹) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    placeholder="199"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      if (formError) setFormError("");
                    }}
                  />
                </label>

                <label className="form-field">
                  <span>Billing Cycle</span>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value)}
                  >
                    {BILLING_CYCLES.map((cycle) => (
                      <option key={cycle} value={cycle}>
                        {cycle}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field">
                  <span>Next Payment Date *</span>
                  <input
                    type="date"
                    value={nextPaymentDate}
                    onChange={(e) => setNextPaymentDate(e.target.value)}
                  />
                </label>

                <label className="form-field">
                  <span>Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field form-field-full">
                  <span>Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                  </select>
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
                  {editingSub ? "Save Changes" : "Add Subscription"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
