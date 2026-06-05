# UAS Canvas P1: Design Research and User Review Package

> **Reviewer**: TCC / TaChaCha (Claude Code, local seat)
> **Date**: 2026-06-05
> **Status**: Official Review
> **Scope**: Canvas current implementation, Spec-Reality Gap, P1 design direction

---

## 1. Conclusion

**Canvas is in a state of infrastructure built, collaboration runtime not landed.**

UI skeleton formed: DormSidebar, AgentWindow, StagePipeline, WindowManager, ChatInput, AgentSlot, LayoutToolbar, AgentStreamPanel all implemented. Core collaboration - round engine, real terminal, record persistence, cross-machine summon - not closed loop.

---

## 2. Implementation Audit

### 2.1 Components

| Component | File | Status |
|-----------|------|--------|
| DormSidebar | DormSidebar.tsx | Complete |
| AgentWindow | AgentWindow.tsx | Deviates from Spec |
| WindowManager | WindowManager.tsx | Basic |
| StagePipeline | StagePipeline.tsx | Basic |
| ChatInput | ChatInput.tsx | Minimal |
| AgentSlot | AgentSlot.tsx | Basic |
| AgentStreamPanel | AgentStreamPanel.tsx | Should be deprecated |
| LayoutToolbar | LayoutToolbar.tsx | Complete |
| App.tsx | App.tsx | Cannot compile |

### 2.2 Missing Components

StatusFooter.tsx, SessionRecord.tsx, RoundPanel.tsx imported in App.tsx L34-37 but do not exist. Canvas cannot compile.

### 2.3 Gaps

**Gap 1:** AgentWindow uses textarea not xterm.js. Spec requires real terminal with PTY WebSocket.

**Gap 2:** Round engine missing. Spec requires session-stage-round-output/artifact/review/decision.

**Gap 3:** ChatInput no intent recognition. Just input + send button.

**Gap 4:** Records not persisted. React state only, lost on refresh.

**Gap 5:** AgentStreamPanel should be deleted per Spec S4.

**Gap 6:** Cross-machine summon chain not confirmed working.

---

## 3. Design Direction

Product positioning correct: software maintenance war room.
Leader + execution seat model correct, needs deepening.
StagePipeline keep, needs round engine integration.

---

## 4. P1 Recommendations

- **P1-A [P0]:** Fix compilation - create StatusFooter, SessionRecord, RoundPanel
- **P1-B [P0]:** AgentWindow xterm.js integration
- **P1-C [P1]:** Delete AgentStreamPanel.tsx
- **P1-D [P1]:** Round engine minimum loop
- **P1-E [P2]:** ChatInput intent routing
- **P1-F [P2]:** Meeting record persistence

---

## 5. Code Quality

Positive: component separation, TypeScript types, seat colors, leader permissions, WS cleanup.
Risks: App.tsx 900+ lines, no WS reconnect, 2000-line buffer, polling without diff.

---

## 6. Boundary

Covers Canvas frontend only. Not backend, ILS, credentials, or deployment.

---

**Reviewer:** TCC / TaChaCha | **Date:** 2026-06-05 | **Status:** Official Review