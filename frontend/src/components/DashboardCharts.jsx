import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { formatCurrency } from "../utils/finance";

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

export default function DashboardCharts({
  monthlySeries,
  categoryBreakdown,
  periodText,
}) {
  return (
    <section className="charts-grid">
      <div className="panel chart-panel">
        <div className="chart-header">
          <div>
            <h3>Income vs Expenses</h3>
            <p className="muted">Monthly cash flow comparison</p>
          </div>
        </div>

        {monthlySeries.length === 0 ? (
          <div className="chart-empty">
            <p className="muted">
              Add income or expense transactions to compare monthly cash flow.
            </p>
          </div>
        ) : (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart
                data={monthlySeries}
                margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#64748b", fontSize: 12 }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <YAxis
                  tickFormatter={formatAxisRupee}
                  tick={{ fill: "#64748b", fontSize: 12 }}
                  axisLine={{ stroke: "#cbd5e1" }}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(value)}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
                  }}
                />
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
        )}
      </div>

      <div className="panel chart-panel">
        <div className="chart-header">
          <div>
            <h3>Expense Distribution</h3>
            <p className="muted">Category share ({periodText})</p>
          </div>
        </div>

        {categoryBreakdown.length === 0 ? (
          <div className="chart-empty">
            <p className="muted">
              No expense data in {periodText} to chart yet.
            </p>
          </div>
        ) : (
          <div className="chart-box donut-layout">
            <div className="donut-canvas">
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={3}
                  >
                    {categoryBreakdown.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => formatCurrency(value)}
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid #e2e8f0",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="donut-legend">
              {categoryBreakdown.map((item, index) => (
                <div className="legend-row" key={item.name}>
                  <div className="legend-left">
                    <span
                      className="legend-swatch"
                      style={{
                        backgroundColor:
                          CHART_COLORS[index % CHART_COLORS.length],
                      }}
                    />
                    <span>{item.name}</span>
                  </div>
                  <strong>
                    {formatCurrency(item.amount)} ({item.percent}%)
                  </strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
