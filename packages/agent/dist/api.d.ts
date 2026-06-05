import { AgentConfig } from './config';
export interface Task {
    id: string;
    title: string;
    task_type: string;
    status: string;
    attempt_no: number;
    payload: Record<string, unknown>;
    acceptance_check: Record<string, unknown> | null;
    dependencies: string[];
    priority: number;
    required_capabilities: Record<string, unknown> | string[] | null;
}
export declare class OrchestratorApi {
    private cfg;
    constructor(cfg: AgentConfig);
    private url;
    private post;
    register(fingerprint: Record<string, unknown>, capabilities?: Record<string, unknown>): Promise<string>;
    poll(agentId: string): Promise<Task | null>;
    heartbeat(taskId: string, agentId: string): Promise<void>;
    agentHeartbeat(agentId: string): Promise<void>;
    complete(taskId: string, agentId: string, summary: string, artifactUris: string[], acceptanceResult: string): Promise<void>;
    createArtifact(taskId: string, artifactType: 'patch' | 'log' | 'test_result' | 'screenshot' | 'report' | 'workspace_snapshot' | 'other', uri: string, metadata?: Record<string, unknown>): Promise<string>;
    fail(taskId: string, agentId: string, errorType: string, errorMessage: string, blockedUntil?: string): Promise<void>;
}
