package orchestrator

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
)

type sseEvent struct {
	EventType string
	Data      map[string]interface{}
}

// SSEBus is a simple publish-subscribe bus for Server-Sent Events.
type SSEBus struct {
	mu          sync.Mutex
	subscribers map[chan sseEvent]struct{}
}

var globalSSEBus *SSEBus

// NewSSEBus creates a new SSEBus.
func NewSSEBus() *SSEBus {
	return &SSEBus{subscribers: make(map[chan sseEvent]struct{})}
}

// SetSSEBus installs the process-wide SSE bus.
func SetSSEBus(b *SSEBus) { globalSSEBus = b }

// Publish sends an event to all current subscribers. Non-blocking: if a
// subscriber's buffer is full the event is dropped for that subscriber.
func (b *SSEBus) Publish(eventType string, data map[string]interface{}) {
	b.mu.Lock()
	defer b.mu.Unlock()
	ev := sseEvent{EventType: eventType, Data: data}
	for ch := range b.subscribers {
		select {
		case ch <- ev:
		default:
		}
	}
}

// ServeHTTP implements http.Handler for the SSE endpoint.
func (b *SSEBus) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	ch := make(chan sseEvent, 32)
	b.mu.Lock()
	b.subscribers[ch] = struct{}{}
	b.mu.Unlock()

	defer func() {
		b.mu.Lock()
		delete(b.subscribers, ch)
		b.mu.Unlock()
	}()

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	fmt.Fprintf(w, ": connected\n\n")
	flusher.Flush()

	for {
		select {
		case ev := <-ch:
			data, _ := json.Marshal(ev.Data)
			fmt.Fprintf(w, "event: %s\ndata: %s\n\n", ev.EventType, data)
			flusher.Flush()
		case <-r.Context().Done():
			return
		}
	}
}
