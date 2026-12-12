import { useState } from "react";
import { ShieldCheck, Lock, Sparkles } from "lucide-react";
import SpendlyLogo from "./SpendlyLogo";

export default function AuthScreen({
  onLogin,
  onSignup,
  onDemoLogin,
  backendConnected,
}) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "signup" && !name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < (mode === "signup" ? 6 : 1)) {
      setError(
        mode === "signup"
          ? "Password must be at least 6 characters."
          : "Please enter your password."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signup") {
        await onSignup({
          name: name.trim(),
          email: email.trim(),
          password,
        });
      } else {
        await onLogin({
          email: email.trim(),
          password,
        });
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemo = async () => {
    setError("");
    setIsSubmitting(true);
    try {
      await onDemoLogin();
    } catch (err) {
      setError(err.message || "Could not sign into demo account.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo-row">
            <SpendlyLogo size={42} />
            <h1 className="logo">
              Spendly<span>.</span>
            </h1>
          </div>
          <p className="tagline">Track smarter. Spend better. Save more.</p>
        </div>

        <div className="type-toggle" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            className={`type-btn ${mode === "login" ? "active-income" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`type-btn ${mode === "signup" ? "active-income" : ""}`}
            onClick={() => {
              setMode("signup");
              setError("");
            }}
          >
            Create Account
          </button>
        </div>

        {error && <div className="form-error">{error}</div>}

        <form onSubmit={handleSubmit} className="tx-form">
          {mode === "signup" && (
            <label className="form-field">
              <span>Full Name</span>
              <input
                type="text"
                placeholder="e.g., Nishita"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </label>
          )}

          <label className="form-field">
            <span>Email Address</span>
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="form-field">
            <span>Password</span>
            <input
              type="password"
              placeholder={
                mode === "signup" ? "At least 6 characters" : "Enter your password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <button
            type="submit"
            className="primary-btn"
            disabled={isSubmitting}
          >
            <Lock size={16} />
            <span>
              {isSubmitting
                ? "Please wait..."
                : mode === "signup"
                ? "Create Secure Account"
                : "Sign In to Spendly"}
            </span>
          </button>
        </form>

        {!backendConnected && (
          <p className="muted auth-offline-hint">
            Backend API is offline right now — use the portfolio account below
            for Local Browser Mode, or start the FastAPI server.
          </p>
        )}

        <div className="auth-divider">
          <span>or</span>
        </div>

        <button
          type="button"
          className="secondary-btn auth-demo-btn"
          disabled={isSubmitting}
          onClick={handleDemo}
        >
          <Sparkles size={16} />
          <span>Continue with Nishita&apos;s Portfolio Account</span>
        </button>

        <div className="security-banner auth-sec-note">
          <ShieldCheck size={16} />
          <span>
            Protected with PBKDF2 password hashing &amp; signed tokens. Spendly
            never asks for UPI PINs, banking passwords, or OTPs.
          </span>
        </div>
      </div>
    </div>
  );
}
