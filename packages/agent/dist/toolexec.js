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
exports.ToolExecutor = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const child_process_1 = require("child_process");
const security_1 = require("./security");
class ToolExecutor {
    workspaceRoot;
    taskId;
    orchestratorUrl;
    log;
    constructor(workspaceRoot, taskId, orchestratorUrl, log) {
        this.workspaceRoot = workspaceRoot;
        this.taskId = taskId;
        this.orchestratorUrl = orchestratorUrl;
        this.log = log;
    }
    async execute(name, args) {
        try {
            switch (name) {
                case 'read_file': return this.readFile(args['path']);
                case 'write_file': return this.writeFile(args['path'], args['content']);
                case 'edit_file': return this.editFile(args['path'], args['old_str'], args['new_str']);
                case 'delete_file': return this.deleteFile(args['path']);
                case 'list_dir': return this.listDir(args['path'] ?? '.');
                case 'run_command': return this.runCommand(args['command'], args['cwd'], args['timeout']);
                case 'search_files': return this.searchFiles(args['pattern'], args['path'] ?? '.');
                case 'create_dir': return this.createDir(args['path']);
                default: return { output: '', error: `Unknown tool: ${name}` };
            }
        }
        catch (err) {
            if (err instanceof security_1.SecurityError) {
                this.log.warn('security block tool=%s: %s', name, err.message);
                throw err;
            }
            const msg = err instanceof Error ? err.message : String(err);
            this.log.error('tool error tool=%s: %s', name, msg);
            return { output: '', error: msg };
        }
    }
    resolve(rel) {
        const abs = path.isAbsolute(rel) ? rel : path.join(this.workspaceRoot, rel);
        return (0, security_1.assertPathInJail)(abs, this.workspaceRoot);
    }
    readFile(relPath) {
        const abs = this.resolve(relPath);
        if (!fs.existsSync(abs))
            return { output: '', error: `File not found: ${relPath}` };
        const content = fs.readFileSync(abs, 'utf-8');
        return { output: content };
    }
    writeFile(relPath, content) {
        const abs = this.resolve(relPath);
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, content, 'utf-8');
        return { output: `Written: ${relPath}` };
    }
    editFile(relPath, oldStr, newStr) {
        const abs = this.resolve(relPath);
        if (!fs.existsSync(abs))
            return { output: '', error: `File not found: ${relPath}` };
        const original = fs.readFileSync(abs, 'utf-8');
        const count = original.split(oldStr).length - 1;
        if (count === 0)
            return { output: '', error: `old_str not found in ${relPath}` };
        if (count > 1)
            return { output: '', error: `old_str is ambiguous (${count} occurrences) in ${relPath}` };
        fs.writeFileSync(abs, original.replace(oldStr, newStr), 'utf-8');
        return { output: `Edited: ${relPath}` };
    }
    deleteFile(relPath) {
        const abs = this.resolve(relPath);
        if (!fs.existsSync(abs))
            return { output: '', error: `File not found: ${relPath}` };
        fs.unlinkSync(abs);
        return { output: `Deleted: ${relPath}` };
    }
    listDir(relPath) {
        const abs = this.resolve(relPath);
        if (!fs.existsSync(abs))
            return { output: '', error: `Directory not found: ${relPath}` };
        const entries = fs.readdirSync(abs, { withFileTypes: true });
        const lines = entries.map(e => `${e.isDirectory() ? '[dir] ' : '      '}${e.name}`);
        return { output: lines.join('\n') || '(empty directory)' };
    }
    runCommand(command, relCwd, timeoutSec) {
        (0, security_1.assertCommandSafe)(command);
        const cwd = relCwd ? this.resolve(relCwd) : this.workspaceRoot;
        const timeoutMs = Math.min((timeoutSec ?? 120) * 1000, 600_000);
        const env = (0, security_1.buildSafeEnv)({
            REASONIX_TASK_ID: this.taskId,
            REASONIX_WORKSPACE: this.workspaceRoot,
            REASONIX_ORCHESTRATOR_URL: this.orchestratorUrl,
        });
        try {
            const output = (0, child_process_1.execSync)(command, {
                cwd,
                env,
                timeout: timeoutMs,
                encoding: 'utf-8',
                stdio: ['pipe', 'pipe', 'pipe'],
                shell: process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : '/bin/bash',
            });
            return { output: typeof output === 'string' ? output : '' };
        }
        catch (err) {
            const e = err;
            const combined = [e.stdout, e.stderr, e.message].filter(Boolean).join('\n');
            return { output: combined, error: 'Command exited with non-zero status' };
        }
    }
    async searchFiles(pattern, relRoot) {
        const absRoot = this.resolve(relRoot);
        const matches = [];
        // Use manual recursive walk instead of fs/promises.glob for Node 18 compat
        const walk = (dir) => {
            if (matches.length >= 200)
                return;
            let entries;
            try {
                entries = fs.readdirSync(dir, { withFileTypes: true });
            }
            catch {
                return;
            }
            for (const entry of entries) {
                if (matches.length >= 200)
                    break;
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    walk(full);
                }
                else {
                    const rel = path.relative(absRoot, full);
                    if (minimatch(rel, pattern))
                        matches.push(rel);
                }
            }
        };
        walk(absRoot);
        if (matches.length >= 200)
            matches.push('... (truncated at 200)');
        return { output: matches.join('\n') || '(no matches)' };
    }
    createDir(relPath) {
        const abs = this.resolve(relPath);
        fs.mkdirSync(abs, { recursive: true });
        return { output: `Created: ${relPath}` };
    }
}
exports.ToolExecutor = ToolExecutor;
// Minimal glob matching for search_files (avoids external deps)
function minimatch(str, pattern) {
    const regex = new RegExp('^' +
        pattern
            .replace(/\./g, '\\.')
            .replace(/\*\*\//g, '(?:.+/)?')
            .replace(/\*\*/g, '.*')
            .replace(/\*/g, '[^/]*')
            .replace(/\?/g, '[^/]') +
        '$');
    return regex.test(str.replace(/\\/g, '/'));
}
//# sourceMappingURL=toolexec.js.map