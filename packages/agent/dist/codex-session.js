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
exports.codexAgentSession = codexAgentSession;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const acceptance_1 = require("./acceptance");
const toolexec_1 = require("./toolexec");
const logger_1 = require("./logger");
function startHeartbeat(api, taskId, agentId, intervalSec) {
    const log = (0, logger_1.makeLogger)('codex-hb');
    let active = true;
    const timer = setInterval(async () => {
        if (!active)
            return;
        try {
            await api.heartbeat(taskId, agentId);
        }
        catch (err) {
            log.warn('heartbeat failed task=%s: %s', taskId, err.message);
        }
    }, intervalSec * 1000);
    return { stop() { active = false; clearInterval(timer); } };
}
function initWorkspace(task, workspacePath) {
    fs.mkdirSync(workspacePath, { recursive: true });
    const context = task.payload['context'] ?? {};
    const mode = context['mode'] ?? 'inline';
    if (mode === 'inline') {
        const files = context['files'] ?? {};
        for (const [rel, content] of Object.entries(files)) {
            const abs = path.join(workspacePath, rel);
            fs.mkdirSync(path.dirname(abs), { recursive: true });
            fs.writeFileSync(abs, content, 'utf-8');
        }
    }
    else if (mode === 'git-clone') {
        const url = context['url'];
        if (url) {
            // eslint-***REMOVED***-next-line @typescript-eslint/no-var-requires
            const { execFileSync } = require('child_process');
            execFileSync('git', ['clone', url, workspacePath], { timeout: 120_000, stdio: 'pipe' });
        }
    }
}
function taskInstruction(task, workspacePath) {
    const instruction = task.payload['instruction'] ??
        task.title ??
        '(no instruction)';
    return `You are Codex running as a UnionAgents headless worker.

Task ID: ${task.id}
Task Type: ${task.task_type}
Workspace: ${workspacePath}

Instruction:
${instruction}

Rules:
- Work only inside the supplied workspace unless the task explicitly names another path.
- Do not ask the user questions; make a reasonable implementation choice.
- Run focused verification when possible.
- End with a concise summary and list changed artifacts.`;
}
function runCodex(command, prompt, cwd, outputPath, model) {
    const args = [
        'exec',
        '--cd', cwd,
        '--sandbox', 'workspace-write',
        '--ask-for-approval', 'never',
        '--output-last-message', outputPath,
    ];
    if (model)
        args.push('--model', model);
    args.push(prompt);
    return new Promise(resolve => {
        const child = (0, child_process_1.spawn)(command, args, {
            cwd,
            shell: process.platform === 'win32',
            windowsHide: true,
            env: process.env,
        });
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', chunk => { stdout += chunk.toString(); });
        child.stderr?.on('data', chunk => { stderr += chunk.toString(); });
        child.on('close', code => resolve({ code, stdout, stderr }));
        child.on('error', err => resolve({ code: -1, stdout, stderr: err.message }));
    });
}
async function codexAgentSession(task, agentId, cfg, api) {
    const log = (0, logger_1.makeLogger)(`codex:${task.id.slice(0, 8)}`);
    const sessionRoot = path.join(cfg.workspaceRoot, task.id);
    const workspacePath = path.join(sessionRoot, 'workspace');
    const artifactsPath = path.join(sessionRoot, 'artifacts');
    const outputPath = path.join(artifactsPath, 'codex-final.md');
    log.info('start task_id=%s title=%s', task.id, task.title);
    try {
        initWorkspace(task, workspacePath);
        fs.mkdirSync(artifactsPath, { recursive: true });
    }
    catch (err) {
        await api.fail(task.id, agentId, 'blocked_env', `Workspace init failed: ${err.message}`);
        return;
    }
    const hb = startHeartbeat(api, task.id, agentId, cfg.heartbeatInterval);
    try {
        const result = await runCodex(cfg.codexCommand, taskInstruction(task, workspacePath), workspacePath, outputPath, cfg.model);
        if (result.code !== 0) {
            const detail = (result.stderr || result.stdout || `codex exited ${result.code}`).slice(0, 4000);
            await api.fail(task.id, agentId, 'retryable', detail);
            return;
        }
        const summary = fs.existsSync(outputPath)
            ? fs.readFileSync(outputPath, 'utf-8').trim()
            : (result.stdout.trim() || 'Codex task completed.');
        const executor = new toolexec_1.ToolExecutor(cfg.workspaceRoot, task.id, cfg.orchestratorUrl, log);
        const acceptanceResult = await (0, acceptance_1.runAcceptanceCheck)(task.acceptance_check, workspacePath, executor, log);
        await api.complete(task.id, agentId, summary.slice(0, 8000), [outputPath], acceptanceResult);
        log.info('done task_id=%s', task.id);
    }
    catch (err) {
        await api.fail(task.id, agentId, 'retryable', `Codex session crashed: ${err.message}`).catch(() => undefined);
    }
    finally {
        hb.stop();
    }
}
//# sourceMappingURL=codex-session.js.map