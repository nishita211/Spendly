import { useState } from "react";
import {
  User,
  Globe,
  Bell,
  Palette,
  ShieldCheck,
  LogOut,
  Save,
} from "lucide-react";

const CURRENCY_OPTIONS = [
  { code: "INR", symbol: "₹", label: "Indian Rupee (INR ₹)" },
  { code: "USD", symbol: "$", label: "US Dollar (USD $)" },
  { code: "EUR", symbol: "€", label: "Euro (EUR €)" },
  { code: "GBP", symbol: "£", label: "British Pound (GBP £)" },
];

export default function SettingsPage({
  user,
  preferences,
  onUpdateProfile,
  onUpdatePreferences,
  onLogout,
}) {
  const [name, setName] = useState(user?.name || "Nishita");
  const [email, setEmail] = useState(user?.email || "nishita@spendly.local");
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");

  const [currencyCode, setCurrencyCode] = useState(
    preferences?.currencyCode || "INR"
  );
  const [monthlyBudgetTarget, setMonthlyBudgetTarget] = useState(
    preferences?.monthlyBudgetTarget
      ? String(preferences.monthlyBudgetTarget)
      : ""
  );
  const [budgetAlertsEnabled, setBudgetAlertsEnabled] = useState(
    preferences?.budgetAlertsEnabled ?? true
  );
  const [subRemindersEnabled, setSubRemindersEnabled] = useState(
    preferences?.subRemindersEnabled ?? true
  );
  const [prefMsg, setPrefMsg] = useState("");
  const [prefErr, setPrefErr] = useState("");

  const currentTheme = preferences?.theme || "light";

  const handleThemeChange = async (nextTheme) => {
    setPrefErr("");
    try {
      await onUpdatePreferences({
        ...preferences,
        theme: nextTheme,
      });
      setPrefMsg(
        nextTheme === "dark"
          ? "Emerald Dark Mode enabled."
          : "Soft Light Mode enabled."
      );
    } catch (err) {
      setPrefErr(err.message || "Could not save theme.");
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg("");
    setProfileErr("");
    if (!name.trim()) {
      setProfileErr("Name cannot be empty.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setProfileErr("Please enter a valid email address.");
      return;
    }

    try {
      await onUpdateProfile({ name: name.trim(), email: email.trim() });
      setProfileMsg("Profile updated successfully.");
    } catch (err) {
      setProfileErr(err.message || "Failed to update profile.");
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setPrefMsg("");
    setPrefErr("");

    const selected =
      CURRENCY_OPTIONS.find((c) => c.code === currencyCode) ||
      CURRENCY_OPTIONS[0];
    const parsedTarget = Number(monthlyBudgetTarget || 0);
    if (!Number.isFinite(parsedTarget) || parsedTarget < 0) {
      setPrefErr("Monthly budget target cannot be negative.");
      return;
    }

    try {
      await onUpdatePreferences({
        currencyCode: selected.code,
        currencySymbol: selected.symbol,
        monthlyBudgetTarget: parsedTarget,
        budgetAlertsEnabled,
        subRemindersEnabled,
        theme: currentTheme,
      });
      setPrefMsg("Preferences saved and applied.");
    } catch (err) {
      setPrefErr(err.message || "Failed to save preferences.");
    }
  };

  return (
    <div className="settings-page">
      <div className="settings-grid">
        <section className="panel">
          <div className="settings-head">
            <div className="card-icon">
              <User size={18} />
            </div>
            <div>
              <h3>User Profile</h3>
              <p className="muted">Manage your Spendly account details</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="tx-form">
            {profileErr && <div className="form-error">{profileErr}</div>}
            {profileMsg && <div className="form-success">{profileMsg}</div>}

            <label className="form-field">
              <span>Full Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <label className="form-field">
              <span>Email Address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <div className="settings-actions">
              <button type="submit" className="primary-btn">
                <Save size={16} />
                <span>Save Profile</span>
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="settings-head">
            <div className="card-icon">
              <Globe size={18} />
            </div>
            <div>
              <h3>Currency, Theme &amp; Alerts</h3>
              <p className="muted">Personalize your FinTech workspace</p>
            </div>
          </div>

          <form onSubmit={handleSavePreferences} className="tx-form">
            {prefErr && <div className="form-error">{prefErr}</div>}
            {prefMsg && <div className="form-success">{prefMsg}</div>}

            <div className="form-grid">
              <label className="form-field">
                <span>Preferred Currency</span>
                <select
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                >
                  {CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span>Monthly Budget Goal ({CURRENCY_OPTIONS.find((c) => c.code === currencyCode)?.symbol || "₹"})</span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  placeholder="0"
                  value={monthlyBudgetTarget}
                  onChange={(e) => setMonthlyBudgetTarget(e.target.value)}
                />
              </label>

              <label className="form-field form-field-full">
                <span className="inline-label">
                  <Palette size={14} /> Theme Mode
                </span>
                <select
                  value={currentTheme}
                  onChange={(e) => handleThemeChange(e.target.value)}
                >
                  <option value="light">Soft Light (Default)</option>
                  <option value="dark">Emerald Dark Mode</option>
                </select>
              </label>
            </div>

            <div className="toggle-list">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={budgetAlertsEnabled}
                  onChange={(e) => setBudgetAlertsEnabled(e.target.checked)}
                />
                <span>
                  <Bell size={14} /> Show budget limit warnings (80%+)
                </span>
              </label>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={subRemindersEnabled}
                  onChange={(e) => setSubRemindersEnabled(e.target.checked)}
                />
                <span>
                  <Bell size={14} /> Show upcoming subscription reminders
                </span>
              </label>
            </div>

            <div className="settings-actions">
              <button type="submit" className="primary-btn">
                <Save size={16} />
                <span>Save Preferences</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      <section className="panel security-card">
        <div className="security-card-row">
          <div className="settings-head">
            <div className="card-icon">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3>Security, Privacy &amp; Session</h3>
              <p className="muted">
                Your data is isolated to your account (`{user?.email}`) with
                signed Bearer tokens and parameterized SQL queries. Spendly
                never requests or stores UPI PINs, banking passwords, OTPs, or
                CVV numbers.
              </p>
            </div>
          </div>

          <button type="button" className="danger-btn" onClick={onLogout}>
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </section>
    </div>
  );
}
