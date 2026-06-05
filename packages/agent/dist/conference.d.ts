import { AgentConfig } from './config';
import { OrchestratorApi } from './api';
import { makeLogger } from './logger';
export interface SessionInvite {
    type: 'session_invite';
    session_id: string;
    goal: string;
    role: string;
    stage?: string;
    stage_round?: number;
    max_rounds?: number;
    hub_agent_id?: string;
    conference_url: string;
    required_capabilities?: Record<string, unknown>;
    expires_at?: string;
}
export declare function runConferenceRoom(invite: SessionInvite, agentId: string, cfg: AgentConfig, api: OrchestratorApi, log: ReturnType<typeof makeLogger>): Promise<void>;
