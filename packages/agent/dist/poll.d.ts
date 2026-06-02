import { AgentConfig } from './config';
import { OrchestratorApi } from './api';
export declare function runPollLoop(agentId: string, cfg: AgentConfig, api: OrchestratorApi): Promise<void>;
