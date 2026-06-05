import { AgentConfig } from './config';
import { OrchestratorApi, Task } from './api';
export declare function claudeCodeAgentSession(task: Task, agentId: string, cfg: AgentConfig, api: OrchestratorApi): Promise<void>;
