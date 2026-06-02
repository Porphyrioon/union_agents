"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.SecurityError = void 0;
exports.assertPathInJail = assertPathInJail;
exports.assertCommandSafe = assertCommandSafe;
exports.buildSafeEnv = buildSafeEnv;
const path = __importStar(require("path"));
class SecurityError extends Error {
    constructor(msg) {
        super(msg);
        this.name = 'SecurityError';
    }
}
exports.SecurityError = SecurityError;
// Commands that may cause irreversible damage and must be blocked
const HIGH_RISK_PATTERNS = [
    /\brm\s+-[a-z]*f[a-z]*r[a-z]*\b/i,
    /\brm\s+-[a-z]*r[a-z]*f[a-z]*\b/i,
    /\bgit\s+push\b.*--force\b/i,
    /\bgit\s+push\b.*-f\b/i,
    /\bDROP\s+TABLE\b/i,
    /\bDROP\s+DATABASE\b/i,
    /\bDELETE\s+FROM\b/i,
    /\bTRUNCATE\s+TABLE\b/i,
    /\bchmod\s+777\b/i,
    /\bformat\s+[a-zA-Z]:\\/i,
    /\bdiskpart\b/i,
    /\bmkfs\b/i,
    /\bdd\s+if=/i,
];
/**
 * Verify that `requestedPath` resolves to within `workspaceJail`.
 * Throws SecurityError on path-traversal attempts.
 */
function assertPathInJail(requestedPath, workspaceJail) {
    const resolved = path.resolve(requestedPath);
    const jail = path.resolve(workspaceJail);
    const jailWithSep = jail.endsWith(path.sep) ? jail : jail + path.sep;
    if (resolved !== jail && !resolved.startsWith(jailWithSep)) {
        throw new SecurityError(`Path jail violation: "${requestedPath}" → "${resolved}" is outside workspace "${jail}"`);
    }
    return resolved;
}
/**
 * Check command against high-risk pattern list.
 * Throws SecurityError if the command matches.
 */
function assertCommandSafe(command) {
    for (const pattern of HIGH_RISK_PATTERNS) {
        if (pattern.test(command)) {
            throw new SecurityError(`High-risk command blocked: "${command.slice(0, 120)}"`);
        }
    }
}
/**
 * Build a sanitised environment for a child process.
 * Only exposes safe variables; strips API keys, DB URLs, secrets.
 */
function buildSafeEnv(overrides) {
    const base = {
        PATH: process.env['PATH'] ?? '/usr/local/bin:/usr/bin:/bin',
    };
    // Preserve locale / terminal / OS variables that build tools need
    for (const key of ['HOME', 'USERPROFILE', 'TEMP', 'TMP', 'APPDATA',
        'LANG', 'LC_ALL', 'TERM', 'COMSPEC', 'SystemRoot',
        'SystemDrive', 'WINDIR']) {
        const val = process.env[key];
        if (val !== undefined)
            base[key] = val;
    }
    return { ...base, ...overrides };
}
//# sourceMappingURL=security.js.map