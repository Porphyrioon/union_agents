"use strict";
// Claude Code CLI adapter — P3-A2
// Parses `claude --output-format stream-json` line-by-line output
// into unified AgentStreamEvent (P3-0 §3.2).
Object.defineProperty(exports, "__esModule", { value: true });
exports.createClaudeCodeAdapter = createClaudeCodeAdapter;
const crypto_1 = require("crypto");
function mkEvent(sessionId, agentId, type, payload) {
    return {
        session_id: sessionId,
        msg_id: (0, crypto_1.randomUUID)(),
        agent_id: agentId,
        type,
        payload,
        timestamp: new Date().toISOString(),
    };
}
function createClaudeCodeAdapter(sessionId, agentId) {
    let startMs = Date.now();
    return {
        adapt(rawLine) {
            const line = rawLine.trimEnd();
            if (!line)
                return [];
            let obj;
            try {
                obj = JSON.parse(line);
            }
            catch {
                // Non-JSON line — emit as raw text
                return [mkEvent(sessionId, agentId, "text", { content: line })];
            }
            const events = [];
            const type = obj["type"];
            if (type === "stream_event") {
                const ev = (obj["event"] ?? {});
                const evType = ev["type"];
                if (evType === "message_start") {
                    startMs = Date.now();
                    const model = (ev["message"] ?? {})["model"] ?? "claude";
                    events.push(mkEvent(sessionId, agentId, "init", {
                        agent_name: "cc",
                        agent_type: "claude-code",
                        tools: [],
                        model,
                    }));
                }
                else if (evType === "content_block_delta") {
                    const delta = (ev["delta"] ?? {});
                    if (delta["type"] === "text_delta") {
                        events.push(mkEvent(sessionId, agentId, "text", { content: delta["text"] ?? "" }));
                    }
                    else if (delta["type"] === "thinking_delta") {
                        events.push(mkEvent(sessionId, agentId, "thinking", { content: delta["thinking"] ?? "" }));
                    }
                }
                else if (evType === "tool_use") {
                    events.push(mkEvent(sessionId, agentId, "tool_use", {
                        tool_id: ev["id"] ?? "",
                        tool_name: ev["name"] ?? "",
                        input: (ev["input"] ?? {}),
                    }));
                }
                else if (evType === "tool_result") {
                    events.push(mkEvent(sessionId, agentId, "tool_result", {
                        tool_id: ev["tool_use_id"] ?? "",
                        content: String(ev["content"] ?? ""),
                    }));
                }
            }
            else if (type === "result") {
                const usage = (obj["usage"] ?? {});
                events.push(mkEvent(sessionId, agentId, "done", {
                    usage: {
                        input_tokens: Number(usage["input_tokens"] ?? 0),
                        output_tokens: Number(usage["output_tokens"] ?? 0),
                    },
                    duration_ms: Date.now() - startMs,
                }));
            }
            else if (type === "error") {
                events.push(mkEvent(sessionId, agentId, "error", {
                    message: String(obj["error"] ?? obj["message"] ?? line),
                    recoverable: false,
                }));
            }
            return events;
        },
        flush() {
            return [];
        },
    };
}
//# sourceMappingURL=claude-code.js.map