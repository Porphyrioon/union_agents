export interface AgentConfig {
  orchestratorUrl: string;
  agentName: string;
  agentType: string;
  workspaceRoot: string;
  maxConcurrency: number;
  pollInterval: number;        // seconds
  maxTurnsPerTask: number;
  heartbeatInterval: number;  // seconds
  model: string;
  apiKey: string;
  apiBase: string;
}
