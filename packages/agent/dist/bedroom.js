"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runBedroomLoop = runBedroomLoop;
const ws_1 = __importDefault(require("ws"));
const logger_1 = require("./logger");
const conference_1 = require("./conference");
const session_1 = require("./session");
const codex_session_1 = require("./codex-session");
const claude_code_session_1 = require("./claude-code-session");
async function fetchGatewayToken(cfg, log) {
    const loginUrl = cfg.gatewayUrl.replace(/^ws/, 'http').replace(/\/$/, '') + '/auth/login';
    log.info('auto-login gateway url=%s user=%s', loginUrl, cfg.gatewayUsername);
    const body = JSON.stringify({ username: cfg.gatewayUsername, password: cfg.gatewayPassword });
    const resp = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
    });
    if (!resp.ok) {
        throw new Error(`gateway login failed: HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const token = data['token'];
    if (!token)
        throw new Error('gateway login: no token in response');
    log.info('gateway token acquired (len=%d)', token.length);
    return token;
}
async function runBedroomLoop(agentId, capabilities, cfg, api) {
    const log = (0, logger_1.makeLogger)('bedroom');
    let stopping = false;
    process.once('SIGINT', () => { stopping = true; });
    process.once('SIGTERM', () => { stopping = true; });
    // Auto-login: if credentials provided but no token yet, fetch one
    if (!cfg.gatewayToken && cfg.gatewayUsername && cfg.gatewayPassword) {
        cfg.gatewayToken = await fetchGatewayToken(cfg, log);
    }
    // Derive bedroom WS URL: replace http(s) with ws(s), connect to /ws/agents/{id}
    const base = cfg.gatewayUrl.replace(/^http/, 'ws');
    const tokenSuffix = cfg.gatewayToken ? `?token=${encodeURIComponent(cfg.gatewayToken)}` : '';
    const wsUrl = `${base}/ws/agents/${agentId}${tokenSuffix}`;
    log.info('standby mode agent_id=%s ws=%s', agentId, wsUrl);
    while (!stopping) {
        try {
            await connectBedroom(wsUrl, agentId, capabilities, cfg, api, log, () => stopping);
        }
        catch (err) {
            if (stopping)
                break;
            log.warn('bedroom disconnected: %s — reconnecting in 5s', err.message);
            await sleep(5000);
        }
    }
    log.info('bedroom loop stopped');
}
async function connectBedroom(wsUrl, agentId, capabilities, cfg, api, log, isStopping) {
    return new Promise((resolve, reject) => {
        const ws = new ws_1.default(wsUrl);
        let status = 'online_idle';
        let pingTimer = null;
        let heartbeatTimer = null;
        const cleanup = (err) => {
            if (pingTimer)
                clearInterval(pingTimer);
            if (heartbeatTimer)
                clearInterval(heartbeatTimer);
            try {
                ws.terminate();
            }
            catch { /* ignore */ }
            if (err)
                reject(err);
            else
                resolve();
        };
        ws.on('open', () => {
            log.info('bedroom ws connected');
            ws.send(JSON.stringify({
                type: 'identify',
                agent_id: agentId,
                agent_name: cfg.agentName,
                agent_type: cfg.agentType,
                capabilities,
                status: 'online_idle',
            }));
        });
        ws.on('message', (data) => {
            let msg;
            try {
                msg = JSON.parse(data.toString());
            }
            catch {
                return;
            }
            switch (msg['type']) {
                case 'gateway_ready':
                    log.info('gateway ready - standing by (heartbeat every %ss)', cfg.heartbeatInterval);
                    void api.agentHeartbeat(agentId).catch(err => {
                        log.warn('agent heartbeat failed: %s', err.message);
                    });
                    heartbeatTimer = setInterval(() => {
                        void api.agentHeartbeat(agentId).catch(err => {
                            log.warn('agent heartbeat failed: %s', err.message);
                        });
                    }, cfg.heartbeatInterval * 1000);
                    pingTimer = setInterval(() => {
                        if (ws.readyState === ws_1.default.OPEN) {
                            ws.send(JSON.stringify({ type: 'ping' }));
                        }
                    }, 30_000);
                    break;
                case 'pong':
                    break;
                case 'session_invite': {
                    const invite = msg;
                    log.info('session_invite session_id=%s role=%s goal=%s', invite.session_id, invite.role, (invite.goal ?? '').slice(0, 60));
                    if (status !== 'online_idle') {
                        log.warn('busy (status=%s) — declining session_id=%s', status, invite.session_id);
                        ws.send(JSON.stringify({
                            type: 'session_decline',
                            session_id: invite.session_id,
                            agent_id: agentId,
                            reason: 'busy',
                        }));
                        break;
                    }
                    // Capability check (Gateway already filters, this is a safety net)
                    const required = (invite.required_capabilities ?? {});
                    if (!matchCapabilities(capabilities, required)) {
                        log.warn('capability_mismatch — declining session_id=%s', invite.session_id);
                        ws.send(JSON.stringify({
                            type: 'session_decline',
                            session_id: invite.session_id,
                            agent_id: agentId,
                            reason: 'capability_mismatch',
                        }));
                        break;
                    }
                    // Accept
                    status = 'summoned';
                    ws.send(JSON.stringify({
                        type: 'session_join',
                        session_id: invite.session_id,
                        agent_id: agentId,
                        agent_name: cfg.agentName,
                        role: invite.role,
                    }));
                    status = 'in_session_idle';
                    // Resolve conference_url to absolute WS URL if Gateway sent a relative path
                    const gatewayBase = cfg.gatewayUrl.replace(/^http/, 'ws').replace(/\/$/, '');
                    const conferenceUrl = invite.conference_url.startsWith('/')
                        ? `${gatewayBase}${invite.conference_url}`
                        : invite.conference_url;
                    const resolvedInvite = { ...invite, conference_url: conferenceUrl };
                    // Run conference room async — block further invites until done
                    void (async () => {
                        try {
                            await (0, conference_1.runConferenceRoom)(resolvedInvite, agentId, cfg, api, log);
                        }
                        catch (err) {
                            log.error('conference error: %s', err.message);
                        }
                        finally {
                            status = 'online_idle';
                            log.info('returned to bedroom online_idle');
                            // Use session_leave (handled by Gateway) to reset agent status
                            if (ws.readyState === ws_1.default.OPEN) {
                                ws.send(JSON.stringify({
                                    type: 'session_leave',
                                    session_id: invite.session_id,
                                    agent_id: agentId,
                                }));
                            }
                        }
                    })();
                    break;
                }
                case 'task_assigned': {
                    const taskTitle = msg['task'] && msg['task']['title']
                        ? String(msg['task']['title'])
                        : (msg['title'] || msg['task_id'] || '(unknown)');
                    log.info('task_assigned notification: %s (status=%s)', String(taskTitle), status);
                    if (ws.readyState === ws_1.default.OPEN) {
                        ws.send(JSON.stringify({
                            type: 'task_received',
                            agent_id: agentId,
                            task_id: msg['task_id'] || (msg['task']?.['id']),
                            status: 'acknowledged',
                        }));
                    }
                    if (status !== 'online_idle') {
                        log.warn('busy (status=%s) — skipping task_assigned poll', status);
                        break;
                    }
                    status = 'running';
                    void (async () => {
                        try {
                            const task = await api.poll(agentId);
                            if (!task) {
                                log.info('task_assigned: poll empty (race lost or no matching task)');
                                return;
                            }
                            log.info('leased task_id=%s title=%s', task.id, task.title);
                            if (cfg.agentType === 'codex') {
                                await (0, codex_session_1.codexAgentSession)(task, agentId, cfg, api);
                            }
                            else if (cfg.agentType === 'claude_code') {
                                await (0, claude_code_session_1.claudeCodeAgentSession)(task, agentId, cfg, api);
                            }
                            else {
                                await (0, session_1.agentSession)(task, agentId, cfg, api);
                            }
                        }
                        catch (err) {
                            log.error('task execution error: %s', err.message);
                        }
                        finally {
                            status = 'online_idle';
                            log.info('returned to online_idle after task');
                        }
                    })();
                    break;
                }
                default:
                    log.warn('bedroom: unknown msg type=%s', msg['type']);
            }
        });
        ws.on('error', (err) => {
            log.error('ws error: %s', err.message);
            cleanup(err);
        });
        ws.on('close', () => {
            if (pingTimer)
                clearInterval(pingTimer);
            if (heartbeatTimer)
                clearInterval(heartbeatTimer);
            if (isStopping())
                resolve();
            else
                reject(new Error('bedroom ws closed unexpectedly'));
        });
    });
}
function matchCapabilities(agentCaps, required) {
    for (const [k, v] of Object.entries(required)) {
        if (agentCaps[k] !== v)
            return false;
    }
    return true;
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
//# sourceMappingURL=bedroom.js.map