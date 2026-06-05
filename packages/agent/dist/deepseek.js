"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DeepSeekClient = void 0;
exports.parseFinish = parseFinish;
exports.parseBlock = parseBlock;
const tools_1 = require("./tools");
class DeepSeekClient {
    cfg;
    apiBase;
    constructor(cfg) {
        this.cfg = cfg;
        // Always use official DeepSeek API — no OpenRouter or proxies
        this.apiBase = cfg.apiBase.replace(/\/$/, '');
    }
    async chat(messages) {
        const body = {
            model: this.cfg.model,
            messages,
            tools: tools_1.TOOL_DEFINITIONS,
            tool_choice: 'auto',
            temperature: 0.1,
            max_tokens: 8192,
        };
        const res = await fetch(`${this.apiBase}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${this.cfg.apiKey}`,
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(180_000),
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw new Error(`DeepSeek API error ${res.status}: ${text}`);
        }
        const data = await res.json();
        const choice = data.choices[0];
        if (!choice)
            throw new Error('DeepSeek returned empty choices');
        return { message: choice.message, finish_reason: choice.finish_reason };
    }
}
exports.DeepSeekClient = DeepSeekClient;
const FINISH_RE = /<<<FINISH>>>\s*\nsummary:\s*([\s\S]+?)(?:\nartifacts:\s*([\s\S]+?))?(?:\n<<<|$)/;
const BLOCK_RE = /<<<BLOCK>>>\s*\ntype:\s*(\S+)\s*\nmessage:\s*([\s\S]+?)(?:\nblocked_until:\s*(\S+))?(?:\n<<<|$)/;
function parseFinish(text) {
    const m = FINISH_RE.exec(text);
    if (!m)
        return null;
    const artifacts = (m[2] ?? '').split(',').map(s => s.trim()).filter(Boolean);
    return { summary: (m[1] ?? '').trim(), artifacts };
}
function parseBlock(text) {
    const m = BLOCK_RE.exec(text);
    if (!m)
        return null;
    return {
        type: (m[1] ?? 'blocked_env').trim(),
        message: (m[2] ?? '').trim(),
        blocked_until: m[3]?.trim(),
    };
}
//# sourceMappingURL=deepseek.js.map