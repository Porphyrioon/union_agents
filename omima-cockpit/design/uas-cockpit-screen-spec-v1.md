# Zhangwo Screen Spec v1

Date: 2026-06-13
Target app: `omima-cockpit`

Naming rule:

- `UAS` is the internal engineering system name. It must not appear in user-facing UI.
- User-facing product name: `掌斡`.
- User-facing product subtitle: `omima中台`.
- User-facing capability names may include: `omima中台`, `铁律 / ILS`, `火花机`, `mem`, and `Agent`.
- `铁律 / ILS` must be shown as one synchronized capability group. ILS provides structured guidance, stage framing, and boundary explanation; 铁律 provides hard constraints, evidence gates, and blocking behavior.
- `火花机` is the creative and task ignition surface: it can generate task drafts, workflow starts, prompts, and operator-ready next actions.
- Technical module names such as `Gateway`, `Ack`, and `Replay` may appear only when they clarify operator state.

This spec translates the product blueprint into implementation-ready screen structure for the desktop shell.

## Fixed Design Language

The current baseline is locked as:

- A two-column desktop cockpit: left work area, right chat/task publishing area.
- Left side represents work: running state, simple tasks, complex workflow canvas, Agent seats, files, memory, and event review.
- Right side represents command and conversation: chat stream, task publication, Thinking/tool/result records, 铁律 / ILS evidence, and the fixed composer.
- Bottom is Windows-style system taskbar, not product navigation.
- The product should not use a bottom macOS Dock as the main navigation in this direction.
- The main work surface uses a dense dark-silver grid, with workflow cards floating on top.
- Do not over-card the first screen. The first viewport should contain one dominant workflow canvas, one compact status strip, and one current-work side panel. Event review, memory, and detailed capability panels should sit below the fold or open from context.
- Prefer status strips, rows, and inline fields over separate cards when the information is supporting context.
- The right panel follows a VSCode Claude plugin shape: compact title row, dark stream, small status dots, tool input/output blocks, composer fixed at the bottom.
- The right stream must visually distinguish message types while staying inside the same blue/purple background system:
  - user/task publish: violet-tinted block.
  - AI thinking: low-contrast transparent block.
  - tool calls / evidence: darker technical block with IN/OUT rows.
  - final answer / conclusion: subtle cyan-tinted block.
- The composer follows Claude Code style: purple outer stroke, two-layer dark body, top text field, lower action row, left `+` and `/`, right auto mode and send button.

Functional placement:

- `omima中台`: left top status and workflow event-routing node.
- `简单任务`: left current work queue; small, direct, single-owner actions.
- `复杂协作工作流`: left main canvas; multi-Agent, multi-step, evidence-bearing work.
- `Agent 席位 / 会话 / 文件`: left support card near current work, because they explain capacity and context.
- `铁律 / ILS`: visible in left status/canvas, operationalized in the right evidence stream.
- `火花机`: left ignition card and workflow draft node; it converts ideas into task/workflow drafts.
- `mem-mcp`: left memory card and workflow context node.
- `事件复盘`: lower-left review section, not the primary work queue.

## Shell

```text
Topbar: 56px
Left work area: fills remaining horizontal space
Right chat/task publishing area: 360-380px
Bottom Windows taskbar: 40-48px
Command input: fixed at the bottom of the right chat area
Main surface: left column, work and task canvas only
```

Default route: `overview`.

Routes:

- `overview`
- `tasks`
- `workflows`
- `events`
- `agents`
- `sessions`
- `iron-law`
- `memory`
- `files`
- `settings`

## Topbar

Left:

- 掌斡 logo mark.
- `掌斡`
- `omima中台`
- environment chip: `local`, `staging`, or `prod`.

Center:

- omima中台 chip.
- 铁律 / ILS synchronized chip.
- mem-mcp chip.
- 火花机 chip.

Right:

- search.
- diagnostics button.
- settings button.

Chip states:

- `ok`
- `degraded`
- `offline`
- `unknown`

## Left Rail

In the macOS Dock direction, left rail navigation is secondary or hidden. Main product modules should live in the bottom Dock as icon-first entries.

Navigation groups:

System:

- Overview
- Tasks
- Workflows

Operators:

- Agent Seats
- Sessions
- Files

Differentiators:

- 铁律 / ILS
- 火花机
- Memory

Review:

- Events
- Experience Library

Configuration:

- Settings

Each nav item supports:

- active state.
- count badge.
- warning dot.

## Bottom System Bar

Current layout direction uses a Windows-style taskbar at the bottom rather than a macOS Dock. It is system chrome, not the product's main information surface.

Structure:

- left side: product/session label.
- center: Start, search, pinned apps.
- right side: language/network/time/date.

The primary application layout is left/right:

- left: work area, simple tasks, workflow canvas, operational cards.
- right: Claude-style chat stream and task publishing area.
- the command input should use a Claude Code-like two-layer dark composer fixed at the bottom of the right panel: purple outer stroke, dark text layer, darker tool row, left action icons, right auto-mode and send affordance.

## Overview Screen

Information hierarchy:

- `任务` means simple tasks: small, direct, usually single-owner actions such as approval, reminder, handoff, or short command confirmation.
- `工作流` means complex collaborative tasks: multi-step, multi-Agent, evidence-bearing execution with routing, constraints, context, and replay.
- `事件` is not a primary work queue in the overview. It belongs lower on the page as the experience review system: replay, evidence, incident learning, and reusable lessons.

Layout:

```text
Top status strip
Workflow canvas       | Current work panel
Below fold module map | Detail rows only
```

### Top Status Strip

Compact inline tokens, not cards:

- omima中台
- 简单任务
- 铁律 / ILS

Each token:

- name
- status
- one short metric

### Current Work Panel

One supporting panel on the right of the workflow canvas. It combines:

- 火花机 draft count
- Agent seat count
- session/file context count
- top 3 simple tasks

Do not split these into separate cards in the first viewport.

### Below-Fold Module Map

Rows, not cards:

- 简单任务
- 复杂工作流
- 火花机
- 铁律 / ILS
- 记忆
- 事件复盘

Each row:

- module name with icon
- one-line purpose
- 1-2 tags for interaction model

### Agent Seats

Compact roster:

- agent
- seat
- status
- current task
- last seen

### Iron Law Panel

Fields:

- mode
- recent triggers
- pending approvals
- coverage

CTA:

- Review Gates

Empty state:

```text
Iron Law is monitoring this run. Enforcement controls are reserved for upcoming gates.
```

### Memory Panel

Fields:

- mem-mcp status
- attached project memories
- attached session memories
- stale warnings

CTA:

- Open Memory

Empty state:

```text
No memory is attached to the selected run yet.
```

## Events Screen

Main:

- filter bar
- event timeline table
- selected event detail in inspector

Filters:

- status
- event type
- agent
- conversation
- search event_id

Row columns:

- state dot
- time
- type
- event_id
- conversation
- target
- delivery
- ack
- replay

Inspector sections:

- Summary
- Delivery chain
- Payload
- Related task/session
- Iron Law relevance
- Memory relevance
- Actions

Actions:

- Copy event_id
- Replay from here
- Inspect payload
- Open session
- Generate diagnostic
- Mark resolved

## Simple Tasks Screen

Purpose:

- Manage lightweight, single-owner work.
- Convert right-panel chat instructions into trackable tasks.

Layout:

```text
Task filters
Task list with status lanes
Selected task detail appears in right chat/publishing panel
```

Lanes:

- 待处理
- 审查
- 已确认
- 已归档

Row fields:

- title
- source
- owner/seat
- due/age
- status
- next action

Primary actions:

- confirm
- request evidence
- assign seat
- generate handoff

## Spark Machine Screen

Purpose:

- Turn rough ideas, incident notes, and user prompts into task or workflow drafts.

Layout:

```text
Draft queue
Selected draft shape
Generated task/workflow preview
Right chat panel publishes or revises draft
```

Draft types:

- simple task
- workflow
- review
- memory note
- iron-law candidate

States:

- raw idea
- structured draft
- ready to publish
- published

## Iron Law / ILS Screen

Purpose:

- Show guidance and constraints as one synchronized capability.

Layout:

```text
ILS stages
Iron Law gates
Evidence requirements
Recent decisions
```

Rules:

- ILS explains intent, boundary, and route.
- Iron Law records gate, evidence, allowed/blocked decision, and operator override.
- Every high-risk action must have a right-panel message trail.

## Memory Screen

Purpose:

- Manage mem-mcp context attached to projects, sessions, agents, and workflows.

Layout:

```text
Attached memory
Suggested memory
Stale/conflicting memory
Source detail
```

Row fields:

- memory title
- scope
- source
- last used
- confidence/freshness
- attached state

## Review / Experience Screen

Purpose:

- Turn events into reusable experience.

Layout:

```text
Event replay list
Selected event chain
Lesson extraction
Candidate update to memory or Iron Law / ILS
```

Outputs:

- experience note
- memory entry
- iron-law candidate
- diagnostic report

## Workflows Screen

Canvas nodes:

- OB Input
- omima中台 Receive
- Route / Seat
- 火花机 Draft
- 铁律 / ILS Gate
- mem-mcp Context
- Agent Session
- Tool / MCP
- Result
- Ack / Replay

Node properties:

- state
- count
- last event
- warning

Inspector:

- node status
- inputs
- outputs
- recent events
- constraints
- memory attachments
- actions

## Agent Seats Screen

Table columns:

- Agent
- Seat
- Status
- Current Task
- Last Seen
- Mode
- 铁律 / ILS Scope
- Memory Scope
- Actions

Bulk actions:

- pause intake
- resume intake
- assign task
- open diagnostics

## Session Screen

Header:

- agent
- seat
- conv_id
- omima中台 state
- latest event_id
- 铁律 / ILS mode
- memory count

Message list:

- operator messages
- agent messages
- tool/result inserts
- event chain badges

Bottom composer:

- message input
- target selector
- mode selector
- command/file/terminal affordances

Right inspector:

- session metadata
- delivery chain
- task list
- attached memories
- Iron Law gates

## Iron Law Screen

Primary tabs:

- Overview
- Gates
- Guidance
- Evidence
- Roadmap

Overview cards:

- current mode
- active gates
- pending approvals
- evidence coverage

Gate list:

- gate name
- mode
- trigger count
- last trigger
- action

Use stable copy:

- Strong constraints, not weak reminders.
- Agents act inside visible boundaries.
- Every violation has a trace.

## Memory Screen

Primary tabs:

- Overview
- Project Memory
- Session Memory
- Attached Context
- Provenance

Overview cards:

- mem-mcp status
- project memories
- session memories
- stale entries
- token footprint

Actions:

- attach
- detach
- refresh
- pin
- summarize
- forget

## Interaction Principles

- Every status chip opens the relevant detail view.
- Every warning includes a recommended next action.
- Every automatic action has a trace.
- Every recovery action records evidence.
- Every memory attachment shows source and freshness.
- Every Iron Law intervention explains why.

## Visual Direction Update

Avoid the gray-blue cockpit look. The preferred direction is a macOS-style professional desktop surface with Hermes Studio workflow density:

- warm black and graphite surfaces, not blue slate.
- reference macOS Tahoe / Liquid Glass dark tint more than old Aqua or plain Big Sur.
- use Liquid Glass ideas selectively: translucent Dock, layered icons, specular highlights, desktop-widget cards, and a nearly transparent menu/title bar.
- keep the glass as an accent and navigation material, not a readability-destroying effect.
- translucent macOS-like toolbar, inspector, Dock, and command bar.
- rounded but compact controls: 10-16px radii, not oversized pill-heavy mobile UI.
- topbar may use macOS window traffic-light affordance to signal desktop-native craft.
- low-saturation borders with bright silver hairline glints.
- dense workflow canvas grid with subtle dot intersections and layered minor/major grid lines.
- main work surface and workflow canvas use dark silver grid lines, twice as dense as the earlier prototype: 16px major grid with 4px minor subdivisions.
- nodes should feel like grounded operational blocks floating over a dark studio canvas.
- right inspector should feel closer to the VSCode Claude plugin: dark vertical panel, compact title row, stream entries such as Thinking, tool input/output, evidence/result blocks.
- cyan is allowed only for omima中台/live state accents, never as the dominant theme.
- 铁律 / ILS uses violet, 火花机 uses silver-violet or amber sparks, memory uses amber or warm gold, ack/healthy uses green.
- avoid large decorative glass surfaces and fake KPI drama.

Refinement note from visual review:

- avoid "big black rough blocks"; cards should be translucent, hairline-bordered, and low-contrast.
- reduce type scale and font weight; let hierarchy come from spacing, glow, and position rather than loud text.
- use violet glow sparingly around selected workflow objects and 铁律 / ILS states.
- the canvas should feel like a precision product-design surface: fine grid, dim circuit depth, compact nodes, and subtle object elevation.
- primary screens should preserve operational density while feeling polished enough for product screenshots.
- the command entry should feel closer to Spotlight/Raycast: fast action launcher, search, and task dispatch in one compact field.

Preferred palette variant:

- primary atmosphere: deep blue plus violet, with near-black navy foundations.
- accent lighting: violet for intelligence/constraint, cyan for live omima中台 state, amber for memory/context, green for ack/healthy, silver-violet for 火花机 ignition.
- border treatment: bright silver can be used as a thin animated light trace, but only on primary containers, selected nodes, or high-value product surfaces.
- avoid full-screen silver outlines or constant shimmer; the flow should feel premium and quiet, not like an esports skin.
- use silver as a precision material cue: hairline strokes, subtle edge glints, and occasional moving highlights.
