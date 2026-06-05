import { OrchestratorApi, Task } from './api';
export declare function runSession(task: Task, agentId: string, api: OrchestratorApi, heartbeatSec: number, timeoutSec: number): Promise<void>;
