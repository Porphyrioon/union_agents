"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runPollLoop = runPollLoop;
const session_1 = require("./session");
const codex_session_1 = require("./codex-session");
const logger_1 = require("./logger");
class Semaphore {
    queue = [];
    count;
    constructor(max) { this.count = max; }
    async acquire() {
        if (this.count > 0) {
            this.count--;
            return;
        }
        await new Promise(resolve => this.queue.push(resolve));
    }
    release() {
        const next = this.queue.shift();
        if (next) {
            next();
        }
        else {
            this.count++;
        }
    }
}
async function runPollLoop(agentId, cfg, api) {
    const log = (0, logger_1.makeLogger)('poll');
    const sem = new Semaphore(cfg.maxConcurrency);
    log.info('poll loop started agent_id=%s max_concurrency=%d poll_interval=%ds', agentId, cfg.maxConcurrency, cfg.pollInterval);
    let stopping = false;
    const stop = () => { stopping = true; };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    const agentHeartbeat = setInterval(() => {
        void api.agentHeartbeat(agentId).catch(err => {
            log.warn('agent heartbeat failed agent_id=%s: %s', agentId, err.message);
        });
    }, cfg.heartbeatInterval * 1000);
    void api.agentHeartbeat(agentId).catch(err => {
        log.warn('initial agent heartbeat failed agent_id=%s: %s', agentId, err.message);
    });
    while (!stopping) {
        let task = null;
        try {
            task = await api.poll(agentId);
        }
        catch (err) {
            log.error('poll error: %s', err.message);
            await sleep(cfg.pollInterval * 1000);
            continue;
        }
        if (!task) {
            log.info('waiting for tasks...');
            await sleep(cfg.pollInterval * 1000);
            continue;
        }
        log.info('leased task task_id=%s title=%s', task.id, task.title);
        await sem.acquire();
        void (async () => {
            try {
                if (cfg.agentType === 'codex') {
                    await (0, codex_session_1.codexAgentSession)(task, agentId, cfg, api);
                }
                else {
                    await (0, session_1.agentSession)(task, agentId, cfg, api);
                }
            }
            catch (err) {
                log.error('session uncaught task_id=%s: %s', task.id, err.message);
            }
            finally {
                sem.release();
            }
        })();
    }
    clearInterval(agentHeartbeat);
    log.info('draining active sessions...');
    for (let i = 0; i < cfg.maxConcurrency; i++)
        await sem.acquire();
    log.info('poll loop stopped');
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
//# sourceMappingURL=poll.js.map