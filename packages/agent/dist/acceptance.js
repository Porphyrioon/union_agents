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
exports.runAcceptanceCheck = runAcceptanceCheck;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
/**
 * Run the acceptance check using the ToolExecutor so all commands stay within
 * the workspace jail and inherit the same env isolation as agent tool calls.
 */
async function runAcceptanceCheck(check, workspaceRoot, executor, log) {
    if (!check || !check.type) {
        log.warn('acceptance_check missing or has no type — defaulting to needs_review');
        return 'needs_review';
    }
    switch (check.type) {
        case 'manual':
            log.info('acceptance type=manual → needs_review');
            return 'needs_review';
        case 'command': {
            const cmd = check.command;
            if (!cmd) {
                log.warn('acceptance type=command but no command specified');
                return 'fail';
            }
            const commandStr = Array.isArray(cmd) ? cmd.join(' ') : cmd;
            const expected = check.expected_exit_code ?? 0;
            const result = await executor.execute('run_command', {
                command: commandStr,
                cwd: check.cwd ?? '.',
                timeout: check.timeout_seconds ?? 120,
            });
            // error field is set only when command exits non-zero
            const exitedNonZero = !!result.error;
            const passed = expected === 0 ? !exitedNonZero : exitedNonZero;
            log.info('acceptance type=command cmd=%s expected_exit=%d result=%s', commandStr, expected, passed ? 'pass' : 'fail');
            return passed ? 'pass' : 'fail';
        }
        case 'file_exists': {
            const paths = check.paths ?? [];
            const mode = check.mode ?? 'all';
            const results = paths.map(p => {
                const abs = path.isAbsolute(p) ? p : path.join(workspaceRoot, p);
                return fs.existsSync(abs);
            });
            const passed = mode === 'any' ? results.some(Boolean) : results.every(Boolean);
            log.info('acceptance type=file_exists mode=%s result=%s', mode, passed ? 'pass' : 'fail');
            return passed ? 'pass' : 'fail';
        }
        default:
            log.warn('acceptance unknown type=%s', check.type);
            return 'needs_review';
    }
}
//# sourceMappingURL=acceptance.js.map