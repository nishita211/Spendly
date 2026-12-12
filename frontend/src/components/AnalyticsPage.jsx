import { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Plus, Download, Printer } from "lucide-react";
import { downloadTransactionsCsv } from "../utils/csvParser";
import {
  calculateAnalyticsHighlights,
  calculateCategoryBreakdown,
  calculateMonthlySeries,
  calculatePaymentMethodBreakdown,
  calculateSummary,
  calculateWeeklyTrend,
  formatCurrency,
  formatDate,
  formatMonthLabel,
} from "../utils/finance";

const CHART_COLORS = [
  "#065f46",
  "#10b981",
  "#0ea5e9",
  "#f59e0b",
  "#6366f1",
  "#ec4899",
  "#14b8a6",
  "#64748b",
];

function formatAxisRupee(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "₹0";
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
  if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(1)}k`;
  return `₹${num}`;
}

export default function AnalyticsPage({
  allTransactions,
  activeTransactions,
  selectedMonth,
  onAddClick,
}) {
  const periodText = formatMonthLabel(selectedMonth);

  const summary = useMemo(
    () => calculateSummary(activeTransactions),
    [activeTransactions]
  );

  const highlights = useMemo(
    () => calculateAnalyticsHighlights(activeTransactions),
    [activeTransactions]
  );

  const monthlySeries = useMemo(
    () => calculateMonthlySeries(allTransactions),
    [allTransactions]
  );

  const categoryBreakdown = useMemo(
    () => calculateCategoryBreakdown(activeTransactions),
    [activeTransactions]
  );

  const weeklyTrend = useMemo(
    () => calculateWeeklyTrend(activeTransactions, selectedMonth),
    [activeTransactions, selectedMonth]
  );

  const paymentBreakdown = useMemo(
    () => calculatePaymentMethodBreakdown(activeTransactions),
    [activeTransactions]
  );

  if (allTransactions.length === 0) {
    return (
      <section className="panel empty-state">
        <h4>No analytics data yet</h4>
        <p className="muted">
          Add your real income and expenses to unlock interactive spending
          trends, category charts, and savings insights.
        </p>
        <button type="button" className="primary-btn" onClick={onAddClick}>
          <Plus size={17} />
          <span>Add First Transaction</span>
        </button>
      </section>
    );
  }

  return (
    <div className="analytics-page">
      <div className="panel page-toolbar no-print">
        <div>
          <h3>Financial Analytics &amp; Reports ({periodText})</h3>
          <p className="muted">
            Visual insights plus safe CSV &amp; printable PDF summary reports.
          </p>
        </div>
        <div className="toolbar-actions">
          <button
            type="button"
            className="secondary-btn"
            disabled={activeTransactions.length === 0}
            onClick={() =>
              downloadTransactionsCsv(
                activeTransactions,
                `spendly-report-${selectedMonth}.csv`
              )
            }
          >
            <Download size={16} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => window.print()}
          >
            <Printer size={16} />
            <span>Print / PDF Report</span>
          </button>
        </div>
      </div>

      <div className="tx-stats-strip">
        <div className="tx-stat">
          <span>Average Expense ({periodText})</span>
          <strong>{formatCurrency(highlights.averageExpense)}</strong>
        </div>

        <div className="tx-stat">
          <span>Top Category ({periodText})</span>
          <strong>
            {highlights.topCategory
              ? `${highlights.topCategory.name} (${highlights.topCategory.percent}%)`
              : "No expenses"}
          </strong>
        </div>

        <div className="tx-stat">
          <span>Largest Expense</span>
          <strong>
            {highlights.largestExpense
              ? `${highlights.largestExpense.title} (${formatCurrency(
                  highlights.largestExpense.amount
                )})`
              : "—"}
          </strong>
          {highlights.largestExpense && (
            <small className="muted">
              {formatDate(highlights.largestExpense.date)}
            </small>
          )}
        </div>

        <div className="tx-stat">
          <span>Savings Rate ({periodText})</span>
          <strong className={summary.savingsRate >= 0 ? "positive" : "negative"}>
            {summary.totalIncome > 0 ? `${summary.savingsRate}%` : "No income"}
          </strong>
        </div>
      </div>

      <section className="charts-grid">
        <div className="panel chart-panel">
          <div className="chart-header">
            <div>
              <h3>Monthly Income vs Expenses</h3>
              <p className="muted">Across all recorded months</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={270}>
              <BarChart
                data={monthlySeries}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#64748b", fontSize: 12 }}
                />
                <YAxis
                  tickFormatter={formatAxisRupee}
                  tick={{ fill: "#64748b", fontSize: 12 }}
                />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
                <Bar
                  dataKey="income"
                  name="Income"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
                <Bar
                  dataKey="expenses"
                  name="Expenses"
                  fill="#ef4444"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={44}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel chart-panel">
          <div className="chart-header">
            <div>
              <h3>
                {selectedMonth === "ALL"
                  ? "Monthly Spending Trend"
                  : `Weekly Spending Trend (${periodText})`}
              </h3>
              <p className="muted">Track how your spending paces over time</p>
            </div>
          </div>

          {weeklyTrend.every((item) => item.amount === 0) ? (
            <div className="chart-empty">
              <p className="muted">No expenses in {periodText} yet.</p>
            </div>
          ) : (
            <div className="chart-box">
              <ResponsiveContainer width="100%" height={270}>
                <AreaChart
                  data={weeklyTrend}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#065f46" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#065f46" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#64748b", fontSize: 12 }}
                  />
                  <YAxis
                    tickFormatter={formatAxisRupee}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                  />
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Spending"
                    stroke="#065f46"
                    strokeWidth={2.5}
                    fill="url(#spendFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="charts-grid">
        <div className="panel chart-panel">
          <div className="chart-header">
            <div>
              <h3>Savings Trend</h3>
              <p className="muted">Net monthly savings (Income − Expenses)</p>
            </div>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart
                data={monthlySeries}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#64748b", fontSize: 12 }}
                />
                <YAxis
                  tickFormatter={formatAxisRupee}
                  tick={{ fill: "#64748b", fontSize: 12 }}
                />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="savings"
                  name="Net Savings"
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={{ r: 5, fill: "#065f46" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel chart-panel">
          <div className="chart-header">
            <div>
              <h3>Category & Payment Breakdown</h3>
              <p className="muted">Spending mix for {periodText}</p>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="chart-empty">
              <p className="muted">No expenses in {periodText} yet.</p>
            </div>
          ) : (
            <div className="chart-box donut-layout">
              <div className="donut-canvas">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {categoryBreakdown.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="donut-legend">
                <p className="legend-subhead">By Payment Method</p>
                {paymentBreakdown.map((method) => (
                  <div className="legend-row" key={method.name}>
                    <span>{method.name}</span>
                    <strong>
                      {formatCurrency(method.amount)} ({method.percent}%)
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
