"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createAdapter = createAdapter;
const claude_code_1 = require("./claude-code");
const codex_1 = require("./codex");
const reasonix_1 = require("./reasonix");
function createAdapter(type, sessionId, agentId) {
    switch (type) {
        case "claude-code": return (0, claude_code_1.createClaudeCodeAdapter)(sessionId, agentId);
        case "codex": return (0, codex_1.createCodexAdapter)(sessionId, agentId);
        case "reasonix": return (0, reasonix_1.createReasonixAdapter)(sessionId, agentId);
    }
}
//# sourceMappingURL=index.js.map