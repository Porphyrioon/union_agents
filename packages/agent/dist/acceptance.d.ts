import { ToolExecutor } from './toolexec';
import type { Logger } from './logger';
export type AcceptanceResult = 'pass' | 'fail' | 'needs_review';
export interface AcceptanceCheck {
    type: 'command' | 'file_exists' | 'manual';
    command?: string | string[];
    cwd?: string;
    expected_exit_code?: number;
    timeout_seconds?: number;
    paths?: string[];
    mode?: 'all' | 'any';
}
/**
 * Run the acceptance check using the ToolExecutor so all commands stay within
 * the workspace jail and inherit the same env isolation as agent tool calls.
 */
export declare function runAcceptanceCheck(check: AcceptanceCheck | null | undefined, workspaceRoot: string, executor: ToolExecutor, log: Logger): Promise<AcceptanceResult>;
