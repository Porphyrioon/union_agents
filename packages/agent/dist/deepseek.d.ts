import { AgentConfig } from './config';
export interface Message {
    role: 'system' | 'user' | 'assistant' | 'tool';
    content: string | null;
    tool_calls?: ToolCall[];
    tool_call_id?: string;
    name?: string;
}
export interface ToolCall {
    id: string;
    type: 'function';
    function: {
        name: string;
        arguments: string;
    };
}
export interface ChatResponse {
    message: Message;
    finish_reason: string | null;
}
export declare class DeepSeekClient {
    private cfg;
    private readonly apiBase;
    constructor(cfg: AgentConfig);
    chat(messages: Message[]): Promise<ChatResponse>;
}
export interface FinishSignal {
    summary: string;
    artifacts: string[];
}
export interface BlockSignal {
    type: 'blocked_auth' | 'blocked_rate_limit' | 'blocked_env' | 'blocked_permission';
    message: string;
    blocked_until?: string;
}
export declare function parseFinish(text: string): FinishSignal | null;
export declare function parseBlock(text: string): BlockSignal | null;
