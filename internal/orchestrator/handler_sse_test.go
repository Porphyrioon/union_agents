package orchestrator

import (
	"testing"
	"time"
)

func TestSSEBus_PublishDelivers(t *testing.T) {
	bus := NewSSEBus()
	ch := make(chan sseEvent, 8)
	bus.mu.Lock()
	bus.subscribers[ch] = struct{}{}
	bus.mu.Unlock()

	bus.Publish("memory.created", map[string]interface{}{"node_id": "mem_1"})

	select {
	case ev := <-ch:
		if ev.EventType != "memory.created" {
			t.Fatalf("got %q", ev.EventType)
		}
	case <-time.After(time.Second):
		t.Fatal("timeout")
	}
}

func TestSSEBus_PublishNoSubscribers(t *testing.T) {
	bus := NewSSEBus()
	bus.Publish("memory.created", map[string]interface{}{}) // must not panic
}
