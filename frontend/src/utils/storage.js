import { STORAGE_KEY, getStarterTransactions } from "../data/constants";

const DB_NAME = "spendly_db";
const DB_VERSION = 1;
const STORE_NAME = "app_state";
const RECORD_KEY = "transactions";

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function loadFromLocalStorageFallback() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Loads transactions from IndexedDB (supports large Kaggle datasets cleanly),
 * automatically migrating any existing localStorage data on first run.
 */
export async function loadStoredTransactions() {
  try {
    const db = await openDatabase();
    const existing = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (Array.isArray(existing)) {
      db.close();
      return existing;
    }

    const legacy = loadFromLocalStorageFallback();
    const initial = legacy !== null ? legacy : getStarterTransactions();
    await saveStoredTransactions(initial);
    db.close();
    return initial;
  } catch {
    const fallback = loadFromLocalStorageFallback();
    return fallback !== null ? fallback : getStarterTransactions();
  }
}

/**
 * Persists transactions in IndexedDB so large datasets don't hit localStorage's 5 MB cap.
 */
export async function saveStoredTransactions(transactions) {
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(transactions, RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch {
      // Ignore fallback quota limit cleanly
    }
  }
}


export async function loadStoredCollection(key, defaultValue = []) {
  try {
    const db = await openDatabase();
    const existing = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return Array.isArray(existing) ? existing : defaultValue;
  } catch {
    return defaultValue;
  }
}

export async function saveStoredCollection(key, list) {
  try {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(list, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore fallback errors cleanly
  }
}
