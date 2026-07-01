package orchestrator

import (
	"fmt"
	"strings"
	"time"

	"github.com/konspace/***REMOVED***-go/packages/asset-substrate/lifememory"
)

const (
	memoryPollLookback = 7 * 24 * time.Hour
	memoryPollMaxNodes = 10
	memoryPollMaxChars = 2000
)

// buildMemoryContext returns a compact markdown summary of recent memory
// nodes to be injected into every PollTask response. Returns "" when no
// store is wired or no nodes exist.
func buildMemoryContext() string {
	if globalMemoryStore == nil {
		return ""
	}
	ts, ok := globalMemoryStore.(lifememory.TimelineStore)
	if !ok {
		return ""
	}
	since := time.Now().Add(-memoryPollLookback)
	nodes, err := ts.QueryByTimeRange(since, time.Time{})
	if err != nil || len(nodes) == 0 {
		return ""
	}
	// Most recent first, cap count.
	if len(nodes) > memoryPollMaxNodes {
		nodes = nodes[len(nodes)-memoryPollMaxNodes:]
	}
	var sb strings.Builder
	sb.WriteString("<!-- OMIMA shared memory -->\n")
	for i := len(nodes) - 1; i >= 0; i-- {
		n := nodes[i]
		date := n.CreatedAt.Format("2006-01-02")
		tags := strings.Join(n.Tags, ",")
		line := fmt.Sprintf("- [%s] %s [%s]: %s\n", date, n.Title, tags, truncateMemory(n.Content, 120))
		if sb.Len()+len(line) > memoryPollMaxChars {
			break
		}
		sb.WriteString(line)
	}
	return sb.String()
}

func truncateMemory(s string, max int) string {
	s = strings.ReplaceAll(s, "\n", " ")
	if len(s) <= max {
		return s
	}
	return s[:max] + "…"
}
