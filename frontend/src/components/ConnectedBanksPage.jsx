import { useEffect, useState } from "react";
import {
  Landmark,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Trash2,
  Plus,
  Lock,
  X,
} from "lucide-react";
import {
  approveBankConsentApi,
  createBankConsentApi,
  fetchBankConnectionsApi,
  fetchSupportedBanksApi,
  revokeBankConnectionApi,
  syncBankConnectionApi,
  toggleBankConnectionApi,
} from "../utils/api";

const FALLBACK_BANKS = [
  { fipId: "HDFC-FIP", bankName: "HDFC Bank", aaSupport: "Finvu / OneMoney / CAMS" },
  { fipId: "ICICI-FIP", bankName: "ICICI Bank", aaSupport: "Finvu / OneMoney / CAMS" },
  { fipId: "AXIS-FIP", bankName: "Axis Bank", aaSupport: "Finvu / OneMoney / CAMS" },
  { fipId: "AUSFB-FIP", bankName: "AU Small Finance Bank", aaSupport: "Finvu / OneMoney" },
  { fipId: "SBI-FIP", bankName: "State Bank of India (SBI)", aaSupport: "Finvu / OneMoney / CAMS" },
  { fipId: "KOTAK-FIP", bankName: "Kotak Mahindra Bank", aaSupport: "Finvu / OneMoney / CAMS" },
];

export default function ConnectedBanksPage({
  backendConnected,
  onSyncedTransactions,
}) {
  const [banks, setBanks] = useState(FALLBACK_BANKS);
  const [connections, setConnections] = useState([]);
  const [hasFetched, setHasFetched] = useState(false);
  const [syncingId, setSyncingId] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [isConnectOpen, setIsConnectOpen] = useState(false);
  const [selectedFipId, setSelectedFipId] = useState("HDFC-FIP");
  const [aaHandle, setAaHandle] = useState("");
  const [durationMonths, setDurationMonths] = useState(6);
  const [formError, setFormError] = useState("");

  const [pendingConsent, setPendingConsent] = useState(null);

  useEffect(() => {
    if (!backendConnected) return undefined;
    let active = true;

    Promise.all([fetchSupportedBanksApi(), fetchBankConnectionsApi()])
      .then(([bankInfo, connList]) => {
        if (!active) return;
        if (Array.isArray(bankInfo?.banks)) {
          setBanks(bankInfo.banks);
        }
        if (Array.isArray(connList)) {
          setConnections(connList);
        }
      })
      .catch(() => {
        // Keep fallback info cleanly
      })
      .finally(() => {
        if (active) setHasFetched(true);
      });

    return () => {
      active = false;
    };
  }, [backendConnected]);

  const isLoading = backendConnected && !hasFetched;

  const handleRequestConsent = async (e) => {
    e.preventDefault();
    setFormError("");
    setErrorMsg("");

    const bankObj = banks.find((b) => b.fipId === selectedFipId) || banks[0];
    const cleanHandle = aaHandle.trim().toLowerCase();
    if (!cleanHandle.includes("@") || cleanHandle.split("@")[0].length < 3) {
      setFormError(
        "Enter your AA handle (e.g., 9876543210@finvu or name@onemoney)."
      );
      return;
    }

    try {
      const created = await createBankConsentApi({
        bankName: bankObj.bankName,
        fipId: bankObj.fipId,
        aaHandle: cleanHandle,
        durationMonths: Number(durationMonths),
      });
      setConnections((prev) => [created, ...prev]);
      setIsConnectOpen(false);
      setAaHandle("");
      setPendingConsent(created);
    } catch (err) {
      setFormError(err.message || "Could not create AA consent request.");
    }
  };

  const handleApproveConsent = async (conn) => {
    setErrorMsg("");
    try {
      const approved = await approveBankConsentApi(conn.id);
      setConnections((prev) =>
        prev.map((c) => (c.id === conn.id ? approved : c))
      );
      setPendingConsent(null);
      setFeedback(
        `Read-only AA consent approved for ${approved.bankName} (${approved.accountMask}). Click Sync Now to import transactions.`
      );
    } catch (err) {
      setErrorMsg(err.message || "Failed to approve consent.");
    }
  };

  const handleSyncNow = async (conn) => {
    setSyncingId(conn.id);
    setErrorMsg("");
    setFeedback("");
    try {
      const res = await syncBankConnectionApi(conn.id);
      setConnections((prev) =>
        prev.map((c) => (c.id === conn.id ? res.connection : c))
      );
      if (Array.isArray(res.transactions) && res.transactions.length > 0) {
        onSyncedTransactions(res.transactions);
      }
      setFeedback(
        res.addedCount > 0
          ? `Synced ${res.addedCount} new transactions from ${conn.bankName} (${res.skippedDuplicates} duplicates skipped).`
          : `${conn.bankName} is already up to date (${res.skippedDuplicates} transactions verified, 0 new).`
      );
    } catch (err) {
      setErrorMsg(err.message || "Sync failed.");
    } finally {
      setSyncingId(null);
    }
  };

  const handleTogglePause = async (conn) => {
    setErrorMsg("");
    try {
      const updated = await toggleBankConnectionApi(conn.id);
      setConnections((prev) =>
        prev.map((c) => (c.id === conn.id ? updated : c))
      );
    } catch (err) {
      setErrorMsg(err.message || "Could not update consent status.");
    }
  };

  const handleRevoke = async (conn) => {
    setErrorMsg("");
    try {
      await revokeBankConnectionApi(conn.id);
      setConnections((prev) => prev.filter((c) => c.id !== conn.id));
      setFeedback(`Revoked AA consent for ${conn.bankName}.`);
    } catch (err) {
      setErrorMsg(err.message || "Could not revoke consent.");
    }
  };

  return (
    <div className="banks-page">
      <div className="panel page-toolbar">
        <div>
          <h3>Connected Banks (RBI Account Aggregator)</h3>
          <p className="muted">
            Official consent-based, read-only bank sync for ICICI, HDFC, Axis,
            AU Bank, SBI, Kotak, and more.
          </p>
        </div>

        <button
          type="button"
          className="primary-btn"
          disabled={!backendConnected}
          onClick={() => {
            setFormError("");
            setIsConnectOpen(true);
          }}
        >
          <Plus size={17} />
          <span>Connect Bank via AA</span>
        </button>
      </div>

      <div className="security-banner">
        <ShieldCheck size={18} />
        <span>
          Spendly uses <strong>read-only, time-bound consent</strong>. It never
          asks for net-banking passwords, UPI PINs, OTPs, or CVV numbers, and
          cannot move money.
        </span>
      </div>

      {!backendConnected && (
        <div className="form-error">
          FastAPI backend is offline. Start the backend server to create and
          sync Account Aggregator connections.
        </div>
      )}

      {errorMsg && <div className="form-error">{errorMsg}</div>}
      {feedback && <div className="form-success">{feedback}</div>}

      {isLoading ? (
        <section className="panel empty-state">
          <p className="muted">Loading connected banks...</p>
        </section>
      ) : connections.length === 0 ? (
        <section className="panel empty-state">
          <div className="dropzone-icon">
            <Landmark size={24} />
          </div>
          <h4>No banks connected yet</h4>
          <p className="muted">
            Connect HDFC, ICICI, Axis, AU Small Finance Bank, or SBI using your
            Account Aggregator handle (`yourmobile@finvu` or `@onemoney`) to
            sync statements automatically without manual CSV uploads.
          </p>
          <button
            type="button"
            className="primary-btn"
            disabled={!backendConnected}
            onClick={() => setIsConnectOpen(true)}
          >
            <Plus size={17} />
            <span>Connect First Bank</span>
          </button>
        </section>
      ) : (
        <div className="budgets-grid">
          {connections.map((conn) => (
            <section className="panel budget-card" key={conn.id}>
              <div className="budget-card-top">
                <div>
                  <div className="budget-title-row">
                    <h3>{conn.bankName}</h3>
                    <span
                      className={`budget-badge ${
                        conn.consentStatus === "ACTIVE"
                          ? "healthy"
                          : conn.consentStatus === "PENDING"
                          ? "warning"
                          : "exceeded"
                      }`}
                    >
                      {conn.consentStatus}
                    </span>
                  </div>
                  <p className="muted">
                    Account {conn.accountMask} • AA Handle: {conn.aaHandle}
                  </p>
                </div>

                <div className="row-actions">
                  {conn.consentStatus !== "PENDING" && (
                    <button
                      type="button"
                      className="icon-btn"
                      title={
                        conn.consentStatus === "ACTIVE"
                          ? "Pause consent"
                          : "Resume consent"
                      }
                      onClick={() => handleTogglePause(conn)}
                    >
                      {conn.consentStatus === "ACTIVE" ? (
                        <PauseCircle size={16} />
                      ) : (
                        <PlayCircle size={16} />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Revoke consent"
                    onClick={() => handleRevoke(conn)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="bank-meta-row">
                <small className="muted">
                  Valid until: <strong>{conn.consentExpiry}</strong>
                </small>
                <small className="muted">
                  Last synced:{" "}
                  <strong>{conn.lastSyncedAt || "Not synced yet"}</strong>
                </small>
              </div>

              <div className="goal-footer">
                <small className="muted">Consent ID: {conn.consentId}</small>
                {conn.consentStatus === "PENDING" ? (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => setPendingConsent(conn)}
                  >
                    <CheckCircle2 size={15} />
                    <span>Approve Consent</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={
                      syncingId === conn.id || conn.consentStatus !== "ACTIVE"
                    }
                    onClick={() => handleSyncNow(conn)}
                  >
                    <RefreshCw size={15} />
                    <span>
                      {syncingId === conn.id ? "Syncing..." : "Sync Now"}
                    </span>
                  </button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {isConnectOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="aa-connect-title"
          onClick={() => setIsConnectOpen(false)}
        >
          <div
            className="modal-card modal-card-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="aa-connect-title">Connect Bank via AA</h2>
                <p className="muted">
                  Authorize read-only statement sync — no password or UPI PIN
                  required.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setIsConnectOpen(false)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRequestConsent} className="tx-form">
              {formError && <div className="form-error">{formError}</div>}

              <label className="form-field">
                <span>Select Bank</span>
                <select
                  value={selectedFipId}
                  onChange={(e) => setSelectedFipId(e.target.value)}
                >
                  {banks.map((b) => (
                    <option key={b.fipId} value={b.fipId}>
                      {b.bankName} ({b.aaSupport})
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span>Account Aggregator (AA) Handle *</span>
                <input
                  type="text"
                  placeholder="e.g., 9876543210@finvu or nishita@onemoney"
                  value={aaHandle}
                  onChange={(e) => {
                    setAaHandle(e.target.value);
                    if (formError) setFormError("");
                  }}
                  autoFocus
                />
              </label>

              <label className="form-field">
                <span>Consent Duration</span>
                <select
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(Number(e.target.value))}
                >
                  <option value={3}>3 Months</option>
                  <option value={6}>6 Months (Recommended)</option>
                  <option value={12}>12 Months</option>
                </select>
              </label>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setIsConnectOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-btn">
                  <Lock size={15} />
                  <span>Request Read-Only Consent</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingConsent && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="aa-approve-title"
          onClick={() => setPendingConsent(null)}
        >
          <div
            className="modal-card modal-card-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="aa-approve-title">Approve AA Consent</h2>
                <p className="muted">
                  RBI ReBIT Consent Review for{" "}
                  <strong>{pendingConsent.bankName}</strong>
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPendingConsent(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="detail-grid">
              <div className="detail-item">
                <span>AA Handle</span>
                <strong>{pendingConsent.aaHandle}</strong>
              </div>
              <div className="detail-item">
                <span>Account</span>
                <strong>{pendingConsent.accountMask}</strong>
              </div>
              <div className="detail-item detail-full">
                <span>Permissions Requested</span>
                <p>
                  Read-only Transaction History &amp; Account Summary until{" "}
                  <strong>{pendingConsent.consentExpiry}</strong>. Spendly{" "}
                  <strong>cannot</strong> debit or transfer funds.
                </p>
                {pendingConsent.redirectUrl && (
                  <a
                    href={pendingConsent.redirectUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="link-btn"
                  >
                    Open Setu AA Consent Approval Page ↗
                  </a>
                )}
              </div>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setPendingConsent(null)}
              >
                Later
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => handleApproveConsent(pendingConsent)}
              >
                <CheckCircle2 size={16} />
                <span>Approve Read-Only Consent</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
