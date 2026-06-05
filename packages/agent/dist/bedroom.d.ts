import { AgentConfig } from './config';
import { OrchestratorApi } from './api';
export declare function runBedroomLoop(agentId: string, capabilities: Record<string, unknown>, cfg: AgentConfig, api: OrchestratorApi): Promise<void>;
