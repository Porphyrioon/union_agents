package gateway

import "testing"

func TestRegisterClientWithAgentIDCreatesRoute(t *testing.T) {
	identity, _, err := RegisterClient("ils-inbox-x1-test", "x1-test")
	if err != nil {
		t.Fatalf("RegisterClient: %v", err)
	}
	if identity.Type != "client" {
		t.Fatalf("identity type: got %q want client", identity.Type)
	}
	if identity.AgentID != "x1-test" {
		t.Fatalf("agent id: got %q want x1-test", identity.AgentID)
	}
	if got := GetAgentAppID("x1-test"); got != identity.AppID {
		t.Fatalf("GetAgentAppID: got %q want %q", got, identity.AppID)
	}
	if got := ResolveAgentID("x1-test"); got != "x1-test" {
		t.Fatalf("ResolveAgentID: got %q want x1-test", got)
	}
}
