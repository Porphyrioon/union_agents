// src/transport/indexeddb.js — Minimal IndexedDB wrapper for config persistence
//
// One DB, one object store, one key. ~30 lines, no external dependency.
// Falls back to localStorage if IndexedDB is unavailable (private mode
// in some browsers).
//
// Per the v0.2 form-decision doc, IndexedDB is the PWA-side config
// store, replacing the Tauri app_config_dir JSON file. The contract
// here is "store an arbitrary JSON-serializable object under one key".

const DB_NAME = "omima_cockpit";
const STORE = "config";
const KEY = "omima_config";
const LS_KEY = KEY; // localStorage fallback uses the same key name

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    // IndexedDB unavailable; try localStorage.
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}

export async function idbPut(value) {
  const json = JSON.stringify(value);
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const req = tx.objectStore(STORE).put(value, KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fall back to localStorage. Best-effort: if it throws, swallow.
    try { localStorage.setItem(LS_KEY, json); } catch {}
  }
}

export async function idbHas() {
  try {
    const v = await idbGet();
    return v !== null;
  } catch {
    return false;
  }
}
