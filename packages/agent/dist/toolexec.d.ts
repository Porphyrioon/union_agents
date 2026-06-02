import { ToolName } from './tools';
import type { Logger } from './logger';
export type ToolArgs = Record<string, unknown>;
export type ToolResult = {
    output: string;
    error?: string;
};
export declare class ToolExecutor {
    private readonly workspaceRoot;
    private readonly taskId;
    private readonly orchestratorUrl;
    private readonly log;
    constructor(workspaceRoot: string, taskId: string, orchestratorUrl: string, log: Logger);
    execute(name: ToolName, args: ToolArgs): Promise<ToolResult>;
    private resolve;
    private readFile;
    private writeFile;
    private editFile;
    private deleteFile;
    private listDir;
    private runCommand;
    private searchFiles;
    private createDir;
}
