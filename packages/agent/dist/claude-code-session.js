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
exports.claudeCodeAgentSession = claudeCodeAgentSession;
const child_process_1 = require("child_process");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const acceptance_1 = require("./acceptance");
const toolexec_1 = require("./toolexec");
const logger_1 = require("./logger");
function startHeartbeat(api, taskId, agentId, intervalSec) {
    const log = (0, logger_1.makeLogger)('cc-hb');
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
function buildPrompt(task, workspaceRoot) {
    const instruction = task.payload['instruction'] ??
        task.title ??
        '(no instruction)';
    return `You are a Claude Code agent executing a UnionAgents task.

Task ID: ${task.id}
Task Type: ${task.task_type}
Working directory: ${workspaceRoot}

Instructions:
${instruction}

Rules:
- Work directly in the repository at ${workspaceRoot}.
- Do not ask questions — this is headless execution.
- Commit and push when complete.
- End with a concise summary of what was done.`;
}
function runClaude(prompt, cwd, outputPath) {
    // Run claude in non-interactive print mode
    const args = ['--print', '--output-format', 'text', prompt];
    return new Promise(resolve => {
        const child = (0, child_process_1.spawn)('claude', args, {
            cwd,
            shell: false,
            windowsHide: true,
            env: { ...process.env },
            timeout: 1800_000, // 30 min max
        });
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', chunk => { stdout += chunk.toString(); });
        child.stderr?.on('data', chunk => { stderr += chunk.toString(); });
        child.on('close', code => {
            fs.writeFileSync(outputPath, stdout, 'utf-8');
            resolve({ code, stdout, stderr });
        });
        child.on('error', err => resolve({ code: -1, stdout, stderr: err.message }));
    });
}
async function claudeCodeAgentSession(task, agentId, cfg, api) {
    const log = (0, logger_1.makeLogger)(`cc:${task.id.slice(0, 8)}`);
    const artifactsDir = path.join(cfg.workspaceRoot, '.ua-artifacts', task.id);
    const outputPath = path.join(artifactsDir, 'output.md');
    log.info('start task_id=%s title=%s', task.id, task.title);
    try {
        fs.mkdirSync(artifactsDir, { recursive: true });
    }
    catch (err) {
        await api.fail(task.id, agentId, 'blocked_env', `Artifacts dir init failed: ${err.message}`);
        return;
    }
    const hb = startHeartbeat(api, task.id, agentId, cfg.heartbeatInterval);
    try {
        const prompt = buildPrompt(task, cfg.workspaceRoot);
        log.info('spawning claude --print in cwd=%s', cfg.workspaceRoot);
        const result = await runClaude(prompt, cfg.workspaceRoot, outputPath);
        if (result.code !== 0) {
            const detail = (result.stderr || result.stdout || `claude exited ${result.code}`).slice(0, 4000);
            log.error('claude exited %d: %s', result.code, detail.slice(0, 200));
            await api.fail(task.id, agentId, 'retryable', detail);
            return;
        }
        const summary = result.stdout.trim().slice(0, 8000) || 'Claude Code task completed.';
        log.info('claude finished, summary len=%d', summary.length);
        const executor = new toolexec_1.ToolExecutor(cfg.workspaceRoot, task.id, cfg.orchestratorUrl, log);
        const acceptanceResult = await (0, acceptance_1.runAcceptanceCheck)(task.acceptance_check, cfg.workspaceRoot, executor, log);
        await api.complete(task.id, agentId, summary, [outputPath], acceptanceResult);
        log.info('done task_id=%s', task.id);
    }
    catch (err) {
        log.error('crashed task_id=%s: %s', task.id, err.message);
        await api.fail(task.id, agentId, 'retryable', `CC session crashed: ${err.message}`).catch(() => undefined);
    }
    finally {
        hb.stop();
    }
}
//# sourceMappingURL=claude-code-session.js.map