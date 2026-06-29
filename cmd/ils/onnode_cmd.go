package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
)

// onnode_cmd.go — the `ils onnode apply` entry point.
//
// Usage:
//
//	ils onnode apply --file onnode-state.yaml
//	ils onnode apply --file -     # read target state from stdin (step 5: bridge)
//
// It parses the declared target state, runs the declarative converge engine
// over the real Linux prober/actor, and prints a structured per-item JSON
// result. Exit code is non-zero on any failure (mirrors `ils audit verify`).

func cmdOnnodeApply(args []string) {
	if len(args) == 0 || args[0] != "apply" {
		fmt.Fprintln(os.Stderr, "用法: ils onnode apply --file <state.yaml|->")
		os.Exit(2)
	}
	fs := flag.NewFlagSet("onnode apply", flag.ExitOnError)
	file := fs.String("file", "", "target-state YAML file path, or '-' for stdin")
	jsonOut := fs.Bool("json", true, "print JSON output")
	if err := fs.Parse(args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "parse flags: %v\n", err)
		os.Exit(2)
	}

	data, err := readTargetInput(*file)
	if err != nil {
		fmt.Fprintf(os.Stderr, "read target state: %v\n", err)
		os.Exit(1)
	}
	target, err := ParseTargetState(data)
	if err != nil {
		fmt.Fprintf(os.Stderr, "parse target state: %v\n", err)
		os.Exit(1)
	}

	// Step 4 preflight runs before any mutate action: a node that fails
	// preflight never gets touched. Failures here are reported with the same
	// structured shape so the bridge reply is machine-parseable.
	pf := Preflight()
	if pfErrs := pf.Check(); len(pfErrs) > 0 {
		result := ConvergeResult{Status: "fail", Items: preflightItems(pfErrs)}
		printConverge(result, *jsonOut)
		os.Exit(1)
	}

	result := Converge(target, linuxProber{}, newLinuxActor())
	printConverge(result, *jsonOut)
	if result.Status != "ok" {
		os.Exit(1)
	}
}

func readTargetInput(file string) ([]byte, error) {
	if file == "" {
		return nil, fmt.Errorf("--file is required (path or '-' for stdin)")
	}
	if file == "-" {
		return io.ReadAll(os.Stdin)
	}
	return os.ReadFile(file)
}

func printConverge(r ConvergeResult, jsonOut bool) {
	out, _ := json.MarshalIndent(r, "", "  ")
	fmt.Println(string(out))
	_ = jsonOut
}

// preflightItems turns preflight failures into ConvergeItems so the caller
// sees one consistent shape regardless of where convergence stopped.
func preflightItems(errs []PreflightFailure) []ConvergeItem {
	items := make([]ConvergeItem, 0, len(errs))
	for _, e := range errs {
		items = append(items, ConvergeItem{
			Name:   "preflight:" + e.Check,
			Status: ItemFailed,
			Error:  e.Message,
		})
	}
	return items
}
