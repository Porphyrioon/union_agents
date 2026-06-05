"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrchestratorApi = void 0;
class OrchestratorApi {
    cfg;
    constructor(cfg) {
        this.cfg = cfg;
    }
    url(path) {
        return `${this.cfg.orchestratorUrl.replace(/\/$/, '')}${path}`;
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
    async register(fingerprint, capabilities) {
        const agentType = this.cfg.agentType;
        const caps = capabilities ?? {
            agent: agentType,
            [agentType]: true,
            coding: true,
        };
        const body = {
            name: this.cfg.agentName,
            agent_type: this.cfg.agentType,
            host_id: this.cfg.agentName,
            model_policy: this.cfg.model,
            max_concurrency: this.cfg.maxConcurrency,
            network_capabilities: ['outbound-http'],
            capabilities: caps,
            ...fingerprint,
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
    async agentHeartbeat(agentId) {
        await this.post(`/agents/${agentId}/heartbeat`, {});
    }
    async complete(taskId, agentId, summary, artifactUris, acceptanceResult) {
        await this.post(`/tasks/${taskId}/complete`, {
            agent_id: agentId,
            summary,
            artifact_uris: artifactUris,
            acceptance_result: acceptanceResult,
        });
    }
    async createArtifact(taskId, artifactType, uri, metadata = {}) {
        const res = await this.post('/artifacts', {
            task_id: taskId,
            artifact_type: artifactType,
            uri,
            metadata,
        });
        return res.artifact_id;
    }
    async fail(taskId, agentId, errorType, errorMessage, blockedUntil) {
        await this.post(`/tasks/${taskId}/fail`, {
            agent_id: agentId,
            error_type: errorType,
            error_message: errorMessage,
            ...(blockedUntil ? { blocked_until: blockedUntil } : {}),
        });
    }
}
exports.OrchestratorApi = OrchestratorApi;
//# sourceMappingURL=api.js.map