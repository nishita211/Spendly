import {
  calculateBudgetProgress,
  calculateCategoryBreakdown,
  calculateSummary,
  formatCurrency,
  formatMonthLabel,
  getMonthlyEquivalent,
  getPreviousMonthKey,
  getTransactionsForMonth,
  roundMoney,
} from "./finance";

export const AI_DISCLAIMER =
  "Note: Spendly AI gives general educational insights based only on your recorded Spendly data. It is not a certified financial advisor and does not guarantee investment returns.";

/**
 * Local grounded fallback used automatically if the FastAPI backend is offline.
 */
export function generateLocalAiReply({
  question,
  transactions,
  budgets,
  subscriptions,
  selectedMonth,
}) {
  const q = String(question || "").trim().toLowerCase();
  const periodLabel = formatMonthLabel(selectedMonth);

  if (transactions.length === 0) {
    return {
      reply:
        "You haven't recorded any transactions yet. Add your income and expenses (or import a CSV statement) so I can analyze your real spending data.",
      provider: "browser-engine",
      disclaimer: AI_DISCLAIMER,
      period: periodLabel,
    };
  }

  const activeTx = getTransactionsForMonth(transactions, selectedMonth);
  const summary = calculateSummary(activeTx);
  const categories = calculateCategoryBreakdown(activeTx);

  for (const cat of categories) {
    const regex = new RegExp(`\\b${cat.name.toLowerCase()}\\b`);
    if (regex.test(q)) {
      return {
        reply: `In ${periodLabel}, you spent **${formatCurrency(cat.amount)}** on **${cat.name}**, which is **${cat.percent}%** of your total expenses (${formatCurrency(summary.totalExpenses)}).`,
        provider: "browser-engine",
        disclaimer: AI_DISCLAIMER,
        period: periodLabel,
      };
    }
  }

  if (q.includes("last week") || q.includes("7 days") || q.includes("past week")) {
    const now = new Date();
    const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
    const pad = (n) => String(n).padStart(2, "0");
    const fromISO = `${weekAgo.getFullYear()}-${pad(weekAgo.getMonth() + 1)}-${pad(weekAgo.getDate())}`;
    const toISO = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const recent = transactions.filter(
      (t) => t.type === "expense" && t.date >= fromISO && t.date <= toISO
    );
    const total = recent.reduce((s, t) => roundMoney(s + t.amount), 0);
    return {
      reply: `Over the last 7 days (${fromISO} to ${toISO}), you spent **${formatCurrency(total)}** across **${recent.length}** expense transactions.`,
      provider: "browser-engine",
      disclaimer: AI_DISCLAIMER,
      period: periodLabel,
    };
  }

  if (q.includes("compare") || q.includes("last month") || q.includes("previous month")) {
    if (selectedMonth === "ALL") {
      return {
        reply:
          "Select a specific month in the top-right Month Selector so I can compare it with the previous month.",
        provider: "browser-engine",
        disclaimer: AI_DISCLAIMER,
        period: periodLabel,
      };
    }
    const prevKey = getPreviousMonthKey(selectedMonth);
    const prevSummary = calculateSummary(
      getTransactionsForMonth(transactions, prevKey)
    );
    if (prevSummary.totalExpenses === 0 && prevSummary.totalIncome === 0) {
      return {
        reply: `You spent **${formatCurrency(summary.totalExpenses)}** in ${periodLabel}, with no recorded transactions in ${formatMonthLabel(prevKey)} to compare against yet.`,
        provider: "browser-engine",
        disclaimer: AI_DISCLAIMER,
        period: periodLabel,
      };
    }
    const diff = roundMoney(summary.totalExpenses - prevSummary.totalExpenses);
    const changeText =
      diff > 0
        ? `**${formatCurrency(diff)} higher** than`
        : diff < 0
        ? `**${formatCurrency(Math.abs(diff))} lower** than`
        : "**equal to**";
    return {
      reply: `Comparison (${periodLabel} vs ${formatMonthLabel(prevKey)}):\n- ${periodLabel}: **${formatCurrency(summary.totalExpenses)}**\n- ${formatMonthLabel(prevKey)}: **${formatCurrency(prevSummary.totalExpenses)}**\n- Your spending is ${changeText} ${formatMonthLabel(prevKey)}.`,
      provider: "browser-engine",
      disclaimer: AI_DISCLAIMER,
      period: periodLabel,
    };
  }

  if (
    q.includes("most") ||
    q.includes("biggest") ||
    q.includes("highest") ||
    q.includes("where did i spend")
  ) {
    if (categories.length === 0) {
      return {
        reply: `You have ₹0 in expenses recorded for ${periodLabel}.`,
        provider: "browser-engine",
        disclaimer: AI_DISCLAIMER,
        period: periodLabel,
      };
    }
    const top = categories[0];
    return {
      reply: `Your biggest expense category in ${periodLabel} is **${top.name}** at **${formatCurrency(top.amount)}** (**${top.percent}%** of total spending).`,
      provider: "browser-engine",
      disclaimer: AI_DISCLAIMER,
      period: periodLabel,
    };
  }

  if (q.includes("how much") && (q.includes("save") || q.includes("saved"))) {
    const status =
      summary.savings >= 0
        ? `You saved **${formatCurrency(summary.savings)}** (**${summary.savingsRate}%** of your ${formatCurrency(summary.totalIncome)} income)`
        : `Your expenses exceeded your income by **${formatCurrency(Math.abs(summary.savings))}**`;
    return {
      reply: `In ${periodLabel}: ${status}.`,
      provider: "browser-engine",
      disclaimer: AI_DISCLAIMER,
      period: periodLabel,
    };
  }

  if (q.includes("reduce") || q.includes("save") || q.includes("spending too much")) {
    const discretionary = categories.filter((c) =>
      ["Food", "Shopping", "Entertainment", "Other"].includes(c.name)
    );
    const activeSubs = subscriptions.filter((s) => s.status === "active");
    const subMonthly = activeSubs.reduce(
      (sum, s) =>
        roundMoney(sum + getMonthlyEquivalent(s.amount, s.billingCycle)),
      0
    );
    const tips = discretionary
      .slice(0, 2)
      .map(
        (c) =>
          `- Trim **${c.name}** (${formatCurrency(c.amount)}) by ~15% → saves ~**${formatCurrency(roundMoney(c.amount * 0.15))}**`
      );
    if (activeSubs.length > 0) {
      tips.push(
        `- Review your **${activeSubs.length} active subscriptions** (${formatCurrency(subMonthly)}/month)`
      );
    }
    return {
      reply: `Based on ${periodLabel}, here are realistic ways to cut back:\n${
        tips.length > 0 ? tips.join("\n") : "- Track discretionary categories with monthly Budgets."
      }\n\n*General educational guideline: many budgets aim for 50% needs, 30% wants, and 20% savings.*`,
      provider: "browser-engine",
      disclaimer: AI_DISCLAIMER,
      period: periodLabel,
    };
  }

  const budgetWarnings = calculateBudgetProgress(
    budgets,
    transactions,
    selectedMonth
  ).filter((b) => b.status !== "healthy");

  return {
    reply: `Here is your summary for **${periodLabel}**:\n- Income: **${formatCurrency(summary.totalIncome)}**\n- Expenses: **${formatCurrency(summary.totalExpenses)}**\n- Net Savings: **${formatCurrency(summary.savings)}** (${summary.savingsRate}% rate)\n- Top category: ${
      categories[0]
        ? `**${categories[0].name}** (${formatCurrency(categories[0].amount)}, ${categories[0].percent}%)`
        : "No expenses yet"
    }${
      budgetWarnings.length > 0
        ? `\n- Budget Alert: **${budgetWarnings[0].category}** is at **${budgetWarnings[0].percent}%** used.`
        : ""
    }`,
    provider: "browser-engine",
    disclaimer: AI_DISCLAIMER,
    period: periodLabel,
  };
}
