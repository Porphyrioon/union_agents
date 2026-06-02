"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrchestratorApi = void 0;
class OrchestratorApi {
    baseUrl;
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
    }
    url(path) {
        return `${this.baseUrl.replace(/\/$/, '')}${path}`;
    }
    async post(path, body) {
        const res = await fetch(this.url(path), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(30_000),
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw new Error(`POST ${path} → ${res.status}: ${text}`);
        }
        const text = await res.text();
        return text ? JSON.parse(text) : {};
    }
    async register(agentName) {
        const body = {
            name: agentName,
            agent_type: 'claude_code',
            host_id: agentName,
            model_policy: 'claude-subscription',
            max_concurrency: 1,
            network_capabilities: ['outbound-http'],
            capabilities: { agent: 'claude', claude: true, coding: true, review: true },
        };
        const res = await this.post('/agents/register', body);
        return res.agent_id;
    }
    async poll(agentId) {
        const res = await this.post('/tasks/poll', { agent_id: agentId });
        return res.task ?? null;
    }
    async heartbeat(taskId, agentId) {
        await this.post(`/tasks/${taskId}/heartbeat`, { agent_id: agentId });
    }
    async complete(taskId, agentId, summary, artifacts) {
        await this.post(`/tasks/${taskId}/complete`, {
            agent_id: agentId,
            summary,
            artifact_uris: artifacts,
            acceptance_result: 'pass',
        });
    }
    async fail(taskId, agentId, errorType, errorMessage) {
        await this.post(`/tasks/${taskId}/fail`, {
            agent_id: agentId,
            error_type: errorType,
            error_message: errorMessage,
        });
    }
}
exports.OrchestratorApi = OrchestratorApi;
//# sourceMappingURL=api.js.map