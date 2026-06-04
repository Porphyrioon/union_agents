"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runSession = runSession;
const child_process_1 = require("child_process");
async function runSession(task, agentId, api, heartbeatSec, timeoutSec) {
    const tag = `[cc-agent:${task.id.slice(0, 8)}]`;
    console.log(`${tag} start title="${task.title}"`);
    let hbActive = true;
    const hbTimer = setInterval(async () => {
        if (!hbActive)
            return;
        try {
            await api.heartbeat(task.id, agentId);
        }
        catch { /* ignore */ }
    }, heartbeatSec * 1000);
    const stopHeartbeat = () => { hbActive = false; clearInterval(hbTimer); };
    try {
        const prompt = buildPrompt(task);
        const { summary, artifacts } = await executeWithClaude(prompt, timeoutSec, tag);
        await api.complete(task.id, agentId, summary, artifacts);
        console.log(`${tag} done summary="${summary.slice(0, 80)}"`);
    }
    catch (err) {
        const msg = err.message;
        console.error(`${tag} failed: ${msg}`);
        await api.fail(task.id, agentId, 'retryable', msg).catch(() => undefined);
    }
    finally {
        stopHeartbeat();
    }
}
function buildPrompt(task) {
    const instruction = (task.payload['instruction'] ??
        task.payload['description'] ??
        task.title);
    const files = task.payload['files'];
    if (files && Object.keys(files).length > 0) {
        const fileCtx = Object.entries(files)
            .map(([name, content]) => `=== ${name} ===\n${content}`)
            .join('\n\n');
        return `${fileCtx}\n\n---\n\n${instruction}`;
    }
    return instruction;
}
function executeWithClaude(prompt, timeoutSec, tag) {
    return new Promise((resolve, reject) => {
        const proc = (0, child_process_1.spawn)('claude', ['-p', prompt, '--output-format', 'stream-json', '--verbose'], {
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            proc.kill();
        }, timeoutSec * 1000);
        proc.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
        proc.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
        proc.on('close', (code) => {
            clearTimeout(timer);
            if (timedOut) {
                reject(new Error(`claude CLI timed out after ${timeoutSec}s`));
                return;
            }
            if (code !== 0) {
                const detail = (stderr.trim() || stdout.trim() || `claude exited with code ${code}`).slice(0, 2000);
                reject(new Error(detail));
                return;
            }
            const summary = extractSummary(stdout);
            console.log(`${tag} claude finished, extracted ${summary.length} chars`);
            resolve({ summary, artifacts: [] });
        });
        proc.on('error', (err) => {
            clearTimeout(timer);
            if (err.code === 'ENOENT') {
                reject(new Error('claude CLI not found in PATH — is Claude Code installed?'));
            }
            else {
                reject(err);
            }
        });
    });
}
function extractSummary(streamJsonOutput) {
    const texts = [];
    for (const line of streamJsonOutput.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        try {
            const obj = JSON.parse(trimmed);
            if (obj['type'] === 'result') {
                const r = obj['result'];
                if (typeof r === 'string' && r)
                    return r;
            }
            if (obj['type'] === 'stream_event') {
                const ev = obj['event'];
                if (ev?.['type'] === 'content_block_delta') {
                    const delta = ev['delta'];
                    if (delta?.['type'] === 'text_delta' && typeof delta['text'] === 'string') {
                        texts.push(delta['text']);
                    }
                }
            }
        }
        catch {
            // non-JSON line, skip
        }
    }
    return texts.join('').trim() || '(no output)';
}
//# sourceMappingURL=session.js.map