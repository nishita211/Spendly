import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  Receipt,
  Wallet,
  ChartNoAxesCombined,
  Repeat,
  Target,
  Bot,
  Settings,
  Bell,
  Calendar,
  Menu,
  X,
  Plus,
  Upload,
  Sun,
  Moon,
  ArrowUpRight,
  ArrowDownRight,
  PiggyBank,
  Sparkles,
  Landmark,
} from "lucide-react";

import "./App.css";
import {
  getCategoryIcon,
  getStarterTransactions,
  getTodayISO,
} from "./data/constants";
import {
  loadStoredCollection,
  loadStoredTransactions,
  saveStoredCollection,
  saveStoredTransactions,
} from "./utils/storage";
import {
  bulkImportTransactionsApi,
  checkBackendHealth,
  clearAllTransactionsApi,
  createBudgetApi,
  createGoalApi,
  createSubscriptionApi,
  createTransactionApi,
  deleteBudgetApi,
  deleteGoalApi,
  deleteSubscriptionApi,
  deleteTransactionApi,
  demoLoginApi,
  fetchBudgetsApi,
  fetchGoalsApi,
  fetchMeApi,
  fetchSubscriptionsApi,
  fetchTransactionsApi,
  getAuthToken,
  loginApi,
  setAuthToken,
  signupApi,
  updateBudgetApi,
  updateGoalApi,
  updatePreferencesApi,
  updateProfileApi,
  updateSubscriptionApi,
  updateTransactionApi,
} from "./utils/api";
import {
  calculateBudgetProgress,
  calculateCategoryBreakdown,
  calculateMonthlySeries,
  calculateSummary,
  filterAndSortTransactions,
  formatCurrency,
  formatDate,
  formatMonthLabel,
  generateAiInsight,
  getAvailableMonths,
  getDaysUntil,
  getMonthKey,
  getTransactionsForMonth,
  setActiveCurrencySymbol,
} from "./utils/finance";
import TransactionModal from "./components/TransactionModal";
import TransactionsPage from "./components/TransactionsPage";
import DashboardCharts from "./components/DashboardCharts";
import AnalyticsPage from "./components/AnalyticsPage";
import CsvImportModal from "./components/CsvImportModal";
import BudgetsPage from "./components/BudgetsPage";
import SubscriptionsPage from "./components/SubscriptionsPage";
import SavingsGoalsPage from "./components/SavingsGoalsPage";
import AiAssistantPage from "./components/AiAssistantPage";
import AuthScreen from "./components/AuthScreen";
import SettingsPage from "./components/SettingsPage";
import ConnectedBanksPage from "./components/ConnectedBanksPage";
import SpendlyLogo from "./components/SpendlyLogo";

const SQLITE_MIGRATED_KEY = "spendly_sqlite_migrated_v1";
const DEFAULT_PREFERENCES = {
  currencyCode: "INR",
  currencySymbol: "₹",
  monthlyBudgetTarget: 0,
  budgetAlertsEnabled: true,
  subRemindersEnabled: true,
  theme: "light",
};

function App() {
  const [authUser, setAuthUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
  const [activePage, setActivePage] = useState("Dashboard");
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [goals, setGoals] = useState([]);
  const hasLoadedStorage = useRef(false);
  const [backendConnected, setBackendConnected] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    getMonthKey(getTodayISO())
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    setActiveCurrencySymbol(preferences.currencySymbol || "₹");
    document.documentElement.setAttribute(
      "data-theme",
      preferences.theme === "dark" ? "dark" : "light"
    );
  }, [preferences]);

  const syncWithBackend = useCallback(
    async (
      localTx = [],
      localBudgets = [],
      localSubs = [],
      localGoals = [],
      isManualRetry = false,
      allowMigrateLocal = true
    ) => {
      const isOnline = await checkBackendHealth();
      setBackendConnected(isOnline);
      if (!isOnline) {
        if (isManualRetry) {
          setStatusMessage(
            "Backend server is not reachable on http://127.0.0.1:8000. Start uvicorn in your backend terminal and click Retry."
          );
        }
        return;
      }

      if (!getAuthToken()) return;

      try {
        const [txRes, budgetRes, subRes, goalRes] = await Promise.allSettled([
          fetchTransactionsApi(),
          fetchBudgetsApi(),
          fetchSubscriptionsApi(),
          fetchGoalsApi(),
        ]);

        if (txRes.status !== "fulfilled") {
          if (txRes.reason?.status === 401) {
            setAuthToken("");
            setAuthUser(null);
            return;
          }
          setBackendConnected(false);
          return;
        }

        const serverRows = txRes.value;
        const serverBudgets =
          budgetRes.status === "fulfilled" ? budgetRes.value : null;
        const serverSubs =
          subRes.status === "fulfilled" ? subRes.value : null;
        const serverGoals =
          goalRes.status === "fulfilled" ? goalRes.value : null;

        if (Array.isArray(serverBudgets)) {
          if (serverBudgets.length > 0) {
            setBudgets(serverBudgets);
          } else if (allowMigrateLocal && localBudgets.length > 0) {
            const uploadedBudgets = [];
            for (const b of localBudgets) {
              try {
                uploadedBudgets.push(await createBudgetApi(b));
              } catch {
                uploadedBudgets.push(b);
              }
            }
            setBudgets(uploadedBudgets);
          } else {
            setBudgets([]);
          }
        }

        if (Array.isArray(serverSubs)) {
          if (serverSubs.length > 0) {
            setSubscriptions(serverSubs);
          } else if (allowMigrateLocal && localSubs.length > 0) {
            const uploadedSubs = [];
            for (const s of localSubs) {
              try {
                uploadedSubs.push(await createSubscriptionApi(s));
              } catch {
                uploadedSubs.push(s);
              }
            }
            setSubscriptions(uploadedSubs);
          } else {
            setSubscriptions([]);
          }
        }

        if (Array.isArray(serverGoals)) {
          if (serverGoals.length > 0) {
            setGoals(serverGoals);
          } else if (allowMigrateLocal && localGoals.length > 0) {
            const uploadedGoals = [];
            for (const g of localGoals) {
              try {
                uploadedGoals.push(await createGoalApi(g));
              } catch {
                uploadedGoals.push(g);
              }
            }
            setGoals(uploadedGoals);
          } else {
            setGoals([]);
          }
        }

        if (Array.isArray(serverRows) && serverRows.length > 0) {
          localStorage.setItem(SQLITE_MIGRATED_KEY, "1");
          setTransactions(serverRows);
          return;
        }

        const alreadyMigrated =
          localStorage.getItem(SQLITE_MIGRATED_KEY) === "1";
        if (
          allowMigrateLocal &&
          (!alreadyMigrated || isManualRetry) &&
          localTx.length > 0
        ) {
          const uploaded = await bulkImportTransactionsApi(localTx);
          localStorage.setItem(SQLITE_MIGRATED_KEY, "1");
          setTransactions(uploaded);
          setStatusMessage(
            `Synced ${uploaded.length.toLocaleString("en-IN")} transactions into SQLite database.`
          );
        } else {
          localStorage.setItem(SQLITE_MIGRATED_KEY, "1");
          setTransactions([]);
        }
      } catch {
        setBackendConnected(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    async function bootstrapSession() {
      const [
        loadedTx,
        loadedBudgets,
        loadedSubs,
        loadedGoals,
        loadedPrefs,
        isOnline,
      ] = await Promise.all([
        loadStoredTransactions(),
        loadStoredCollection("budgets", []),
        loadStoredCollection("subscriptions", []),
        loadStoredCollection("goals", []),
        loadStoredCollection("preferences", null),
        checkBackendHealth(),
      ]);

      if (!active) return;
      hasLoadedStorage.current = true;
      setBackendConnected(isOnline);

      if (loadedPrefs && typeof loadedPrefs === "object" && !Array.isArray(loadedPrefs)) {
        setPreferences({ ...DEFAULT_PREFERENCES, ...loadedPrefs });
      }

      const token = getAuthToken();
      if (isOnline && token) {
        try {
          const me = await fetchMeApi();
          if (!active) return;
          setAuthUser(me.user);
          if (me.preferences) {
            setPreferences({ ...DEFAULT_PREFERENCES, ...me.preferences });
          }
          setTransactions(loadedTx);
          setBudgets(loadedBudgets);
          setSubscriptions(loadedSubs);
          setGoals(loadedGoals);
          setAuthReady(true);
          syncWithBackend(
            loadedTx,
            loadedBudgets,
            loadedSubs,
            loadedGoals,
            false,
            me.user.id === "local-user"
          );
          return;
        } catch {
          setAuthToken("");
        }
      }

      if (!isOnline && token === "offline-demo-session") {
        setAuthUser({
          id: "local-user",
          name: "Nishita",
          email: "nishita@spendly.local",
        });
        setTransactions(loadedTx);
        setBudgets(loadedBudgets);
        setSubscriptions(loadedSubs);
        setGoals(loadedGoals);
      }

      setAuthReady(true);
    }

    bootstrapSession();
    return () => {
      active = false;
    };
  }, [syncWithBackend]);

  useEffect(() => {
    if (!hasLoadedStorage.current || !authUser) return;
    saveStoredTransactions(transactions);
  }, [transactions, authUser]);

  useEffect(() => {
    if (!hasLoadedStorage.current || !authUser) return;
    saveStoredCollection("budgets", budgets);
  }, [budgets, authUser]);

  useEffect(() => {
    if (!hasLoadedStorage.current || !authUser) return;
    saveStoredCollection("subscriptions", subscriptions);
  }, [subscriptions, authUser]);

  useEffect(() => {
    if (!hasLoadedStorage.current || !authUser) return;
    saveStoredCollection("goals", goals);
  }, [goals, authUser]);

  // Automatically detect backend coming online (both on Auth screen & inside app)
  useEffect(() => {
    if (backendConnected || !authReady) return undefined;
    const timer = setInterval(async () => {
      if (authUser) {
        syncWithBackend(
          transactions,
          budgets,
          subscriptions,
          goals,
          false,
          authUser.id === "local-user"
        );
      } else {
        const online = await checkBackendHealth();
        if (online) setBackendConnected(true);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [
    backendConnected,
    authReady,
    authUser,
    transactions,
    budgets,
    subscriptions,
    goals,
    syncWithBackend,
  ]);

  const availableMonths = useMemo(
    () => getAvailableMonths(transactions),
    [transactions]
  );

  const activeMonth =
    selectedMonth === "ALL" || availableMonths.includes(selectedMonth)
      ? selectedMonth
      : availableMonths[0];

  const monthTransactions = useMemo(
    () => getTransactionsForMonth(transactions, activeMonth),
    [transactions, activeMonth]
  );

  const summary = useMemo(
    () => calculateSummary(monthTransactions),
    [monthTransactions]
  );

  const categories = useMemo(
    () => calculateCategoryBreakdown(monthTransactions),
    [monthTransactions]
  );

  const monthlySeries = useMemo(
    () => calculateMonthlySeries(transactions),
    [transactions]
  );

  const recentTransactions = useMemo(
    () =>
      filterAndSortTransactions(monthTransactions, { sortBy: "date-desc" }).slice(
        0,
        5
      ),
    [monthTransactions]
  );

  const aiInsight = useMemo(
    () => generateAiInsight(transactions, monthTransactions, activeMonth),
    [transactions, monthTransactions, activeMonth]
  );

  const budgetAlerts = useMemo(
    () =>
      calculateBudgetProgress(budgets, transactions, activeMonth).filter(
        (b) => b.status !== "healthy"
      ),
    [budgets, transactions, activeMonth]
  );

  const upcomingSubAlerts = useMemo(
    () =>
      subscriptions.filter((s) => {
        if (s.status !== "active") return false;
        const days = getDaysUntil(s.nextPaymentDate);
        return days !== null && days <= 7;
      }),
    [subscriptions]
  );

  const menuItems = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Transactions", icon: Receipt },
    { name: "Budgets", icon: Wallet },
    { name: "Analytics", icon: ChartNoAxesCombined },
    { name: "Subscriptions", icon: Repeat },
    { name: "Savings Goals", icon: Target },
    { name: "Connected Banks", icon: Landmark },
    { name: "AI Assistant", icon: Bot },
    { name: "Settings", icon: Settings },
  ];

  const handleSelectPage = (pageName) => {
    setActivePage(pageName);
    setIsSidebarOpen(false);
  };

  const openAddModal = () => {
    setEditingTransaction(null);
    setIsModalOpen(true);
  };

  const openEditModal = (tx) => {
    setEditingTransaction(tx);
    setIsModalOpen(true);
  };

  const handleSaveTransaction = async (savedTx) => {
    const isEditing = transactions.some((item) => item.id === savedTx.id);

    setTransactions((prev) => {
      if (isEditing) {
        return prev.map((item) => (item.id === savedTx.id ? savedTx : item));
      }
      return [savedTx, ...prev];
    });

    if (activeMonth !== "ALL") {
      const savedMonth = getMonthKey(savedTx.date);
      if (savedMonth && savedMonth !== activeMonth) {
        setSelectedMonth(savedMonth);
      }
    }

    setIsModalOpen(false);
    setEditingTransaction(null);

    if (backendConnected) {
      try {
        const persisted = isEditing
          ? await updateTransactionApi(savedTx)
          : await createTransactionApi(savedTx);
        setTransactions((prev) =>
          prev.map((item) => (item.id === savedTx.id ? persisted : item))
        );
      } catch (err) {
        setStatusMessage(`Saved locally; backend sync failed: ${err.message}`);
      }
    }
  };

  const handleDeleteTransaction = async (id) => {
    setTransactions((prev) => prev.filter((item) => item.id !== id));
    if (backendConnected) {
      try {
        await deleteTransactionApi(id);
      } catch (err) {
        setStatusMessage(`Removed locally; backend delete failed: ${err.message}`);
      }
    }
  };

  const handleClearAll = async () => {
    setTransactions([]);
    localStorage.setItem(SQLITE_MIGRATED_KEY, "1");
    if (backendConnected) {
      try {
        await clearAllTransactionsApi();
      } catch (err) {
        setStatusMessage(`Cleared locally; backend clear failed: ${err.message}`);
      }
    }
  };

  const handleLoadStarter = async () => {
    const starter = getStarterTransactions();
    setTransactions(starter);
    setSelectedMonth(getMonthKey(getTodayISO()));
    if (backendConnected) {
      try {
        await clearAllTransactionsApi();
        const saved = await bulkImportTransactionsApi(starter);
        setTransactions(saved);
      } catch (err) {
        setStatusMessage(`Loaded locally; backend sync failed: ${err.message}`);
      }
    }
  };

  const handleImportTransactions = async (importedList) => {
    setTransactions((prev) => importedList.concat(prev));
    if (activeMonth !== "ALL" && importedList.length > 0) {
      let latestMonth = "";
      for (const tx of importedList) {
        const key = getMonthKey(tx.date);
        if (key && key > latestMonth) latestMonth = key;
      }
      if (latestMonth && latestMonth !== activeMonth) {
        setSelectedMonth(latestMonth);
      }
    }
    setIsCsvModalOpen(false);

    if (backendConnected) {
      try {
        await bulkImportTransactionsApi(importedList);
        setStatusMessage(
          `Successfully imported and saved ${importedList.length.toLocaleString(
            "en-IN"
          )} ${
            importedList.length === 1 ? "transaction" : "transactions"
          } to SQLite.`
        );
        return;
      } catch (err) {
        setStatusMessage(
          `Imported locally; SQLite sync failed: ${err.message}`
        );
        return;
      }
    }

    setStatusMessage(
      `Successfully imported ${importedList.length.toLocaleString("en-IN")} ${
        importedList.length === 1 ? "transaction" : "transactions"
      } from CSV.`
    );
  };

  const handleSaveBudget = async (savedBudget) => {
    const isEditing = budgets.some((b) => b.id === savedBudget.id);
    setBudgets((prev) =>
      isEditing
        ? prev.map((b) => (b.id === savedBudget.id ? savedBudget : b))
        : [savedBudget, ...prev]
    );

    if (backendConnected) {
      try {
        const persisted = isEditing
          ? await updateBudgetApi(savedBudget)
          : await createBudgetApi(savedBudget);
        setBudgets((prev) =>
          prev.map((b) => (b.id === savedBudget.id ? persisted : b))
        );
      } catch (err) {
        setStatusMessage(`Budget saved locally; backend sync failed: ${err.message}`);
      }
    }
  };

  const handleDeleteBudget = async (id) => {
    setBudgets((prev) => prev.filter((b) => b.id !== id));
    if (backendConnected) {
      try {
        await deleteBudgetApi(id);
      } catch (err) {
        setStatusMessage(`Removed locally; backend delete failed: ${err.message}`);
      }
    }
  };

  const handleSaveSubscription = async (savedSub) => {
    const isEditing = subscriptions.some((s) => s.id === savedSub.id);
    setSubscriptions((prev) =>
      isEditing
        ? prev.map((s) => (s.id === savedSub.id ? savedSub : s))
        : [savedSub, ...prev]
    );

    if (backendConnected) {
      try {
        const persisted = isEditing
          ? await updateSubscriptionApi(savedSub)
          : await createSubscriptionApi(savedSub);
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === savedSub.id ? persisted : s))
        );
      } catch (err) {
        setStatusMessage(
          `Subscription saved locally; backend sync failed: ${err.message}`
        );
      }
    }
  };

  const handleDeleteSubscription = async (id) => {
    setSubscriptions((prev) => prev.filter((s) => s.id !== id));
    if (backendConnected) {
      try {
        await deleteSubscriptionApi(id);
      } catch (err) {
        setStatusMessage(`Removed locally; backend delete failed: ${err.message}`);
      }
    }
  };

  const handleLogSubscriptionPayment = async (sub, nextPaymentDate) => {
    const paymentTx = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: sub.name,
      amount: sub.amount,
      type: "expense",
      category: sub.category,
      date: getTodayISO(),
      paymentMethod: "Credit Card",
      description: `Subscription payment (${sub.billingCycle})`,
    };

    await handleSaveTransaction(paymentTx);
    await handleSaveSubscription({ ...sub, nextPaymentDate });
    setStatusMessage(
      `Logged ${formatCurrency(sub.amount)} for ${sub.name} and updated next renewal to ${formatDate(nextPaymentDate)}.`
    );
  };

  const handleSaveGoal = async (savedGoal) => {
    const isEditing = goals.some((g) => g.id === savedGoal.id);
    setGoals((prev) =>
      isEditing
        ? prev.map((g) => (g.id === savedGoal.id ? savedGoal : g))
        : [savedGoal, ...prev]
    );

    if (backendConnected) {
      try {
        const persisted = isEditing
          ? await updateGoalApi(savedGoal)
          : await createGoalApi(savedGoal);
        setGoals((prev) =>
          prev.map((g) => (g.id === savedGoal.id ? persisted : g))
        );
      } catch (err) {
        setStatusMessage(`Goal saved locally; backend sync failed: ${err.message}`);
      }
    }
  };

  const handleDeleteGoal = async (id) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
    if (backendConnected) {
      try {
        await deleteGoalApi(id);
      } catch (err) {
        setStatusMessage(`Removed locally; backend delete failed: ${err.message}`);
      }
    }
  };

  const applyAuthSession = async (authResponse, isDemo = false) => {
    setAuthToken(authResponse.token);
    setAuthUser(authResponse.user);
    if (authResponse.preferences) {
      setPreferences({ ...DEFAULT_PREFERENCES, ...authResponse.preferences });
    }
    setActivePage("Dashboard");

    if (isDemo) {
      const [localTx, localB, localS, localG] = await Promise.all([
        loadStoredTransactions(),
        loadStoredCollection("budgets", []),
        loadStoredCollection("subscriptions", []),
        loadStoredCollection("goals", []),
      ]);
      await syncWithBackend(localTx, localB, localS, localG, false, true);
    } else {
      setTransactions([]);
      setBudgets([]);
      setSubscriptions([]);
      setGoals([]);
      await syncWithBackend([], [], [], [], false, false);
    }
  };

  const handleLogin = async ({ email, password }) => {
    const res = await loginApi({ email, password });
    await applyAuthSession(res, false);
  };

  const handleSignup = async ({ name, email, password }) => {
    const res = await signupApi({ name, email, password });
    await applyAuthSession(res, false);
  };

  const handleDemoLogin = async () => {
    const isOnline = await checkBackendHealth();
    setBackendConnected(isOnline);
    if (isOnline) {
      const res = await demoLoginApi();
      await applyAuthSession(res, true);
      return;
    }

    setAuthToken("offline-demo-session");
    setAuthUser({
      id: "local-user",
      name: "Nishita",
      email: "nishita@spendly.local",
    });
    const [localTx, localB, localS, localG] = await Promise.all([
      loadStoredTransactions(),
      loadStoredCollection("budgets", []),
      loadStoredCollection("subscriptions", []),
      loadStoredCollection("goals", []),
    ]);
    setTransactions(localTx);
    setBudgets(localB);
    setSubscriptions(localS);
    setGoals(localG);
  };

  const handleUpdateProfile = async ({ name, email }) => {
    if (backendConnected) {
      const updatedUser = await updateProfileApi({ name, email });
      setAuthUser(updatedUser);
    } else {
      setAuthUser((prev) => ({ ...prev, name, email }));
    }
  };

  const handleUpdatePreferences = async (nextPrefs) => {
    const merged = { ...DEFAULT_PREFERENCES, ...nextPrefs };
    setPreferences(merged);
    await saveStoredCollection("preferences", merged);
    const token = getAuthToken();
    if (backendConnected && token && token !== "offline-demo-session") {
      try {
        const persisted = await updatePreferencesApi(merged);
        setPreferences({ ...DEFAULT_PREFERENCES, ...persisted });
      } catch {
        // Keep applied local preference cleanly
      }
    }
  };

  const handleToggleTheme = () => {
    const nextTheme = preferences.theme === "dark" ? "light" : "dark";
    handleUpdatePreferences({ ...preferences, theme: nextTheme });
  };

  const handleLogout = () => {
    setAuthToken("");
    setAuthUser(null);
    setTransactions([]);
    setBudgets([]);
    setSubscriptions([]);
    setGoals([]);
    setActivePage("Dashboard");
    setStatusMessage("");
  };

  const periodText = formatMonthLabel(activeMonth);
  const topCategory = categories[0];

  if (!authReady) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <p className="muted">Loading Spendly...</p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthScreen
        onLogin={handleLogin}
        onSignup={handleSignup}
        onDemoLogin={handleDemoLogin}
        backendConnected={backendConnected}
      />
    );
  }

  const userInitial = (authUser.name?.[0] || "U").toUpperCase();

  return (
    <div className="app">
      {isSidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand-lockup">
            <SpendlyLogo size={36} />
            <div>
              <h2 className="logo">
                Spendly<span>.</span>
              </h2>
              <p className="tagline">Track smarter. Spend better. Save more.</p>
            </div>
          </div>
          <button
            className="sidebar-close-btn"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <p className="menu-heading">MENU</p>

        <nav className="sidebar-nav">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.name}
                className={`menu-item ${activePage === item.name ? "active" : ""}`}
                onClick={() => handleSelectPage(item.name)}
              >
                <Icon size={19} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div
            className={`backend-status ${backendConnected ? "online" : "offline"}`}
          >
            <span className="status-dot" />
            <span>
              {backendConnected ? "SQLite API Connected" : "Local Browser Mode"}
            </span>
            {!backendConnected && (
              <button
                type="button"
                className="retry-link"
                onClick={() =>
                  syncWithBackend(
                    transactions,
                    budgets,
                    subscriptions,
                    goals,
                    true,
                    authUser.id === "local-user"
                  )
                }
              >
                Retry
              </button>
            )}
          </div>

          <div className="profile">
            <div className="avatar">{userInitial}</div>
            <div className="profile-info">
              <strong>{authUser.name}</strong>
              <small>{authUser.email}</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <p className="welcome">Welcome back, {authUser.name}</p>
              <h1>{activePage}</h1>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setIsCsvModalOpen(true)}
            >
              <Upload size={16} />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              className="primary-btn topbar-add-btn"
              onClick={openAddModal}
            >
              <Plus size={17} />
              <span>Add Transaction</span>
            </button>

            <label className="month-selector">
              <Calendar size={16} />
              <select
                value={activeMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Select month"
              >
                {availableMonths.map((monthKey) => (
                  <option key={monthKey} value={monthKey}>
                    {formatMonthLabel(monthKey)}
                  </option>
                ))}
                <option value="ALL">All Months</option>
              </select>
            </label>

            <button
              type="button"
              className="notification"
              onClick={handleToggleTheme}
              aria-label={
                preferences.theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
              title={
                preferences.theme === "dark"
                  ? "Switch to Light Mode"
                  : "Switch to Dark Mode"
              }
            >
              {preferences.theme === "dark" ? (
                <Sun size={18} />
              ) : (
                <Moon size={18} />
              )}
            </button>

            <div className="notification-wrapper">
              <button
                className="notification"
                onClick={() => setShowNotifications((prev) => !prev)}
                aria-label="Notifications"
              >
                <Bell size={19} />
                <span className="notification-dot" />
              </button>

              {showNotifications && (
                <div className="notification-popover">
                  <h4>Live Summary ({periodText})</h4>
                  {preferences.budgetAlertsEnabled && budgetAlerts.length > 0 && (
                    <p className="notif-alert">
                      Budget alert: {budgetAlerts[0].category} is at{" "}
                      {budgetAlerts[0].percent}% used.
                    </p>
                  )}
                  {preferences.subRemindersEnabled && upcomingSubAlerts.length > 0 && (
                    <p className="notif-alert">
                      Upcoming renewal: {upcomingSubAlerts[0].name} on{" "}
                      {formatDate(upcomingSubAlerts[0].nextPaymentDate)}.
                    </p>
                  )}
                  {summary.balance < 0 ? (
                    <p>
                      Alert: Your expenses exceed your income by{" "}
                      {formatCurrency(Math.abs(summary.balance))}.
                    </p>
                  ) : topCategory ? (
                    <p>
                      Top spending category: {topCategory.name} at{" "}
                      {formatCurrency(topCategory.amount)} (
                      {topCategory.percent}% of expenses).
                    </p>
                  ) : (
                    <p>
                      You have {summary.transactionCount} recorded transactions
                      in {periodText}.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {statusMessage && (
          <div className="status-banner" role="status">
            <span>{statusMessage}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setStatusMessage("")}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {activePage === "Dashboard" ? (
          <>
            <section className="summary-grid">
              <div className="summary-card">
                <div className="card-top">
                  <span>Total Balance</span>
                  <div
                    className={`card-icon ${summary.balance < 0 ? "expense" : ""}`}
                  >
                    <Wallet size={18} />
                  </div>
                </div>
                <h2>{formatCurrency(summary.balance)}</h2>
                <p className={summary.balance >= 0 ? "positive" : "negative"}>
                  {summary.balance >= 0
                    ? "Available balance"
                    : "Expenses exceed income"}
                </p>
              </div>

              <div className="summary-card">
                <div className="card-top">
                  <span>Total Income</span>
                  <div className="card-icon">
                    <ArrowUpRight size={18} />
                  </div>
                </div>
                <h2>{formatCurrency(summary.totalIncome)}</h2>
                <p className="positive">{periodText}</p>
              </div>

              <div className="summary-card">
                <div className="card-top">
                  <span>Total Expenses</span>
                  <div className="card-icon expense">
                    <ArrowDownRight size={18} />
                  </div>
                </div>
                <h2>{formatCurrency(summary.totalExpenses)}</h2>
                <p className="negative">{periodText}</p>
              </div>

              <div className="summary-card">
                <div className="card-top">
                  <span>Savings</span>
                  <div
                    className={`card-icon ${summary.savings < 0 ? "expense" : ""}`}
                  >
                    <PiggyBank size={18} />
                  </div>
                </div>
                <h2>{formatCurrency(summary.savings)}</h2>
                <p className={summary.savings >= 0 ? "positive" : "negative"}>
                  {summary.totalIncome > 0
                    ? `${summary.savingsRate}% of income saved`
                    : summary.totalExpenses > 0
                    ? "No income recorded yet"
                    : "Start tracking to calculate"}
                </p>
              </div>
            </section>

            <section className="content-grid">
              <div className="panel">
                <h3>Expense Breakdown</h3>
                <p className="muted">Where your money goes ({periodText})</p>

                {categories.length === 0 ? (
                  <div className="empty-state compact">
                    <p className="muted">
                      No expenses recorded for {periodText}.
                    </p>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={openAddModal}
                    >
                      + Add an Expense
                    </button>
                  </div>
                ) : (
                  <div className="breakdown-list">
                    {categories.map((category) => (
                      <div className="category" key={category.name}>
                        <div className="category-info">
                          <span>{category.name}</span>
                          <strong>
                            {formatCurrency(category.amount)} (
                            {category.percent}%)
                          </strong>
                        </div>
                        <div className="progress">
                          <div style={{ width: `${category.percent}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="panel ai-panel">
                <div>
                  <div className="ai-icon">
                    <Sparkles size={22} />
                  </div>
                </div>
                <div>
                  <h3>Your AI Money Insight</h3>
                  <p>{aiInsight}</p>
                </div>
                <button onClick={() => setActivePage("AI Assistant")}>
                  Ask Spendly AI →
                </button>
              </div>
            </section>

            <DashboardCharts
              monthlySeries={monthlySeries}
              categoryBreakdown={categories}
              periodText={periodText}
            />

            <section className="panel transactions-panel">
              <div className="section-heading">
                <div>
                  <h3>Recent Transactions</h3>
                  <p className="muted">
                    Latest activity for {periodText} ({monthTransactions.length}{" "}
                    total)
                  </p>
                </div>
                <button onClick={() => setActivePage("Transactions")}>
                  View all
                </button>
              </div>

              {recentTransactions.length === 0 ? (
                <div className="empty-state compact">
                  <p className="muted">
                    No transactions found for {periodText}.
                  </p>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={openAddModal}
                  >
                    <Plus size={17} />
                    <span>Add Transaction</span>
                  </button>
                </div>
              ) : (
                <div className="transaction-list">
                  {recentTransactions.map((transaction) => {
                    const Icon = getCategoryIcon(transaction.category);
                    const isIncome = transaction.type === "income";
                    return (
                      <div className="transaction-row" key={transaction.id}>
                        <div
                          className={`transaction-icon ${isIncome ? "income-icon" : ""}`}
                        >
                          <Icon size={19} />
                        </div>
                        <div className="transaction-name">
                          <strong>{transaction.title}</strong>
                          <div className="transaction-meta">
                            <small>{transaction.category}</small>
                            <span className="payment-badge">
                              {transaction.paymentMethod}
                            </span>
                          </div>
                        </div>
                        <span className="transaction-date">
                          {formatDate(transaction.date)}
                        </span>
                        <strong className={`amount ${isIncome ? "income" : ""}`}>
                          {isIncome ? "+" : "-"}
                          {formatCurrency(transaction.amount)}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : activePage === "Transactions" ? (
          <TransactionsPage
            transactions={transactions}
            selectedMonth={activeMonth}
            onAddClick={openAddModal}
            onImportCsvClick={() => setIsCsvModalOpen(true)}
            onEditClick={openEditModal}
            onDeleteTransaction={handleDeleteTransaction}
            onClearAll={handleClearAll}
            onLoadStarter={handleLoadStarter}
          />
        ) : activePage === "Budgets" ? (
          <BudgetsPage
            budgets={budgets}
            transactions={transactions}
            selectedMonth={activeMonth}
            onSaveBudget={handleSaveBudget}
            onDeleteBudget={handleDeleteBudget}
          />
        ) : activePage === "Analytics" ? (
          <AnalyticsPage
            allTransactions={transactions}
            activeTransactions={monthTransactions}
            selectedMonth={activeMonth}
            onAddClick={openAddModal}
          />
        ) : activePage === "Subscriptions" ? (
          <SubscriptionsPage
            subscriptions={subscriptions}
            transactions={transactions}
            onSaveSubscription={handleSaveSubscription}
            onDeleteSubscription={handleDeleteSubscription}
            onLogSubscriptionPayment={handleLogSubscriptionPayment}
          />
        ) : activePage === "Savings Goals" ? (
          <SavingsGoalsPage
            goals={goals}
            onSaveGoal={handleSaveGoal}
            onDeleteGoal={handleDeleteGoal}
          />
        ) : activePage === "Connected Banks" ? (
          <ConnectedBanksPage
            backendConnected={backendConnected}
            onSyncedTransactions={(newRows) => {
              setTransactions((prev) => newRows.concat(prev));
            }}
          />
        ) : activePage === "AI Assistant" ? (
          <AiAssistantPage
            transactions={transactions}
            budgets={budgets}
            subscriptions={subscriptions}
            selectedMonth={activeMonth}
            backendConnected={backendConnected}
          />
        ) : (
          <SettingsPage
            user={authUser}
            preferences={preferences}
            onUpdateProfile={handleUpdateProfile}
            onUpdatePreferences={handleUpdatePreferences}
            onLogout={handleLogout}
          />
        )}

        <footer>© 2026 Spendly. Track smarter. Spend better. Save more.</footer>
      </main>

      {isModalOpen && (
        <TransactionModal
          initialTransaction={editingTransaction}
          onClose={() => {
            setIsModalOpen(false);
            setEditingTransaction(null);
          }}
          onSave={handleSaveTransaction}
        />
      )}

      {isCsvModalOpen && (
        <CsvImportModal
          existingTransactions={transactions}
          onClose={() => setIsCsvModalOpen(false)}
          onConfirmImport={handleImportTransactions}
        />
      )}
    </div>
  );
}

export default App;
