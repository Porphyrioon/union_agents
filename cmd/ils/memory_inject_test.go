package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMemoryInject_ClaudeFirstTime(t *testing.T) {
	tmpDir := t.TempDir()

	// Create a CLAUDE.md with some existing content.
	claudePath := filepath.Join(tmpDir, "CLAUDE.md")
	os.WriteFile(claudePath, []byte("# My Claude Config\n"), 0644)

	// Create the project dir as tmpDir and set up shared-ctx.
	// We need to run inject from the project directory.
	oldPwd, _ := os.Getwd()
	os.Chdir(tmpDir)
	defer os.Chdir(oldPwd)

	// Create a minimal shared-ctx.
	sharedCtx := filepath.Join(tmpDir, "shared-ctx.md")
	os.WriteFile(sharedCtx, []byte("<!-- test shared context -->\n"), 0644)

	// Override home to tmpDir for this test.
	oldHome := os.Getenv("HOME")
	os.Setenv("HOME", tmpDir)
	defer os.Setenv("HOME", oldHome)

	// Create .omima/shared-ctx.md under the "home".
	omimaDir := filepath.Join(tmpDir, ".omima")
	os.MkdirAll(omimaDir, 0755)
	os.WriteFile(filepath.Join(omimaDir, "shared-ctx.md"), []byte("shared context content\n"), 0644)

	injectClaude(claudePath, filepath.Join(omimaDir, "shared-ctx.md"))

	data, _ := os.ReadFile(claudePath)
	content := string(data)

	if !strings.Contains(content, "omima-memory-inject: do not remove") {
		t.Fatalf("expected injected sentinel, got: %s", content)
	}
	if !strings.Contains(content, "@") {
		t.Fatalf("expected @include, got: %s", content)
	}
}

func TestMemoryInject_ClaudeIdempotent(t *testing.T) {
	tmpDir := t.TempDir()

	claudePath := filepath.Join(tmpDir, "CLAUDE.md")
	initialContent := "# My Claude Config\n\n<!-- omima-memory-inject: do not remove -->\n@~/.omima/shared-ctx.md\n"
	os.WriteFile(claudePath, []byte(initialContent), 0644)

	oldPwd, _ := os.Getwd()
	os.Chdir(tmpDir)
	defer os.Chdir(oldPwd)

	sharedCtx := filepath.Join(tmpDir, "shared-ctx.md")
	os.WriteFile(sharedCtx, []byte("dummy\n"), 0644)

	oldHome := os.Getenv("HOME")
	os.Setenv("HOME", tmpDir)
	defer os.Setenv("HOME", oldHome)

	omimaDir := filepath.Join(tmpDir, ".omima")
	os.MkdirAll(omimaDir, 0755)
	os.WriteFile(filepath.Join(omimaDir, "shared-ctx.md"), []byte("shared context\n"), 0644)

	injectClaude(claudePath, filepath.Join(omimaDir, "shared-ctx.md"))

	data, _ := os.ReadFile(claudePath)
	content := string(data)

	// Should be unchanged (idempotent).
	if content != initialContent {
		t.Fatalf("expected unchanged content, got: %s", content)
	}
}

func TestMemoryInject_ReasonixSentinel(t *testing.T) {
	tmpDir := t.TempDir()

	reasonixPath := filepath.Join(tmpDir, "REASONIX.md")
	os.WriteFile(reasonixPath, []byte("# REASONIX Config\n"), 0644)

	oldPwd, _ := os.Getwd()
	os.Chdir(tmpDir)
	defer os.Chdir(oldPwd)

	sharedCtx := filepath.Join(tmpDir, "shared-ctx.md")
	os.WriteFile(sharedCtx, []byte("dummy\n"), 0644)

	oldHome := os.Getenv("HOME")
	os.Setenv("HOME", tmpDir)
	defer os.Setenv("HOME", oldHome)

	omimaDir := filepath.Join(tmpDir, ".omima")
	os.MkdirAll(omimaDir, 0755)
	os.WriteFile(filepath.Join(omimaDir, "shared-ctx.md"), []byte("hello world\n"), 0644)

	// First injection.
	injectSentinel(reasonixPath, filepath.Join(omimaDir, "shared-ctx.md"), "reasonix")

	data, _ := os.ReadFile(reasonixPath)
	content := string(data)

	if !strings.Contains(content, "omima-memory-block-start") {
		t.Fatalf("expected sentinel start, got: %s", content)
	}
	if !strings.Contains(content, "hello world") {
		t.Fatalf("expected shared context content, got: %s", content)
	}

	// Update shared-ctx and re-inject.
	os.WriteFile(filepath.Join(omimaDir, "shared-ctx.md"), []byte("updated content\n"), 0644)

	injectSentinel(reasonixPath, filepath.Join(omimaDir, "shared-ctx.md"), "reasonix")

	data, _ = os.ReadFile(reasonixPath)
	content = string(data)

	// Should have updated content, not duplicated sentinel.
	count := strings.Count(content, "omima-memory-block-start")
	if count != 1 {
		t.Fatalf("expected exactly 1 sentinel block after update, got %d", count)
	}
	if !strings.Contains(content, "updated content") {
		t.Fatalf("expected updated content, got: %s", content)
	}
}
