// Package agent defines the Agent Binding Contract — the layer that maps
// agent_type strings to concrete runtimes (Reasonix, Claude Code, Hermes, etc.)
// with a schema, binary verification, and a health-check (doctor) step.
//
// Design mirrors Lark CLI's config → bind → doctor → consume pattern:
//   - config:  RuntimeSchema defines the CLI's command, args, env, timeout.
//   - bind:    LookupRuntime maps agent_type → schema + verifies the binary is on PATH.
//   - doctor:  RuntimeSchema.Doctor() runs the runtime's self-check.
//   - consume: The daemon uses the resolved schema to invoke the CLI subprocess.
//
// Unknown agent_type values return a structured error — there is no silent
// fallback to "claude run".  generic and shell are NOT valid runtimes.
package agent

import (
	"fmt"
	"os/exec"
	"strings"
	"time"
)

// RuntimeSchema defines how to invoke a specific agent runtime.
type RuntimeSchema struct {
	Type        string            // agent_type key (e.g. "reasonix", "claude_code", "hermes")
	Exe         string            // binary name (empty for remote/non-CLI runtimes)
	ArgTemplate []string          // args; the placeholder "{prompt}" is replaced
	Env         map[string]string // extra env vars injected into the subprocess
	Timeout     time.Duration     // execution timeout
	DoctorCmd   string            // CLI to run for the health check (empty = none)
	DoctorArgs  []string
	RemoteURL   string            // HTTP endpoint for remote runtimes (empty = local CLI)

	// ChatPromptWrapper wraps raw chat text into a prompt suitable for the coding agent.
	// Without this, coding agents output tool calls, auth flows, and session init logs
	// as "chat replies" — which is how Feishu QR codes ended up in OB.
	// The wrapper MUST tell the agent: concise reply only, no tool output, no auth.
	ChatPromptWrapper string // {text} placeholder is replaced with the raw chat message
}

// BindingResult is the outcome of LookupRuntime.
type BindingResult struct {
	OK      bool          // true if the runtime is known and its binary is available
	Runtime RuntimeSchema // the resolved schema (zero-value when !OK)
	ExePath string        // absolute path to the binary (empty for remote runtimes)
	Err     string        // human-readable error when !OK
}

// knownRuntimes is the registry of officially supported agent runtimes.
// generic and shell are deliberately excluded — they are not AI Agents.
//
// ChatPromptWrapper is CRITICAL: without it, coding agents dump tool calls,
// auth flows, and session init logs as "chat replies" into the OB window.
var knownRuntimes = map[string]RuntimeSchema{
	"reasonix": {
		Type:        "reasonix",
		Exe:         "reasonix",
		ArgTemplate: []string{"run", "{prompt}"},
		Timeout:     120 * time.Second,
		DoctorCmd:   "reasonix",
		DoctorArgs:  []string{"--version"},
		ChatPromptWrapper: "【OB 聊天模式】你正在 Omima Beside 中与用户实时对话。用户消息：" + "{text}" + "\n\n要求：只用自然语言简洁回复（≤200字）。禁止输出工具调用、初始化日志、认证流程、二维码。直接回答即可。",
	},
	"claude_code": {
		Type:        "claude_code",
		Exe:         "claude",
		ArgTemplate: []string{"run", "{prompt}"},
		Timeout:     120 * time.Second,
		DoctorCmd:   "claude",
		DoctorArgs:  []string{"--version"},
		ChatPromptWrapper: "【OB Chat Mode】You are chatting with a user in Omima Beside. User message: " + "{text}" + "\n\nReply concisely in natural language (≤200 words). Do NOT output tool calls, init logs, auth flows, or QR codes. Just answer directly.",
	},
	"codex": {
		Type:        "codex",
		Exe:         "code",
		ArgTemplate: []string{"run", "{prompt}"},
		Timeout:     120 * time.Second,
		DoctorCmd:   "code",
		DoctorArgs:  []string{"--version"},
		ChatPromptWrapper: "【OB Chat Mode】You are chatting with a user in Omima Beside. User message: " + "{text}" + "\n\nReply concisely in natural language (≤200 words). Do NOT output tool calls, init logs, auth flows, or QR codes. Just answer directly.",
	},
	"opencode": {
		Type:        "opencode",
		Exe:         "opencode",
		ArgTemplate: []string{"run", "{prompt}"},
		Timeout:     120 * time.Second,
		DoctorCmd:   "opencode",
		DoctorArgs:  []string{"--version"},
		ChatPromptWrapper: "【OB Chat Mode】You are chatting with a user in Omima Beside. User message: " + "{text}" + "\n\nReply concisely in natural language (≤200 words). Do NOT output tool calls, init logs, auth flows, or QR codes. Just answer directly.",
	},
	"hermes": {
		Type:       "hermes",
		Exe:        "", // remote agent — no local CLI (daemon handles WS/Gateway directly)
		Timeout:    120 * time.Second,
		DoctorCmd:  "curl",
		DoctorArgs: []string{"-sf", "http://***REMOVED***:8000/health"},
		RemoteURL:  "", // cleared — hermes IS the daemon, no remote forwarding (was loop: daemon→POST→WS→daemon)
	},
}

// LookupRuntime resolves an agent_type to its RuntimeSchema and verifies the
// binary (if one is declared) exists on PATH.  Returns a structured
// BindingResult — callers must check .OK before using the runtime.
func LookupRuntime(agentType string) BindingResult {
	rt, ok := knownRuntimes[agentType]
	if !ok {
		return BindingResult{
			OK:  false,
			Err: fmt.Sprintf("unknown agent_type %q — must be one of: %s", agentType, knownTypeList()),
		}
	}

	// Remote runtimes (empty Exe) skip the local binary check.
	if rt.Exe != "" {
		path, err := exec.LookPath(rt.Exe)
		if err != nil {
			return BindingResult{
				OK:      false,
				Runtime: rt,
				Err:     fmt.Sprintf("binary %q not found on PATH — install it or check agent_type", rt.Exe),
			}
		}
		rt.Exe = path // store the resolved absolute path
	}

	return BindingResult{OK: true, Runtime: rt, ExePath: rt.Exe}
}

// Doctor runs the runtime's health-check command (e.g. --version).
// Returns nil if the check passes or no check is defined.
func (r RuntimeSchema) Doctor() error {
	if r.DoctorCmd == "" {
		return nil
	}
	cmd := exec.Command(r.DoctorCmd, r.DoctorArgs...)
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("doctor check failed for %s (%s %s): %w",
			r.Type, r.DoctorCmd, strings.Join(r.DoctorArgs, " "), err)
	}
	return nil
}

// BuildArgs substitutes the {prompt} placeholder in the ArgTemplate.
func (r RuntimeSchema) BuildArgs(prompt string) []string {
	args := make([]string, len(r.ArgTemplate))
	for i, a := range r.ArgTemplate {
		args[i] = strings.ReplaceAll(a, "{prompt}", prompt)
	}
	return args
}

// WrapChatPrompt wraps raw chat text for coding agents so they reply concisely
// instead of dumping tool calls, auth flows, and session init logs into OB.
func (r RuntimeSchema) WrapChatPrompt(rawText string) string {
	if r.ChatPromptWrapper == "" {
		return rawText
	}
	return strings.ReplaceAll(r.ChatPromptWrapper, "{text}", rawText)
}

func knownTypeList() string {
	keys := make([]string, 0, len(knownRuntimes))
	for k := range knownRuntimes {
		keys = append(keys, k)
	}
	return strings.Join(keys, ", ")
}
