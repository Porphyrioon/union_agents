import { AgentConfig } from './config';
import { OrchestratorApi, Task } from './api';
export declare function agentSession(task: Task, agentId: string, cfg: AgentConfig, api: OrchestratorApi, stage?: string): Promise<void>;
