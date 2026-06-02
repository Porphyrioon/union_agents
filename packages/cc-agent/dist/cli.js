#!/usr/bin/env node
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
/**
 * cc-agent — Claude Code headless agent mode
 * Polls UnionAgents Orchestrator and executes tasks via `claude -p` CLI (subscription OAuth).
 *
 * Usage:
 *   cc-agent run --orchestrator-url http://111.228.42.18:8000
 *   cc-agent run --orchestrator-url http://... --agent-name cc-reviewer
 */
const commander_1 = require("commander");
const os = __importStar(require("os"));
const cp = __importStar(require("child_process"));
const api_1 = require("./api");
const session_1 = require("./session");
const program = new commander_1.Command();
program
    .name('cc-agent')
    .description('Claude Code headless agent — polls Orchestrator and executes tasks via claude CLI')
    .version('0.1.0');
program
    .command('run', { isDefault: true })
    .description('Register with orchestrator and start polling for tasks')
    .requiredOption('--orchestrator-url <url>', 'Orchestrator base URL', process.env['ORCHESTRATOR_URL'] ?? 'http://***REMOVED***:8000')
    .option('--agent-name <name>', 'Agent display name', process.env['AGENT_NAME'] ?? `cc-${os.hostname()}`)
    .option('--max-concurrency <n>', 'Max concurrent tasks', process.env['MAX_CONCURRENCY'] ?? '1')
    .option('--poll-interval <sec>', 'Seconds between polls', process.env['POLL_INTERVAL'] ?? '5')
    .option('--heartbeat-interval <sec>', 'Heartbeat interval in seconds', process.env['HEARTBEAT_INTERVAL'] ?? '30')
    .option('--timeout <sec>', 'Max seconds per task (claude -p timeout)', process.env['CLAUDE_TIMEOUT'] ?? '1800')
    .action(async (opts) => {
    // Verify claude CLI is available before registering
    try {
        const ver = cp.execSync('claude --version', { encoding: 'utf-8', timeout: 10_000 }).trim();
        console.log(`[cc-agent] Claude Code CLI: ${ver}`);
    }
    catch {
        console.error('[cc-agent] ERROR: claude CLI not found in PATH');
        console.error('[cc-agent] Install Claude Code: https://claude.ai/code');
        process.exit(1);
    }
    const orchestratorUrl = opts['orchestratorUrl'];
    const agentName = opts['agentName'];
    const maxConcurrency = parseInt(opts['maxConcurrency'], 10);
    const pollInterval = parseFloat(opts['pollInterval']) * 1000;
    const heartbeatSec = parseInt(opts['heartbeatInterval'], 10);
    const timeoutSec = parseInt(opts['timeout'], 10);
    const api = new api_1.OrchestratorApi(orchestratorUrl);
    console.log(`[cc-agent] registering with orchestrator: ${orchestratorUrl}`);
    let agentId;
    try {
        agentId = await api.register(agentName);
    }
    catch (err) {
        console.error(`[cc-agent] registration failed: ${err.message}`);
        process.exit(1);
    }
    console.log(`[cc-agent] registered: agent_id=${agentId} (using claude CLI / subscription)`);
    let stopping = false;
    let active = 0;
    process.once('SIGINT', () => { stopping = true; });
    process.once('SIGTERM', () => { stopping = true; });
    while (!stopping) {
        if (active >= maxConcurrency) {
            await sleep(pollInterval);
            continue;
        }
        let task = null;
        try {
            task = await api.poll(agentId);
        }
        catch (err) {
            console.error(`[cc-agent] poll error: ${err.message}`);
            await sleep(pollInterval);
            continue;
        }
        if (!task) {
            await sleep(pollInterval);
            continue;
        }
        console.log(`[cc-agent] leased task task_id=${task.id} title=${task.title}`);
        active++;
        void (0, session_1.runSession)(task, agentId, api, heartbeatSec, timeoutSec).finally(() => { active--; });
    }
    // drain active sessions before exit
    while (active > 0)
        await sleep(500);
    console.log('[cc-agent] stopped');
});
program.parseAsync(process.argv).catch(err => {
    console.error(err);
    process.exit(1);
});
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
//# sourceMappingURL=cli.js.map