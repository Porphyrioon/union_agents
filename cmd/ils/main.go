package main

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"github.com/konspace/***REMOVED***-go/internal/ironlaw"
)

func main() {
	if len(os.Args) < 2 {
		printUsage()
		os.Exit(1)
	}

	switch os.Args[1] {
	case "check":
		cmdCheck()
	case "embed":
		cmdEmbed()
	case "version":
		cmdVersion()
	case "help":
		printUsage()
	default:
		fmt.Fprintf(os.Stderr, "未知命令: %s\n", os.Args[1])
		printUsage()
		os.Exit(1)
	}
}

func printUsage() {
	fmt.Println(`ILS — UnionAgents Iron Law System v` + ironlaw.Version + `

用法:
  ils check <task.json>        验证任务是否符合铁律
  ils embed                    输出 AGENTS.md 内容（嵌入系统提示）
  ils version                  输出版本号

示例:
  echo '{"title":"修复登录","task_type":"coding"}' | ils check -
  ils check task.json
  ils embed >> ~/.claude/CLAUDE.md`)
}

func cmdVersion() {
	fmt.Println(ironlaw.Version)
}

func cmdEmbed() {
	fmt.Print(ironlaw.AGENTS_MD)
}

func cmdCheck() {
	// Read input from file or stdin
	var raw string
	if len(os.Args) < 3 || os.Args[2] == "-" {
		// Read from stdin
		var buf strings.Builder
		b := make([]byte, 4096)
		for {
			n, err := os.Stdin.Read(b)
			if n > 0 {
				buf.Write(b[:n])
			}
			if err != nil {
				break
			}
		}
		raw = buf.String()
	} else {
		data, err := os.ReadFile(os.Args[2])
		if err != nil {
			fmt.Fprintf(os.Stderr, "读取文件失败: %v\n", err)
			os.Exit(1)
		}
		raw = string(data)
	}

	raw = strings.TrimSpace(raw)
	if raw == "" {
		fmt.Println(`{"status":"skip","reason":"empty input"}`)
		return
	}

	// Parse task
	task, err := ironlaw.ParseTask(raw)
	if err != nil {
		fmt.Fprintf(os.Stderr, `{"status":"error","error":"invalid JSON: %v"}`+"\n", err)
		os.Exit(1)
	}

	// Validate
	warnings, err := ironlaw.ValidateTaskBeforeDispatch(task)

	result := map[string]interface{}{
		"status":   "pass",
		"warnings": warnings,
	}

	if err != nil {
		if v, ok := err.(*ironlaw.RuleViolation); ok {
			result["status"] = "fail"
			result["rule"] = v.Rule
			result["message"] = v.Message
			result["auto_fixable"] = v.AutoFixable
		} else {
			result["status"] = "error"
			result["error"] = err.Error()
		}
	}

	out, _ := json.Marshal(result)
	fmt.Println(string(out))

	if err != nil {
		os.Exit(2)
	}
}
