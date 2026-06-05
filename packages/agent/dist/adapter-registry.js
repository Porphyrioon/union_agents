"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdapter = getAdapter;
const session_1 = require("./session");
const codex_session_1 = require("./codex-session");
const claude_code_session_1 = require("./claude-code-session");
// Primary key: agentType. Extended key: "agentType:taskType" for type-specific overrides.
const REGISTRY = {
    claude_code: claude_code_session_1.claudeCodeAgentSession,
    codex: codex_session_1.codexAgentSession,
    // Future: 'claude_code:document_analysis': lightweightSession,
};
function getAdapter(agentType, taskType) {
    if (taskType) {
        const specific = REGISTRY[`${agentType}:${taskType}`];
        if (specific)
            return specific;
    }
    return REGISTRY[agentType] ?? session_1.agentSession;
}
//# sourceMappingURL=adapter-registry.js.map