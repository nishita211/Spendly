import { useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Target,
  PiggyBank,
  CheckCircle2,
  X,
} from "lucide-react";
import { getTodayISO } from "../data/constants";
import {
  calculateGoalMetrics,
  formatCurrency,
  formatDate,
  roundMoney,
} from "../utils/finance";

export default function SavingsGoalsPage({
  goals,
  onSaveGoal,
  onDeleteGoal,
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [goalName, setGoalName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [savedAmount, setSavedAmount] = useState("");
  const [targetDate, setTargetDate] = useState(getTodayISO());
  const [formError, setFormError] = useState("");

  const [addingToGoal, setAddingToGoal] = useState(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [contributionError, setContributionError] = useState("");

  const enrichedGoals = useMemo(
    () =>
      goals.map((g) => ({
        ...g,
        metrics: calculateGoalMetrics(g),
      })),
    [goals]
  );

  const totals = useMemo(() => {
    let totalTarget = 0;
    let totalSaved = 0;
    let completedCount = 0;

    for (const item of enrichedGoals) {
      totalTarget = roundMoney(totalTarget + item.metrics.targetAmount);
      totalSaved = roundMoney(totalSaved + item.metrics.savedAmount);
      if (item.metrics.isCompleted) completedCount += 1;
    }

    const overallPercent =
      totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;

    return {
      totalTarget,
      totalSaved,
      totalRemaining: roundMoney(Math.max(0, totalTarget - totalSaved)),
      overallPercent,
      completedCount,
    };
  }, [enrichedGoals]);

  const openAddModal = () => {
    setEditingGoal(null);
    setGoalName("");
    setTargetAmount("");
    setSavedAmount("");
    const defaultNextYear = new Date();
    defaultNextYear.setMonth(defaultNextYear.getMonth() + 6);
    const yyyy = defaultNextYear.getFullYear();
    const mm = String(defaultNextYear.getMonth() + 1).padStart(2, "0");
    const dd = String(defaultNextYear.getDate()).padStart(2, "0");
    setTargetDate(`${yyyy}-${mm}-${dd}`);
    setFormError("");
    setIsModalOpen(true);
  };

  const openEditModal = (goal) => {
    setEditingGoal(goal);
    setGoalName(goal.goalName);
    setTargetAmount(String(goal.targetAmount));
    setSavedAmount(goal.savedAmount ? String(goal.savedAmount) : "");
    setTargetDate(goal.targetDate);
    setFormError("");
    setIsModalOpen(true);
  };

  const handleSubmitGoal = async (e) => {
    e.preventDefault();
    const trimmed = goalName.trim();
    const parsedTarget = roundMoney(targetAmount);
    const parsedSaved = roundMoney(savedAmount || 0);

    if (!trimmed) {
      setFormError("Please enter a goal name.");
      return;
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
      setFormError("Target amount must be greater than 0.");
      return;
    }
    if (!Number.isFinite(parsedSaved) || parsedSaved < 0) {
      setFormError("Saved amount cannot be negative.");
      return;
    }
    if (!targetDate) {
      setFormError("Please select a target date.");
      return;
    }

    await onSaveGoal({
      id:
        editingGoal?.id ||
        `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      goalName: trimmed,
      targetAmount: parsedTarget,
      savedAmount: parsedSaved,
      targetDate,
    });

    setIsModalOpen(false);
    setEditingGoal(null);
  };

  const handleSubmitContribution = async (e) => {
    e.preventDefault();
    if (!addingToGoal) return;
    const added = roundMoney(contributionAmount);
    if (!Number.isFinite(added) || added <= 0) {
      setContributionError("Enter an amount greater than 0.");
      return;
    }

    const updatedSaved = roundMoney(addingToGoal.savedAmount + added);
    await onSaveGoal({
      ...addingToGoal,
      savedAmount: updatedSaved,
    });

    setAddingToGoal(null);
    setContributionAmount("");
    setContributionError("");
  };

  return (
    <div className="goals-page">
      <div className="panel page-toolbar">
        <div>
          <h3>Savings Goals</h3>
          <p className="muted">
            Plan for laptops, trips, emergency funds, or big purchases and track
            every rupee saved.
          </p>
        </div>

        <button type="button" className="primary-btn" onClick={openAddModal}>
          <Plus size={17} />
          <span>New Savings Goal</span>
        </button>
      </div>

      <div className="tx-stats-strip">
        <div className="tx-stat">
          <span>Active Goals</span>
          <strong>
            {goals.length} ({totals.completedCount} completed)
          </strong>
        </div>
        <div className="tx-stat">
          <span>Total Saved</span>
          <strong className="positive">
            {formatCurrency(totals.totalSaved)}
          </strong>
        </div>
        <div className="tx-stat">
          <span>Total Target</span>
          <strong>{formatCurrency(totals.totalTarget)}</strong>
        </div>
        <div className="tx-stat">
          <span>Overall Progress</span>
          <strong className="positive">{totals.overallPercent}%</strong>
        </div>
      </div>

      {enrichedGoals.length === 0 ? (
        <section className="panel empty-state">
          <h4>No savings goals yet</h4>
          <p className="muted">
            Create your first goal — such as an Emergency Fund, Buy a Laptop, or
            Save for a Trip — and add contributions anytime.
          </p>
          <button type="button" className="primary-btn" onClick={openAddModal}>
            <Plus size={17} />
            <span>Create First Goal</span>
          </button>
        </section>
      ) : (
        <div className="budgets-grid">
          {enrichedGoals.map((goal) => {
            const { metrics } = goal;
            const isConfirming = confirmDeleteId === goal.id;
            return (
              <section
                className={`panel budget-card ${
                  metrics.isCompleted ? "goal-done" : ""
                }`}
                key={goal.id}
              >
                <div className="budget-card-top">
                  <div>
                    <div className="budget-title-row">
                      <h3>{goal.goalName}</h3>
                      {metrics.isCompleted ? (
                        <span className="budget-badge healthy">
                          <CheckCircle2 size={13} />
                          <span>Goal Reached!</span>
                        </span>
                      ) : (
                        <span className="budget-badge healthy">
                          <Target size={13} />
                          <span>{metrics.percent}% saved</span>
                        </span>
                      )}
                    </div>
                    <p className="muted">
                      Target Date: {formatDate(goal.targetDate)}
                      {!metrics.isCompleted &&
                        metrics.daysLeft !== null &&
                        (metrics.daysLeft >= 0
                          ? ` (${metrics.daysLeft}d left)`
                          : " (Past target date)")}
                    </p>
                  </div>

                  <div className="row-actions">
                    {isConfirming ? (
                      <div className="inline-confirm">
                        <button
                          type="button"
                          className="danger-btn-sm"
                          onClick={() => {
                            onDeleteGoal(goal.id);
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
                          onClick={() => openEditModal(goal)}
                          aria-label={`Edit ${goal.goalName}`}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => setConfirmDeleteId(goal.id)}
                          aria-label={`Delete ${goal.goalName}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="budget-progress-track">
                  <div
                    className="budget-progress-fill healthy"
                    style={{ width: `${metrics.barPercent}%` }}
                  />
                </div>

                <div className="budget-metrics">
                  <div>
                    <small className="muted">Saved / Target</small>
                    <strong>
                      {formatCurrency(metrics.savedAmount)} /{" "}
                      {formatCurrency(metrics.targetAmount)}
                    </strong>
                  </div>
                  <div className="align-right">
                    <small className="muted">Remaining</small>
                    <strong className="positive">
                      {formatCurrency(metrics.remaining)}
                    </strong>
                  </div>
                </div>

                <div className="goal-footer">
                  <small className="muted">
                    {metrics.isCompleted
                      ? "Congratulations — you hit your savings target!"
                      : `Save ~${formatCurrency(metrics.monthlyNeeded)}/month to stay on track`}
                  </small>
                  {!metrics.isCompleted && (
                    <button
                      type="button"
                      className="secondary-btn-sm"
                      onClick={() => {
                        setAddingToGoal(goal);
                        setContributionAmount("");
                        setContributionError("");
                      }}
                    >
                      <PiggyBank size={14} />
                      <span>+ Add Savings</span>
                    </button>
                  )}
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
          aria-labelledby="goal-modal-title"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="modal-card modal-card-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="goal-modal-title">
                  {editingGoal ? "Edit Savings Goal" : "New Savings Goal"}
                </h2>
                <p className="muted">
                  Set a clear target amount and date to stay motivated.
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

            <form onSubmit={handleSubmitGoal} className="tx-form">
              {formError && <div className="form-error">{formError}</div>}

              <div className="form-grid">
                <label className="form-field form-field-full">
                  <span>Goal Name *</span>
                  <input
                    type="text"
                    placeholder="e.g., Emergency Fund, Buy a Laptop, Goa Trip"
                    value={goalName}
                    onChange={(e) => {
                      setGoalName(e.target.value);
                      if (formError) setFormError("");
                    }}
                    autoFocus
                  />
                </label>

                <label className="form-field">
                  <span>Target Amount (₹) *</span>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    placeholder="50000"
                    value={targetAmount}
                    onChange={(e) => {
                      setTargetAmount(e.target.value);
                      if (formError) setFormError("");
                    }}
                  />
                </label>

                <label className="form-field">
                  <span>Already Saved (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    value={savedAmount}
                    onChange={(e) => {
                      setSavedAmount(e.target.value);
                      if (formError) setFormError("");
                    }}
                  />
                </label>

                <label className="form-field form-field-full">
                  <span>Target Date *</span>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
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
                  {editingGoal ? "Save Changes" : "Create Goal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {addingToGoal && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-savings-title"
          onClick={() => setAddingToGoal(null)}
        >
          <div
            className="modal-card modal-card-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="add-savings-title">Add Savings</h2>
                <p className="muted">
                  Contributing toward <strong>{addingToGoal.goalName}</strong>
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAddingToGoal(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitContribution} className="tx-form">
              {contributionError && (
                <div className="form-error">{contributionError}</div>
              )}

              <label className="form-field">
                <span>Amount to Add (₹) *</span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="e.g., 2000"
                  value={contributionAmount}
                  onChange={(e) => {
                    setContributionAmount(e.target.value);
                    if (contributionError) setContributionError("");
                  }}
                  autoFocus
                />
              </label>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setAddingToGoal(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-btn">
                  Add to Goal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
