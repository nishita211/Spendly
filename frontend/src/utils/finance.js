import { getTodayISO } from "../data/constants.js";

/**
 * Rounds currency math to 2 decimal places to avoid floating-point drift
 * (e.g., 0.1 + 0.2 becoming 0.30000000000000004).
 */
export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

let activeCurrencySymbol = "₹";

export function setActiveCurrencySymbol(symbol) {
  activeCurrencySymbol = symbol || "₹";
}

/**
 * Formats numbers in Indian numbering style (e.g. ₹1,50,000 or -₹450.50).
 */
export function formatCurrency(amount, currencySymbol = activeCurrencySymbol) {
  const safe = roundMoney(amount);
  const absFormatted = Math.abs(safe).toLocaleString("en-IN", {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return safe < 0
    ? `-${currencySymbol}${absFormatted}`
    : `${currencySymbol}${absFormatted}`;
}

/**
 * Parses YYYY-MM-DD safely in local time and returns e.g. "12 Dec 2026".
 */
export function formatDate(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "";
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [year, month, day] = parts;
  const dateObj = new Date(year, month - 1, day);
  return dateObj.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/**
 * Extracts "YYYY-MM" from a "YYYY-MM-DD" date string.
 */
export function getMonthKey(isoDate) {
  if (!isoDate || typeof isoDate !== "string" || isoDate.length < 7) return "";
  return isoDate.slice(0, 7);
}

/**
 * Converts "2026-12" into "December 2026".
 */
export function formatMonthLabel(monthKey) {
  if (monthKey === "ALL") return "All Months";
  const parts = monthKey.split("-").map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) return monthKey;
  const [year, month] = parts;
  const dateObj = new Date(year, month - 1, 1);
  return dateObj.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

/**
 * Returns the previous month key for a given "YYYY-MM" string.
 */
export function getPreviousMonthKey(monthKey) {
  if (!monthKey || monthKey === "ALL") return "";
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return "";
  const prevDate = new Date(year, month - 2, 1);
  return `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Builds a sorted list of unique "YYYY-MM" months from transactions + current month.
 */
export function getAvailableMonths(transactions) {
  const currentMonth = getMonthKey(getTodayISO());
  const monthSet = new Set([currentMonth]);

  for (const tx of transactions) {
    const key = getMonthKey(tx.date);
    if (key) monthSet.add(key);
  }

  return Array.from(monthSet).sort((a, b) => b.localeCompare(a));
}

/**
 * Filters transactions to a month key (or returns all when monthKey === "ALL").
 */
export function getTransactionsForMonth(transactions, monthKey) {
  if (!monthKey || monthKey === "ALL") return transactions;
  return transactions.filter((tx) => getMonthKey(tx.date) === monthKey);
}

/**
 * Computes real-time financial summary from any array of transactions.
 */
export function calculateSummary(transactions) {
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const tx of transactions) {
    const amount = roundMoney(tx.amount);
    if (amount <= 0) continue;
    if (tx.type === "income") {
      totalIncome = roundMoney(totalIncome + amount);
    } else {
      totalExpenses = roundMoney(totalExpenses + amount);
    }
  }

  const balance = roundMoney(totalIncome - totalExpenses);
  const savings = balance;
  const savingsRate =
    totalIncome > 0 ? roundMoney((balance / totalIncome) * 100) : 0;

  return {
    totalIncome,
    totalExpenses,
    balance,
    savings,
    savingsRate,
    transactionCount: transactions.length,
  };
}

/**
 * Computes real-time expense breakdown by category with exact percentages.
 */
export function calculateCategoryBreakdown(transactions) {
  const totalsByCategory = {};
  let totalExpenses = 0;

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    const amount = roundMoney(tx.amount);
    if (amount <= 0) continue;

    const category = tx.category || "Other";
    totalsByCategory[category] = roundMoney(
      (totalsByCategory[category] || 0) + amount
    );
    totalExpenses = roundMoney(totalExpenses + amount);
  }

  if (totalExpenses === 0) return [];

  return Object.entries(totalsByCategory)
    .map(([name, amount]) => ({
      name,
      amount,
      percent: Math.round((amount / totalExpenses) * 100),
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Generates an honest, data-driven insight from the user's real transactions.
 */
export function generateAiInsight(
  allTransactions,
  activeTransactions,
  selectedMonth
) {
  const summary = calculateSummary(activeTransactions);
  const breakdown = calculateCategoryBreakdown(activeTransactions);
  const periodLabel =
    selectedMonth === "ALL" ? "overall" : `in ${formatMonthLabel(selectedMonth)}`;

  if (activeTransactions.length === 0) {
    return `You have no recorded transactions ${periodLabel} yet. Add your first income or expense to unlock real-time spending insights.`;
  }

  if (summary.totalExpenses === 0 && summary.totalIncome > 0) {
    return `You recorded ${formatCurrency(summary.totalIncome)} in income ${periodLabel} with ₹0 in expenses so far. Keep tracking every purchase to see your spending habits.`;
  }

  const topCategory = breakdown[0];
  let comparisonNote = "";

  if (selectedMonth !== "ALL") {
    const prevKey = getPreviousMonthKey(selectedMonth);
    const prevTransactions = getTransactionsForMonth(allTransactions, prevKey);
    const prevSummary = calculateSummary(prevTransactions);

    if (prevSummary.totalExpenses > 0) {
      const diff = roundMoney(summary.totalExpenses - prevSummary.totalExpenses);
      if (diff > 0) {
        comparisonNote = ` Your spending is ${formatCurrency(diff)} higher than ${formatMonthLabel(prevKey)}.`;
      } else if (diff < 0) {
        comparisonNote = ` Great job — your spending is ${formatCurrency(Math.abs(diff))} lower than ${formatMonthLabel(prevKey)}.`;
      } else {
        comparisonNote = ` Your spending matches ${formatMonthLabel(prevKey)}.`;
      }
    }
  }

  const balanceNote =
    summary.balance < 0
      ? ` Notice: your expenses exceed your income by ${formatCurrency(Math.abs(summary.balance))}.`
      : summary.totalIncome > 0
      ? ` You have saved ${summary.savingsRate}% of your income (${formatCurrency(summary.savings)}).`
      : "";

  if (topCategory) {
    return `You spent ${formatCurrency(topCategory.amount)} on ${topCategory.name} ${periodLabel} (${topCategory.percent}% of total expenses).${comparisonNote}${balanceNote}`;
  }

  return `Total expenses ${periodLabel} are ${formatCurrency(summary.totalExpenses)}.${comparisonNote}${balanceNote}`;
}

/**
 * Applies search, filters, and sorting to transactions.
 */
export function filterAndSortTransactions(transactions, filters) {
  const {
    search = "",
    type = "ALL",
    category = "ALL",
    paymentMethod = "ALL",
    startDate = "",
    endDate = "",
    sortBy = "date-desc",
  } = filters;

  const query = search.trim().toLowerCase();

  const filtered = transactions.filter((tx) => {
    if (type !== "ALL" && tx.type !== type) return false;
    if (category !== "ALL" && tx.category !== category) return false;
    if (paymentMethod !== "ALL" && tx.paymentMethod !== paymentMethod) {
      return false;
    }
    if (startDate && tx.date < startDate) return false;
    if (endDate && tx.date > endDate) return false;

    if (query) {
      const haystack = [
        tx.title,
        tx.category,
        tx.paymentMethod,
        tx.description || "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    switch (sortBy) {
      case "date-asc":
        return a.date.localeCompare(b.date);
      case "amount-desc":
        return b.amount - a.amount;
      case "amount-asc":
        return a.amount - b.amount;
      case "date-desc":
      default:
        return b.date.localeCompare(a.date);
    }
  });
}


/**
 * Converts "2026-12" into short label "Dec '26" for compact chart axes.
 */
export function formatShortMonth(monthKey) {
  const parts = monthKey.split("-").map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) return monthKey;
  const [year, month] = parts;
  const dateObj = new Date(year, month - 1, 1);
  return dateObj.toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
  });
}

/**
 * Builds monthly Income, Expenses, and Savings series sorted chronologically.
 */
export function calculateMonthlySeries(transactions) {
  const buckets = {};

  for (const tx of transactions) {
    const monthKey = getMonthKey(tx.date);
    const amount = roundMoney(tx.amount);
    if (!monthKey || amount <= 0) continue;

    if (!buckets[monthKey]) {
      buckets[monthKey] = {
        monthKey,
        label: formatShortMonth(monthKey),
        income: 0,
        expenses: 0,
        savings: 0,
      };
    }

    if (tx.type === "income") {
      buckets[monthKey].income = roundMoney(buckets[monthKey].income + amount);
    } else {
      buckets[monthKey].expenses = roundMoney(
        buckets[monthKey].expenses + amount
      );
    }
  }

  return Object.values(buckets)
    .map((entry) => ({
      ...entry,
      savings: roundMoney(entry.income - entry.expenses),
    }))
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

/**
 * Builds weekly expense trend for a single month, or monthly trend for "ALL".
 */
export function calculateWeeklyTrend(transactions, selectedMonth) {
  const expenses = transactions.filter(
    (tx) => tx.type === "expense" && roundMoney(tx.amount) > 0
  );

  if (selectedMonth === "ALL") {
    return calculateMonthlySeries(expenses).map((m) => ({
      label: m.label,
      amount: m.expenses,
    }));
  }

  const weeks = [
    { label: "Week 1 (1–7)", amount: 0 },
    { label: "Week 2 (8–14)", amount: 0 },
    { label: "Week 3 (15–21)", amount: 0 },
    { label: "Week 4 (22–end)", amount: 0 },
  ];

  for (const tx of expenses) {
    const day = Number(tx.date?.split("-")[2]);
    if (!Number.isFinite(day)) continue;
    const index = day <= 7 ? 0 : day <= 14 ? 1 : day <= 21 ? 2 : 3;
    weeks[index].amount = roundMoney(weeks[index].amount + roundMoney(tx.amount));
  }

  return weeks;
}

/**
 * Computes expense breakdown by payment method (UPI, Debit Card, Cash, etc.).
 */
export function calculatePaymentMethodBreakdown(transactions) {
  const totals = {};
  let totalExpenses = 0;

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    const amount = roundMoney(tx.amount);
    if (amount <= 0) continue;
    const method = tx.paymentMethod || "Other";
    totals[method] = roundMoney((totals[method] || 0) + amount);
    totalExpenses = roundMoney(totalExpenses + amount);
  }

  if (totalExpenses === 0) return [];

  return Object.entries(totals)
    .map(([name, amount]) => ({
      name,
      amount,
      percent: Math.round((amount / totalExpenses) * 100),
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Computes real-time summary highlights for the Analytics page.
 */
export function calculateAnalyticsHighlights(transactions) {
  const expenses = transactions.filter(
    (tx) => tx.type === "expense" && roundMoney(tx.amount) > 0
  );

  const totalExpenses = expenses.reduce(
    (sum, tx) => roundMoney(sum + roundMoney(tx.amount)),
    0
  );
  const averageExpense =
    expenses.length > 0 ? roundMoney(totalExpenses / expenses.length) : 0;

  const largestExpense = expenses.reduce((best, tx) => {
    if (!best || roundMoney(tx.amount) > roundMoney(best.amount)) return tx;
    return best;
  }, null);

  const topCategory = calculateCategoryBreakdown(transactions)[0] || null;
  const topPaymentMethod =
    calculatePaymentMethodBreakdown(transactions)[0] || null;

  return {
    expenseCount: expenses.length,
    averageExpense,
    largestExpense,
    topCategory,
    topPaymentMethod,
  };
}


/**
 * Computes real-time budget usage, remaining amount, percentage, and warning status
 * for a given "YYYY-MM" month key.
 */
export function calculateBudgetProgress(budgets, transactions, monthKey) {
  const effectiveMonth =
    monthKey && monthKey !== "ALL" ? monthKey : getMonthKey(getTodayISO());
  const [yearStr, monthStr] = effectiveMonth.split("-");
  const targetYear = Number(yearStr);
  const targetMonth = Number(monthStr);

  const monthExpenses = transactions.filter(
    (tx) =>
      tx.type === "expense" &&
      getMonthKey(tx.date) === effectiveMonth &&
      roundMoney(tx.amount) > 0
  );

  const spentByCategory = {};
  let totalMonthExpense = 0;

  for (const tx of monthExpenses) {
    const amt = roundMoney(tx.amount);
    const cat = tx.category || "Other";
    spentByCategory[cat] = roundMoney((spentByCategory[cat] || 0) + amt);
    totalMonthExpense = roundMoney(totalMonthExpense + amt);
  }

  return budgets
    .filter((b) => b.month === targetMonth && b.year === targetYear)
    .map((b) => {
      const budgetAmount = roundMoney(b.budgetAmount);
      const spent =
        b.category === "Overall Monthly"
          ? totalMonthExpense
          : spentByCategory[b.category] || 0;
      const remaining = roundMoney(budgetAmount - spent);
      const percent =
        budgetAmount > 0 ? Math.round((spent / budgetAmount) * 100) : 0;
      const barPercent = Math.min(100, Math.max(0, percent));

      let status = "healthy";
      if (spent > budgetAmount) {
        status = "exceeded";
      } else if (percent >= 80) {
        status = "warning";
      }

      return {
        ...b,
        budgetAmount,
        spent,
        remaining,
        percent,
        barPercent,
        status,
      };
    })
    .sort((a, b) => {
      if (a.category === "Overall Monthly") return -1;
      if (b.category === "Overall Monthly") return 1;
      return b.percent - a.percent;
    });
}

export function getMonthlyEquivalent(amount, billingCycle) {
  const val = roundMoney(amount);
  switch (billingCycle) {
    case "Yearly":
      return roundMoney(val / 12);
    case "Quarterly":
      return roundMoney(val / 3);
    case "Weekly":
      return roundMoney((val * 52) / 12);
    case "Monthly":
    default:
      return val;
  }
}

export function getDaysUntil(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function advanceBillingDate(isoDate, billingCycle) {
  const [y, m, d] = (isoDate || getTodayISO()).split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);

  if (billingCycle === "Weekly") {
    dateObj.setDate(dateObj.getDate() + 7);
  } else if (billingCycle === "Quarterly") {
    const targetMonth = dateObj.getMonth() + 3;
    dateObj.setDate(1);
    dateObj.setMonth(targetMonth);
    const maxDay = new Date(
      dateObj.getFullYear(),
      dateObj.getMonth() + 1,
      0
    ).getDate();
    dateObj.setDate(Math.min(d, maxDay));
  } else if (billingCycle === "Yearly") {
    dateObj.setFullYear(dateObj.getFullYear() + 1);
  } else {
    const targetMonth = dateObj.getMonth() + 1;
    dateObj.setDate(1);
    dateObj.setMonth(targetMonth);
    const maxDay = new Date(
      dateObj.getFullYear(),
      dateObj.getMonth() + 1,
      0
    ).getDate();
    dateObj.setDate(Math.min(d, maxDay));
  }

  const nextY = dateObj.getFullYear();
  const nextM = String(dateObj.getMonth() + 1).padStart(2, "0");
  const nextD = String(dateObj.getDate()).padStart(2, "0");
  return `${nextY}-${nextM}-${nextD}`;
}


/**
 * Computes real-time progress, remaining amount, days left, and monthly pace
 * for a savings goal.
 */
export function calculateGoalMetrics(goal) {
  const targetAmount = roundMoney(goal?.targetAmount);
  const savedAmount = roundMoney(goal?.savedAmount);
  const remaining = roundMoney(Math.max(0, targetAmount - savedAmount));
  const percent =
    targetAmount > 0 ? Math.round((savedAmount / targetAmount) * 100) : 0;
  const barPercent = Math.min(100, Math.max(0, percent));
  const isCompleted = targetAmount > 0 && savedAmount >= targetAmount;
  const daysLeft = getDaysUntil(goal?.targetDate);

  let monthlyNeeded = 0;
  if (!isCompleted && remaining > 0) {
    const monthsLeft =
      daysLeft !== null && daysLeft > 0 ? Math.max(1, daysLeft / 30) : 1;
    monthlyNeeded = roundMoney(remaining / monthsLeft);
  }

  return {
    targetAmount,
    savedAmount,
    remaining,
    percent,
    barPercent,
    isCompleted,
    daysLeft,
    monthlyNeeded,
  };
}
