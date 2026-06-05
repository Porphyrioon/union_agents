export declare class SecurityError extends Error {
    constructor(msg: string);
}
/**
 * Verify that `requestedPath` resolves to within `workspaceJail`.
 * Throws SecurityError on path-traversal attempts.
 */
export declare function assertPathInJail(requestedPath: string, workspaceJail: string): string;
/**
 * Check command against high-risk pattern list.
 * Throws SecurityError if the command matches.
 */
export declare function assertCommandSafe(command: string): void;
/**
 * Build a sanitised environment for a child process.
 * Only exposes safe variables; strips API keys, DB URLs, secrets.
 */
export declare function buildSafeEnv(overrides: Record<string, string>): Record<string, string>;
