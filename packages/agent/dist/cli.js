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
const commander_1 = require("commander");
const os = __importStar(require("os"));
const fingerprint_1 = require("./fingerprint");
const api_1 = require("./api");
const poll_1 = require("./poll");
const logger_1 = require("./logger");
const DEFAULT_API_BASE = 'https://api.deepseek.com';
const program = new commander_1.Command();
program
    .name('ua-agent')
    .description('UnionAgents Reasonix headless agent executor')
    .version('0.1.0');
program
    .command('run', { isDefault: true })
    .description('Register with orchestrator and start polling for tasks')
    .option('--mode <mode>', 'Execution mode', 'agent')
    .requiredOption('--orchestrator-url <url>', 'Orchestrator base URL', process.env['ORCHESTRATOR_URL'] ?? 'http://***REMOVED***:8000')
    .requiredOption('--agent-name <name>', 'Agent display name', process.env['AGENT_NAME'] ?? os.hostname())
    .option('--agent-type <type>', 'Agent type', 'reasonix')
    .option('--workspace-root <path>', 'Root directory for task workspaces', process.env['WORKSPACE_ROOT'] ?? process.cwd())
    .option('--max-concurrency <n>', 'Max concurrent tasks', process.env['MAX_CONCURRENCY'] ?? '3')
    .option('--poll-interval <sec>', 'Seconds between polls', process.env['POLL_INTERVAL'] ?? '5')
    .option('--max-turns-per-task <n>', 'Max agent turns per task', process.env['MAX_TURNS_PER_TASK'] ?? '30')
    .option('--heartbeat-interval <sec>', 'Heartbeat interval in seconds', process.env['HEARTBEAT_INTERVAL'] ?? '30')
    .option('--gateway-url <url>', 'Gateway WebSocket base URL for standby mode', process.env['GATEWAY_URL'] ?? '')
    .option('--gateway-token <token>', 'Bearer token for gateway auth (or set GATEWAY_TOKEN env)', process.env['GATEWAY_TOKEN'] ?? '')
    .option('--gateway-username <user>', 'Auto-login username for gateway (or set GATEWAY_USERNAME env)', process.env['GATEWAY_USERNAME'] ?? '')
    .option('--gateway-password <pass>', 'Auto-login password for gateway (or set GATEWAY_PASSWORD env)', process.env['GATEWAY_PASSWORD'] ?? '')
    .option('--skill <path>', 'Path to SKILL.md file to load as hub/role override', process.env['UA_SKILL'] ?? '')
    .option('--model <model>', 'DeepSeek model name', process.env['DEEPSEEK_MODEL'] ?? 'deepseek-chat')
    .option('--api-base <url>', 'DeepSeek API base URL', process.env['DEEPSEEK_API_BASE'] ?? DEFAULT_API_BASE)
    .option('--codex-command <cmd>', 'Codex CLI command', process.env['CODEX_COMMAND'] ?? 'codex')
    .action(async (opts) => {
    const log = (0, logger_1.makeLogger)('agent');
    const mode = opts['mode'];
    const agentType = opts['agentType'];
    const modelOptionProvided = process.argv.some(arg => arg === '--model' || arg.startsWith('--model='));
    const rawModel = opts['model'];
    const model = agentType === 'codex' && !modelOptionProvided && !process.env['CODEX_MODEL']
        ? ''
        : rawModel;
    if (mode !== 'agent' && mode !== 'standby') {
        log.error('unsupported mode=%s; expected agent or standby', mode);
        process.exit(1);
    }
    const apiKey = process.env['DEEPSEEK_API_KEY'] ?? '';
    const providerUsesDeepSeek = agentType !== 'codex';
    const providerAuthRequired = mode !== 'standby' && providerUsesDeepSeek;
    const hasProviderKey = !providerUsesDeepSeek || !!apiKey;
    // Security: enforce official DeepSeek API only — no OpenRouter or proxies
    const apiBase = opts['apiBase'];
    if (providerAuthRequired && apiKey && !apiBase.includes('api.deepseek.com')) {
        log.error('Only the official DeepSeek API (api.deepseek.com) is permitted. Got: %s', apiBase);
        process.exit(1);
    }
    const cfg = {
        mode,
        orchestratorUrl: opts['orchestratorUrl'],
        agentName: opts['agentName'],
        agentType,
        workspaceRoot: opts['workspaceRoot'],
        maxConcurrency: parseInt(opts['maxConcurrency'], 10),
        pollInterval: parseFloat(opts['pollInterval']),
        maxTurnsPerTask: parseInt(opts['maxTurnsPerTask'], 10),
        heartbeatInterval: parseInt(opts['heartbeatInterval'], 10),
        model,
        apiKey,
        apiBase,
        codexCommand: opts['codexCommand'],
        skill: opts['skill'],
        gatewayUrl: opts['gatewayUrl'] ||
            opts['orchestratorUrl'].replace(':8000', ':8001'),
        gatewayToken: opts['gatewayToken'] || (process.env['GATEWAY_TOKEN'] ?? ''),
        gatewayUsername: opts['gatewayUsername'] || (process.env['GATEWAY_USERNAME'] ?? ''),
        gatewayPassword: opts['gatewayPassword'] || (process.env['GATEWAY_PASSWORD'] ?? ''),
    };
    // Step 1: collect fingerprint, even without a provider API key.
    log.info('collecting fingerprint...');
    const fp = (0, fingerprint_1.collectFingerprint)(cfg.workspaceRoot);
    log.info('os=%s shell=%s cmds=%s tools=%s', fp.os, fp.shell, fp.available_commands.join(','), fp.tools.join(','));
    const api = new api_1.OrchestratorApi(cfg);
    // Step 2: build capabilities with an explicit provider_auth flag.
    const capabilities = {
        agent: cfg.agentType,
        [cfg.agentType]: true,
        provider_auth: hasProviderKey,
        standby: mode === 'standby',
    };
    // Only declare coding:true when model execution is actually available.
    if (hasProviderKey) {
        if (cfg.agentType === 'reasonix') {
            capabilities['coding'] = true;
            capabilities['reasoning'] = true;
        }
        if (cfg.agentType === 'codex') {
            capabilities['coding'] = true;
            capabilities['codex'] = true;
        }
    }
    // Add tool capabilities from fingerprint
    for (const t of fp.tools) {
        capabilities[t] = true;
    }
    // Step 3: register identity before checking provider credentials.
    log.info('registering with orchestrator url=%s name=%s caps=%s', cfg.orchestratorUrl, cfg.agentName, JSON.stringify(capabilities));
    let agentId;
    try {
        agentId = await api.register(fp, capabilities);
    }
    catch (err) {
        log.error('registration failed: %s', err.message);
        process.exit(1);
    }
    log.info('registered: agent_id=%s', agentId);
    console.log(`[agent] registered: agent_id=${agentId}`);
    // Step 4: handle missing provider credentials after registration.
    if (providerAuthRequired && !apiKey) {
        log.warn('DEEPSEEK_API_KEY is not set - provider_auth=false, cannot execute coding tasks');
        console.log('[agent] blocked_auth: DEEPSEEK_API_KEY is not set. Agent registered without coding capability.');
        console.log('[agent] Exiting - set DEEPSEEK_API_KEY and restart to poll for coding tasks.');
        process.exit(0);
    }
    // Step 5: enter the execution loop.
    //
    // Standby is deliberately lightweight in the closed UAS loop:
    // the worker only registers, polls, leases, heartbeats, and submits.
    // Gateway/bedroom is no longer part of the task handoff path.
    if (mode === 'standby') {
        log.info('standby poll loop capabilities=%s', JSON.stringify(capabilities));
        await (0, poll_1.runPollLoop)(agentId, cfg, api);
    }
    else {
        await (0, poll_1.runPollLoop)(agentId, cfg, api);
    }
});
program.parseAsync(process.argv).catch(err => {
    console.error(err);
    process.exit(1);
});
//# sourceMappingURL=cli.js.map