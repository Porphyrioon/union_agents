package main

import (
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

func cmdMemoryInject(args []string) {
	var tool string

	fs := flag.NewFlagSet("memory inject", flag.ExitOnError)
	fs.StringVar(&tool, "tool", "all", "target tool: all|claude|reasonix|codex|zcode")
	fs.Parse(args)

	home, _ := os.UserHomeDir()
	sharedCtx := filepath.Join(home, ".omima", "shared-ctx.md")

	// Ensure shared-ctx.md exists.
	if _, err := os.Stat(sharedCtx); os.IsNotExist(err) {
		// Trigger compile first.
		cmdMemoryCompile(nil)
	}

	pwd, _ := os.Getwd()

	tools := resolveTools(tool)

	for _, t := range tools {
		var cfgPath string
		switch t {
		case "claude":
			cfgPath = filepath.Join(pwd, "CLAUDE.md")
		case "reasonix":
			cfgPath = filepath.Join(pwd, "REASONIX.md")
		case "codex", "zcode":
			cfgPath = filepath.Join(pwd, "AGENTS.md")
		}

		if _, err := os.Stat(cfgPath); os.IsNotExist(err) {
			fmt.Printf("[skip] %s (file not found)\n", cfgPath)
			continue
		}

		if t == "claude" {
			injectClaude(cfgPath, sharedCtx)
		} else {
			injectSentinel(cfgPath, sharedCtx, t)
		}
	}
}

func resolveTools(tool string) []string {
	if tool == "all" {
		return []string{"claude", "reasonix", "codex", "zcode"}
	}
	return []string{tool}
}

// injectClaude handles @include injection for Claude Code.
// Claude Code supports @include syntax natively — it expands at startup.
func injectClaude(cfgPath, sharedCtx string) {
	data, err := os.ReadFile(cfgPath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "memory inject: read %s: %v\n", cfgPath, err)
		return
	}
	content := string(data)

	// If sentinel already exists, skip (lazy — Claude auto-expands @include).
	if strings.Contains(content, "omima-memory-inject: do not remove") {
		fmt.Printf("[skip] %s (already injected)\n", cfgPath)
		return
	}

	// Append @include directive.
	home, _ := os.UserHomeDir()
	relPath := filepath.Join(home, ".omima", "shared-ctx.md")
	// Use ~/ shorthand for portability in Claude.md.
	homeRel := "~" + strings.TrimPrefix(relPath, home)

	appended := content
	if !strings.HasSuffix(appended, "\n") {
		appended += "\n"
	}
	appended += "\n<!-- omima-memory-inject: do not remove -->\n@" + homeRel + "\n"

	if err := os.WriteFile(cfgPath, []byte(appended), 0644); err != nil {
		fmt.Fprintf(os.Stderr, "memory inject: write %s: %v\n", cfgPath, err)
		return
	}
	fmt.Printf("[injected] %s\n", cfgPath)
}

// injectSentinel handles embedded sentinel block for tools that don't
// support @include (Reasonix, Codex, Zcode).
func injectSentinel(cfgPath, sharedCtx, tool string) {
	data, err := os.ReadFile(cfgPath)
	if err != nil {
		fmt.Fprintf(os.Stderr, "memory inject: read %s: %v\n", cfgPath, err)
		return
	}
	content := string(data)

	// Read current shared-ctx content.
	ctxData, err := os.ReadFile(sharedCtx)
	if err != nil {
		fmt.Fprintf(os.Stderr, "memory inject: read shared-ctx: %v\n", err)
		return
	}
	ctxContent := string(ctxData)

	startMarker := "<!-- omima-memory-block-start -->"
	endMarker := "<!-- omima-memory-block-end -->"

	sentinelBlock := startMarker + "\n" + ctxContent + "\n" + endMarker

	if strings.Contains(content, startMarker) {
		// Already injected: update the block content.
		re := regexp.MustCompile(`(?s)` + regexp.QuoteMeta(startMarker) + `.*?` + regexp.QuoteMeta(endMarker))
		updated := re.ReplaceAllString(content, sentinelBlock)
		if err := os.WriteFile(cfgPath, []byte(updated), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "memory inject: write %s: %v\n", cfgPath, err)
			return
		}
		fmt.Printf("[updated] %s\n", cfgPath)
	} else {
		// First time: append.
		appended := content
		if !strings.HasSuffix(appended, "\n") {
			appended += "\n"
		}
		appended += "\n" + sentinelBlock + "\n"

		if err := os.WriteFile(cfgPath, []byte(appended), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "memory inject: write %s: %v\n", cfgPath, err)
			return
		}
		fmt.Printf("[injected] %s\n", cfgPath)
	}
}
