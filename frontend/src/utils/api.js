// Spendly REST API Client (uses same-origin /api proxy in dev, or VITE_API_URL in production)
const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

const TOKEN_KEY = "spendly_auth_token_v1";

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

async function requestJson(path, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const token = getAuthToken();

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      try {
        const body = await response.json();
        if (body?.detail) {
          detail =
            typeof body.detail === "string"
              ? body.detail
              : JSON.stringify(body.detail);
        }
      } catch {
        // Keep HTTP status fallback
      }
      const err = new Error(detail);
      err.status = response.status;
      throw err;
    }

    if (response.status === 204) return null;
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackendHealth(timeoutMs = 15000) {
  try {
    const data = await requestJson("/api/health", { method: "GET" }, timeoutMs);
    return data?.status === "ok";
  } catch {
    return false;
  }
}

export async function fetchTransactionsApi() {
  return requestJson("/api/transactions", { method: "GET" }, 10000);
}

export async function createTransactionApi(tx) {
  return requestJson("/api/transactions", {
    method: "POST",
    body: JSON.stringify(tx),
  });
}

export async function bulkImportTransactionsApi(transactions) {
  const CHUNK_SIZE = 2000;
  const savedAll = [];

  for (let i = 0; i < transactions.length; i += CHUNK_SIZE) {
    const chunk = transactions.slice(i, i + CHUNK_SIZE);
    const savedChunk = await requestJson(
      "/api/transactions/bulk",
      {
        method: "POST",
        body: JSON.stringify({ transactions: chunk }),
      },
      30000
    );
    if (Array.isArray(savedChunk)) {
      savedAll.push(...savedChunk);
    }
  }

  return savedAll;
}

export async function updateTransactionApi(tx) {
  return requestJson(`/api/transactions/${encodeURIComponent(tx.id)}`, {
    method: "PUT",
    body: JSON.stringify(tx),
  });
}

export async function deleteTransactionApi(id) {
  return requestJson(`/api/transactions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function clearAllTransactionsApi() {
  return requestJson("/api/transactions", {
    method: "DELETE",
  });
}


// ---------- Budgets API ----------

export async function fetchBudgetsApi() {
  return requestJson("/api/budgets", { method: "GET" });
}

export async function createBudgetApi(budget) {
  return requestJson("/api/budgets", {
    method: "POST",
    body: JSON.stringify(budget),
  });
}

export async function updateBudgetApi(budget) {
  return requestJson(`/api/budgets/${encodeURIComponent(budget.id)}`, {
    method: "PUT",
    body: JSON.stringify(budget),
  });
}

export async function deleteBudgetApi(id) {
  return requestJson(`/api/budgets/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------- Subscriptions API ----------

export async function fetchSubscriptionsApi() {
  return requestJson("/api/subscriptions", { method: "GET" });
}

export async function createSubscriptionApi(subscription) {
  return requestJson("/api/subscriptions", {
    method: "POST",
    body: JSON.stringify(subscription),
  });
}

export async function updateSubscriptionApi(subscription) {
  return requestJson(
    `/api/subscriptions/${encodeURIComponent(subscription.id)}`,
    {
      method: "PUT",
      body: JSON.stringify(subscription),
    }
  );
}

export async function deleteSubscriptionApi(id) {
  return requestJson(`/api/subscriptions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}


// ---------- Savings Goals API ----------

export async function fetchGoalsApi() {
  return requestJson("/api/goals", { method: "GET" });
}

export async function createGoalApi(goal) {
  return requestJson("/api/goals", {
    method: "POST",
    body: JSON.stringify(goal),
  });
}

export async function updateGoalApi(goal) {
  return requestJson(`/api/goals/${encodeURIComponent(goal.id)}`, {
    method: "PUT",
    body: JSON.stringify(goal),
  });
}

export async function deleteGoalApi(id) {
  return requestJson(`/api/goals/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

// ---------- AI Money Assistant API ----------

export async function chatWithAiApi({ message, month, history }) {
  return requestJson(
    "/api/ai/chat",
    {
      method: "POST",
      body: JSON.stringify({
        message,
        month,
        history,
      }),
    },
    15000
  );
}

// ---------- Auth & User Preferences API ----------

export async function signupApi({ name, email, password }) {
  return requestJson("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
}

export async function loginApi({ email, password }) {
  return requestJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function demoLoginApi() {
  return requestJson("/api/auth/demo", {
    method: "POST",
  });
}

export async function fetchMeApi() {
  return requestJson("/api/auth/me", {
    method: "GET",
  });
}

export async function updateProfileApi({ name, email }) {
  return requestJson("/api/auth/profile", {
    method: "PUT",
    body: JSON.stringify({ name, email }),
  });
}

export async function updatePreferencesApi(prefs) {
  return requestJson("/api/auth/preferences", {
    method: "PUT",
    body: JSON.stringify(prefs),
  });
}

// ---------- RBI Account Aggregator Bank Sync API ----------

export async function fetchSupportedBanksApi() {
  return requestJson("/api/bank-sync/banks", { method: "GET" });
}

export async function fetchBankConnectionsApi() {
  return requestJson("/api/bank-sync/connections", { method: "GET" });
}

export async function createBankConsentApi(payload) {
  return requestJson("/api/bank-sync/consents", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function approveBankConsentApi(connId) {
  return requestJson(
    `/api/bank-sync/consents/${encodeURIComponent(connId)}/approve`,
    { method: "POST" }
  );
}

export async function toggleBankConnectionApi(connId) {
  return requestJson(
    `/api/bank-sync/connections/${encodeURIComponent(connId)}/toggle`,
    { method: "POST" }
  );
}

export async function syncBankConnectionApi(connId) {
  return requestJson(
    `/api/bank-sync/connections/${encodeURIComponent(connId)}/sync`,
    { method: "POST" },
    20000
  );
}

export async function revokeBankConnectionApi(connId) {
  return requestJson(
    `/api/bank-sync/connections/${encodeURIComponent(connId)}`,
    { method: "DELETE" }
  );
}
