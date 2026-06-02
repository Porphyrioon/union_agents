export interface Task {
    id: string;
    title: string;
    task_type: string;
    status: string;
    payload: Record<string, unknown>;
    dependencies: string[];
    priority: number;
    required_capabilities: Record<string, unknown> | string[] | null;
}
export declare class OrchestratorApi {
    private readonly baseUrl;
    constructor(baseUrl: string);
    private url;
    private post;
    register(agentName: string): Promise<string>;
    poll(agentId: string): Promise<Task | null>;
    heartbeat(taskId: string, agentId: string): Promise<void>;
    complete(taskId: string, agentId: string, summary: string, artifacts: string[]): Promise<void>;
    fail(taskId: string, agentId: string, errorType: string, errorMessage: string): Promise<void>;
}
