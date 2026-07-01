package main

import (
	"fmt"
	"os"
)

func cmdMemory(args []string) {
	if len(args) == 0 {
		fmt.Fprintln(os.Stderr, "usage: ils memory <write|compile|daemon|inject|query|search>")
		os.Exit(1)
	}
	switch args[0] {
	case "write":
		cmdMemoryWrite(args[1:])
	case "compile":
		cmdMemoryCompile(args[1:])
	case "daemon":
		cmdMemoryDaemon(args[1:])
	case "inject":
		cmdMemoryInject(args[1:])
	case "search":
		cmdMemorySearch(args[1:])
	case "query":
		cmdMemoryQuery(args[1:])
	default:
		fmt.Fprintf(os.Stderr, "unknown memory subcommand: %s\n", args[0])
		os.Exit(1)
	}
}
