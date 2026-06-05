import { AgentConfig } from './config';
import { OrchestratorApi, Task } from './api';
type SessionFn = (task: Task, agentId: string, cfg: AgentConfig, api: OrchestratorApi) => Promise<void>;
export declare function getAdapter(agentType: string, taskType?: string): SessionFn;
export {};
