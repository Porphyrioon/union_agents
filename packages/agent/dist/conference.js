"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runConferenceRoom = runConferenceRoom;
const ws_1 = __importDefault(require("ws"));
const session_1 = require("./session");
const codex_session_1 = require("./codex-session");
const claude_code_session_1 = require("./claude-code-session");
async function runConferenceRoom(invite, agentId, cfg, api, log) {
    const { session_id, conference_url } = invite;
    const tokenSuffix = cfg.gatewayToken ? `?token=${encodeURIComponent(cfg.gatewayToken)}` : '';
    const wsUrl = conference_url.includes('?') ? conference_url : `${conference_url}${tokenSuffix}`;
    log.info('entering conference session_id=%s url=%s', session_id, wsUrl);
    return new Promise((resolve, reject) => {
        const ws = new ws_1.default(wsUrl);
        let closed = false;
        const finish = (err) => {
            if (closed)
                return;
            closed = true;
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
            log.info('conference ws connected session_id=%s', session_id);
            ws.send(JSON.stringify({
                type: 'session_join',
                session_id,
                agent_id: agentId,
                agent_name: cfg.agentName,
                role: invite.role,
            }));
        });
        let sessionContext = {};
        const sessionSend = (payload) => {
            if (!closed && ws.readyState === ws_1.default.OPEN) {
                ws.send(JSON.stringify({ session_id, agent_id: agentId, ...payload }));
            }
        };
        ws.on('message', (data) => {
            let msg;
            try {
                msg = JSON.parse(data.toString());
            }
            catch {
                return;
            }
            switch (msg['type']) {
                case 'session_ready':
                    log.info('conference ready session_id=%s — waiting for tasks', session_id);
                    break;
                case 'session_join':
                    log.info('agent joined: %s (role=%s)', msg['agent_name'] ?? msg['agent_id'], msg['role'] ?? 'participant');
                    break;
                case 'context_snapshot':
                    // Store session context — informs the agent of current state and decisions
                    sessionContext = msg;
                    log.info('context_snapshot goal=%s decisions=%d tasks=%d', String(msg['goal'] ?? '').slice(0, 60), Array.isArray(msg['decisions']) ? msg['decisions'].length : 0, Array.isArray(msg['tasks']) ? msg['tasks'].length : 0);
                    break;
                case 'session_message':
                    log.info('[hub→%s] %s: %s', cfg.agentName, msg['from'] ?? 'hub', String(msg['content'] ?? '').slice(0, 120));
                    break;
                case 'task_assigned': {
                    const assignedTaskId = msg['task_id'] || msg['task']?.title || 'task';
                    const inlineTask = msg['task'];
                    log.info('task_assigned task_id=%s inline=%s', assignedTaskId, inlineTask ? 'yes' : 'no');
                    void (async () => {
                        try {
                            // Try polling orchestrator first; fall back to inline task from message
                            const polled = await api.poll(agentId);
                            const task = polled || (inlineTask ? {
                                id: `gw-${crypto.randomUUID()}`,
                                title: inlineTask['title'] || inlineTask['description'] || assignedTaskId,
                                description: inlineTask['description'] || inlineTask['title'] || '',
                                task_type: inlineTask['task_type'] || 'feature-implementation',
                                status: 'running',
                                payload: {
                                    instruction: inlineTask['description'] || inlineTask['title'] || '',
                                    ...inlineTask,
                                },
                                acceptance_check: {},
                                required_capabilities: {},
                                dependencies: [],
                                priority: 100,
                                max_attempts: 1,
                                attempt_no: 1,
                                lease_owner: agentId,
                                created_by: 'gateway',
                            } : null);
                            if (polled) {
                                log.info('using orchestrator task: %s', polled.title);
                            }
                            else if (inlineTask) {
                                log.info('using inline task: %s', task?.title);
                            }
                            if (!task) {
                                log.warn('no task found (orchestrator poll returned null, no inline task)');
                                sessionSend({ type: 'blocker', reason: 'task_not_found' });
                                return;
                            }
                            log.info('executing task_id=%s title=%s', task.id, task.title);
                            sessionSend({
                                type: 'task_progress',
                                task_id: task.id,
                                status: 'running',
                                message: `Starting: ${task.title}`,
                            });
                            if (cfg.agentType === 'codex') {
                                await (0, codex_session_1.codexAgentSession)(task, agentId, cfg, api);
                            }
                            else if (cfg.agentType === 'claude_code') {
                                await (0, claude_code_session_1.claudeCodeAgentSession)(task, agentId, cfg, api);
                            }
                            else {
                                await (0, session_1.agentSession)(task, agentId, cfg, api, invite.stage);
                            }
                            sessionSend({
                                type: 'task_complete',
                                task_id: task.id,
                                summary: task.title,
                                artifacts: [],
                            });
                            log.info('task_id=%s done', task.id);
                        }
                        catch (err) {
                            log.error('task execution failed: %s', err.message);
                            sessionSend({ type: 'blocker', reason: err.message });
                        }
                    })();
                    break;
                }
                case 'session_done': {
                    const outcome = msg['outcome'] ?? 'unknown';
                    const summary = msg['summary'] ?? '';
                    log.info('session_done outcome=%s summary=%s', outcome, summary.slice(0, 80));
                    void sessionContext; // retain reference (used for future context-aware replies)
                    finish();
                    break;
                }
                default:
                    log.warn('conference: unknown msg type=%s', msg['type']);
            }
        });
        ws.on('error', (err) => {
            log.error('conference ws error: %s', err.message);
            finish(err);
        });
        ws.on('close', () => {
            log.info('conference ws closed session_id=%s', session_id);
            finish();
        });
    });
}
//# sourceMappingURL=conference.js.map