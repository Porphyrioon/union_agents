export interface Fingerprint {
    os: string;
    shell: string;
    python_version: string;
    available_commands: string[];
    tools: string[];
    workspace_root: string;
}
export declare function collectFingerprint(workspaceRoot: string): Fingerprint;
