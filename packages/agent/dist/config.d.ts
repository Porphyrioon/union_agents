export interface AgentConfig {
    mode: string;
    orchestratorUrl: string;
    agentName: string;
    agentType: string;
    workspaceRoot: string;
    maxConcurrency: number;
    pollInterval: number;
    maxTurnsPerTask: number;
    heartbeatInterval: number;
    model: string;
    apiKey: string;
    apiBase: string;
    codexCommand: string;
    skill: string;
    gatewayUrl: string;
    gatewayToken: string;
    gatewayUsername: string;
    gatewayPassword: string;
}
