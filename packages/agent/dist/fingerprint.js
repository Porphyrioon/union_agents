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
exports.collectFingerprint = collectFingerprint;
const child_process_1 = require("child_process");
const os = __importStar(require("os"));
function tryExec(cmd) {
    try {
        return (0, child_process_1.execSync)(cmd, { timeout: 4000, stdio: 'pipe' }).toString().trim();
    }
    catch {
        return null;
    }
}
function commandExists(cmd) {
    return tryExec(`${cmd} --version`) !== null;
}
function collectFingerprint(workspaceRoot) {
    const platform = os.platform();
    const shell = platform === 'win32' ? 'powershell' : 'bash';
    const pythonVersion = tryExec('python --version') ??
        tryExec('python3 --version') ??
        'unknown';
    const candidates = ['git', 'node', 'npm', 'pnpm', 'python', 'python3',
        'pip', 'pip3', 'curl', 'wget', 'tsc', 'deno'];
    const availableCommands = candidates.filter(commandExists);
    // Tools this agent exposes to the LLM via function calling
    const tools = [
        'read_file', 'write_file', 'edit_file', 'delete_file',
        'list_dir', 'run_command', 'search_files', 'create_dir',
    ];
    const osMap = {
        win32: 'windows',
        linux: 'linux',
        darwin: 'darwin',
    };
    return {
        os: osMap[platform] || 'unknown',
        shell,
        python_version: pythonVersion,
        available_commands: availableCommands,
        tools,
        workspace_root: workspaceRoot,
    };
}
//# sourceMappingURL=fingerprint.js.map