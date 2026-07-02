// src/transport/detect.js — pick the right transport at app boot
//
// Strategy: try to dynamically import @tauri-apps/api/core. If the
// Tauri runtime is present, the import resolves and we return the
// tauriTransport. If we're in a plain browser (or PWA), the import
// throws (the bundler has no Tauri shim) and we return the
// httpTransport.
//
// The dynamic import (instead of a top-level import) is what makes
// the same bundle work in both environments — Vite treats the bare
// specifier as a code-split chunk; in the browser it never resolves.

/**
 * @returns {Promise<import("./index.js").Transport>}
 */
export async function detectTransport() {
  try {
    await import("@tauri-apps/api/core");
    const { createTauriTransport } = await import("./tauri.js");
    return createTauriTransport();
  } catch {
    const { createHttpTransport } = await import("./http.js");
    return createHttpTransport();
  }
}
