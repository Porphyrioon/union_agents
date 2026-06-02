import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  CirclePlus,
  Clock3,
  GitBranch,
  Loader2,
  Megaphone,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react'
import { Terminal } from '@xterm/xterm'
import '@xyflow/react/dist/style.css'
import '@xterm/xterm/css/xterm.css'
import './App.css'
import { LayoutToolbar, applyLayout, type LayoutConfig } from './LayoutToolbar'
import { ChatInput } from './ChatInput'
import { StagePipeline, type StageState, type StageName } from './StagePipeline'
// AgentSlot will be used in sidebar when stages are active

const API_BASE = import.meta.env.VITE_ORCHESTRATOR_URL ?? 'http://111.228.42.18:8000'
const STREAMING_BASE = import.meta.env.VITE_STREAMING_URL ?? 'http://111.228.42.18:8001'

type Task = {
  id: string
  parent_task_id: string | null
  title: string
  description: string
  task_type: string
  status: string
  priority: number
  dependencies: string[]
  required_capabilities: Record<string, unknown>
  acceptance_check: Record<string, unknown>
  payload: Record<string, unknown>
  max_attempts: number
  lease_owner: string | null
  lease_expires_at: string | null
  blocked_until: string | null
  created_by: string
  created_at: string
  updated_at: string
  finished_at: string | null
  attempt_id?: string | null
  attempt_no?: number | null
}

type Agent = {
  id: string
  name: string
  agent_type: string
  host_id: string
  status: string
  os: string
  shell: string | null
  last_heartbeat_at: string | null
  created_at: string | null
  capabilities?: Record<string, unknown>
  max_concurrency?: number
}

type EventItem = {
  id: string
  task_id: string | null
  attempt_id: string | null
  agent_id: string | null
  event_type: string
  message: string
  level: string
  payload: Record<string, unknown>
  created_at: string
}

type AgentOutputType =
  | 'init'
  | 'thinking'
  | 'tool_use'
  | 'tool_result'
  | 'text'
  | 'warning'
  | 'error'
  | 'phase'
  | 'block'
  | 'finish'
  | 'done'
  | 'heartbeat'

type AgentStreamEvent = {
  session_id: string
  msg_id: string
  agent_id: string
  type: AgentOutputType
  payload: Record<string, unknown>
  timestamp: string
}

type CreateTaskForm = {
  title: string
  description: string
  task_type: string
  instruction: string
  required_capabilities: string
  acceptance_check: string
}

type AgentTemplate = {
  label: string
  agent_type: Agent['agent_type']
  defaultName: string
  capabilities: Record<string, unknown>
}

type GatewayHealth = {
  status: string
  agents_online: number
  agents?: Array<{
    agent_id: string
    agent_name: string
    agent_type: string
    status: string
  }>
  cost_guard?: Record<string, { active: number; max?: number | null }>
  sessions?: Array<{
    session_id: string
    status: string
    participants: string[]
    connections: number
  }>
}

type BroadcastForm = {
  goal: string
  selectedAgentIds: string[]
  maxCodex: number
  maxScc: number
  maxReasonix: number
  maxHermes: number
}

type SessionCreateResponse = {
  session_id: string
  status: string
  gateway: {
    invited?: string[]
    skipped?: Array<Record<string, unknown>>
    error?: string
  }
}

const statusColor: Record<string, string> = {
  queued: '#94a3b8',
  leased: '#3b82f6',
  running: '#3b82f6',
  done: '#22c55e',
  failed_retryable: '#ef4444',
  failed_final: '#991b1b',
  blocked_auth: '#f59e0b',
  blocked_rate_limit: '#f59e0b',
  blocked_env: '#f59e0b',
  blocked_permission: '#f59e0b',
  timeout_silent: '#ef4444',
  needs_review: '#a855f7',
  cancelled: '#6b7280',
}

const taskTypes = [
  'feature-implementation',
  'refactor',
  'debug',
  'lint-fix',
  'doc-update',
  'test-gen',
  'architecture-review',
]

const agentTemplates: AgentTemplate[] = [
  {
    label: 'Hub',
    agent_type: 'generic',
    defaultName: 'hub-01',
    capabilities: { agent: 'hub', hub: true },
  },
  {
    label: 'CC review',
    agent_type: 'claude_code',
    defaultName: 'cc-review-01',
    capabilities: { agent: 'claude', review: true },
  },
  {
    label: 'Reasonix',
    agent_type: 'reasonix',
    defaultName: 'reasonix-01',
    capabilities: { agent: 'reasonix', coding: true },
  },
  {
    label: 'Codex',
    agent_type: 'codex',
    defaultName: 'codex-01',
    capabilities: { agent: 'codex', coding: true },
  },
]

const emptyForm: CreateTaskForm = {
  title: '',
  description: '',
  task_type: 'feature-implementation',
  instruction: '',
  required_capabilities: '{\n  "agent": "reasonix"\n}',
  acceptance_check: '{\n  "type": "manual"\n}',
}

const emptyBroadcast: BroadcastForm = {
  goal: '',
  selectedAgentIds: [],
  maxCodex: 1,
  maxScc: 1,
  maxReasonix: 2,
  maxHermes: 1,
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`${response.status} ${response.statusText}: ${detail}`)
  }
  return response.json() as Promise<T>
}

async function streamingApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${STREAMING_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(`${response.status} ${response.statusText}: ${detail}`)
  }
  return response.json() as Promise<T>
}

function parseJsonField(value: string, fallback: Record<string, unknown>) {
  const trimmed = value.trim()
  if (!trimmed) return fallback
  return JSON.parse(trimmed) as Record<string, unknown>
}

function streamLine(event: AgentStreamEvent) {
  if (event.type === 'text') return String(event.payload.content ?? '')
  if (event.type === 'thinking') return String(event.payload.content ?? '')
  if (event.type === 'tool_use') return `$ ${String(event.payload.tool_name ?? 'tool')}`
  if (event.type === 'tool_result') return String(event.payload.content ?? '')
  if (event.type === 'warning') return `warn: ${String(event.payload.message ?? '')}`
  if (event.type === 'error') return `error: ${String(event.payload.message ?? '')}`
  if (event.type === 'phase') {
    return `${String(event.payload.phase ?? 'phase')}: ${String(event.payload.status ?? '')}`
  }
  if (event.type === 'finish') return `finish: ${String(event.payload.summary ?? '')}`
  if (event.type === 'done') return 'done'
  return event.type
}

function TerminalPanel({ events, sessionId }: { events: AgentStreamEvent[]; sessionId: string }) {
  const elementRef = useRef<HTMLDivElement | null>(null)
  const terminalRef = useRef<Terminal | null>(null)
  const writtenRef = useRef(0)

  useEffect(() => {
    if (!elementRef.current) return
    const terminal = new Terminal({
      cursorBlink: false,
      convertEol: true,
      fontFamily: 'Consolas, "SFMono-Regular", monospace',
      fontSize: 12,
      rows: 12,
      theme: {
        background: '#0f172a',
        foreground: '#e2e8f0',
      },
    })
    terminal.open(elementRef.current)
    terminalRef.current = terminal
    terminal.writeln(`session ${sessionId}`)
    terminal.writeln(`stream ${STREAMING_BASE}/stream/sessions/${sessionId}`)
    terminal.writeln('')
    writtenRef.current = 0
    return () => {
      terminal.dispose()
      terminalRef.current = null
    }
  }, [sessionId])

  useEffect(() => {
    const terminal = terminalRef.current
    if (!terminal) return
    events.slice(writtenRef.current).forEach((event) => {
      terminal.writeln(`[${event.type}] ${streamLine(event).trimEnd()}`)
    })
    writtenRef.current = events.length
  }, [events])

  return <div ref={elementRef} className="terminal-panel" />
}

function layoutTasks(tasks: Task[], streamEvents: Record<string, AgentStreamEvent[]>): Node[] {
  const depthCache = new Map<string, number>()
  const byId = new Map(tasks.map((task) => [task.id, task]))

  const depthOf = (task: Task): number => {
    const cached = depthCache.get(task.id)
    if (cached !== undefined) return cached
    const deps = task.dependencies ?? []
    if (!deps.length) {
      depthCache.set(task.id, 0)
      return 0
    }
    const depth = Math.max(
      0,
      ...deps.map((dep) => {
        const depTask = byId.get(dep)
        return depTask ? depthOf(depTask) + 1 : 0
      }),
    )
    depthCache.set(task.id, depth)
    return depth
  }

  const rows = new Map<number, number>()
  return tasks
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((task) => {
      const depth = depthOf(task)
      const row = rows.get(depth) ?? 0
      rows.set(depth, row + 1)
      return {
        id: task.id,
        type: 'default',
        position: { x: 80 + depth * 320, y: 80 + row * 150 },
        data: {
          label: (
            <div className="task-node">
              <div className="task-node__top">
                <span
                  className="status-dot"
                  style={{ background: statusColor[task.status] ?? '#64748b' }}
                />
                <span>{task.status}</span>
              </div>
              <strong>{task.title}</strong>
              <small>{task.task_type}</small>
              <div className="node-terminal-preview">
                {(streamEvents[task.id] ?? []).slice(-3).map((event) => (
                  <span key={event.msg_id}>{streamLine(event)}</span>
                ))}
                {!(streamEvents[task.id] ?? []).length && <span>waiting for stream</span>}
              </div>
            </div>
          ),
        },
        style: {
          borderColor: statusColor[task.status] ?? '#64748b',
          borderWidth: 2,
          borderRadius: 8,
          width: 240,
        },
      } satisfies Node
    })
}

function buildEdges(tasks: Task[]): Edge[] {
  const ids = new Set(tasks.map((task) => task.id))
  return tasks.flatMap((task) =>
    (task.dependencies ?? [])
      .filter((dep) => ids.has(dep))
      .map((dep) => ({
        id: `${dep}->${task.id}`,
        source: dep,
        target: task.id,
        animated: task.status === 'running' || task.status === 'leased',
        style: { stroke: '#64748b', strokeWidth: 2 },
      })),
  )
}

function formatTime(value: string | null) {
  if (!value) return 'never'
  return new Date(value).toLocaleString()
}

function capabilityAgent(agent: Agent) {
  const value = agent.capabilities?.agent
  if (typeof value === 'string') return value
  if (agent.name === 'silicon-cc') return 'scc'
  if (agent.agent_type === 'claude_code') return 'scc'
  return agent.agent_type
}

function displayAgentType(agentType: string) {
  if (agentType === 'claude_code') return 'scc'
  return agentType
}

function App() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [events, setEvents] = useState<EventItem[]>([])
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [streamEvents, setStreamEvents] = useState<Record<string, AgentStreamEvent[]>>({})
  const [showCreate, setShowCreate] = useState(false)
  const [agentTemplate, setAgentTemplate] = useState<AgentTemplate | null>(null)
  const [agentName, setAgentName] = useState('')
  const [form, setForm] = useState<CreateTaskForm>(emptyForm)
  const [showBroadcast, setShowBroadcast] = useState(false)
  const [broadcastForm, setBroadcastForm] = useState<BroadcastForm>(emptyBroadcast)
  const [gatewayHealth, setGatewayHealth] = useState<GatewayHealth | null>(null)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [layout, setLayout] = useState<LayoutConfig>({
    mode: "grid",
    sortBy: "status",
    groupBy: "none",
  })
  const [stages, setStages] = useState<StageState[]>([
    { name: "论证", round: 0, maxRounds: 2, status: "pending", participants: [], deliverables: [{ label: "署名意见", done: false }] },
    { name: "决策", round: 0, maxRounds: 1, status: "pending", participants: [], deliverables: [{ label: "决策文档", done: false }] },
    { name: "计划", round: 0, maxRounds: 1, status: "pending", participants: [], deliverables: [{ label: "行动计划", done: false }, { label: "Handoff", done: false }] },
    { name: "实施", round: 0, maxRounds: 5, status: "pending", participants: [], deliverables: [{ label: "代码", done: false }, { label: "测试", done: false }] },
    { name: "验收", round: 0, maxRounds: 1, status: "pending", participants: [], deliverables: [{ label: "老板确认", done: false }] },
  ])
  const [currentStage, setCurrentStage] = useState<StageName | null>(null)
  const [sessionEvents, setSessionEvents] = useState<Record<string, AgentStreamEvent[]>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedTask = useMemo(
    () => tasks.find((task) => task.id === selectedTaskId) ?? null,
    [selectedTaskId, tasks],
  )

  const activeSession = useMemo(
    () => gatewayHealth?.sessions?.find((session) => session.session_id === activeSessionId) ?? null,
    [activeSessionId, gatewayHealth],
  )

  const nodes = useMemo(() => layoutTasks(tasks, streamEvents), [streamEvents, tasks])
  const edges = useMemo(() => buildEdges(tasks), [tasks])

  const loadTasks = useCallback(async () => {
    const [taskRows, agentRows, gateway] = await Promise.all([
      api<Task[]>('/tasks'),
      api<Agent[]>('/agents'),
      streamingApi<GatewayHealth>('/health').catch(() => null),
    ])
    setTasks(taskRows)
    setAgents(agentRows)
    setGatewayHealth(gateway)
  }, [])

  const refresh = useCallback(async () => {
    try {
      setError(null)
      await loadTasks()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [loadTasks])

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0)
    const timer = window.setInterval(() => void refresh(), 3000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
    }
  }, [refresh])

  useEffect(() => {
    if (!selectedTaskId) {
      return
    }
    let cancelled = false
    const loadEvents = async () => {
      try {
        const rows = await api<EventItem[]>(`/events?task_id=${selectedTaskId}`)
        if (!cancelled) setEvents(rows)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      }
    }
    void loadEvents()
    const timer = window.setInterval(loadEvents, 3000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [selectedTaskId])

  useEffect(() => {
    if (!selectedTask) return
    const sessionId = selectedTask.id
    const source = new EventSource(`${STREAMING_BASE}/stream/sessions/${sessionId}`)
    source.addEventListener('agent_output', (message) => {
      try {
        const event = JSON.parse((message as MessageEvent).data) as AgentStreamEvent
        setStreamEvents((current) => ({
          ...current,
          [sessionId]: [...(current[sessionId] ?? []), event].slice(-200),
        }))
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    })
    source.onerror = () => {
      const warningEvent: AgentStreamEvent = {
        session_id: sessionId,
        msg_id: `local-${Date.now()}`,
        agent_id: 'canvas',
        type: 'warning',
        payload: { message: 'stream disconnected; browser will retry' },
        timestamp: new Date().toISOString(),
      }
      setStreamEvents((current) => ({
        ...current,
        [sessionId]: [
          ...(current[sessionId] ?? []),
          warningEvent,
        ].slice(-200),
      }))
    }
    return () => source.close()
  }, [selectedTask])

  useEffect(() => {
    if (!activeSessionId) return
    const source = new EventSource(`${STREAMING_BASE}/stream/sessions/${activeSessionId}`)
    source.addEventListener('agent_output', (message) => {
      try {
        const event = JSON.parse((message as MessageEvent).data) as AgentStreamEvent
        setSessionEvents((current) => ({
          ...current,
          [activeSessionId]: [...(current[activeSessionId] ?? []), event].slice(-300),
        }))
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    })
    return () => source.close()
  }, [activeSessionId])

  const onConnect = useCallback(
    async (connection: Connection) => {
      if (!connection.source || !connection.target) return
      const target = tasks.find((task) => task.id === connection.target)
      if (!target) return
      const dependencies = Array.from(new Set([...(target.dependencies ?? []), connection.source]))
      setTasks((current) =>
        current.map((task) => (task.id === target.id ? { ...task, dependencies } : task)),
      )
      try {
        await api<Task>(`/tasks/${target.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ dependencies }),
        })
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        await refresh()
      }
    },
    [refresh, tasks],
  )

  const onCreate = async () => {
    setSaving(true)
    setError(null)
    try {
      const requiredCapabilities = parseJsonField(form.required_capabilities, {})
      const acceptanceCheck = parseJsonField(form.acceptance_check, { type: 'manual' })
      const task = await api<Task>('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          task_type: form.task_type,
          priority: 100,
          max_attempts: 3,
          dependencies: [],
          required_capabilities: requiredCapabilities,
          acceptance_check: acceptanceCheck,
          payload: {
            instruction: form.instruction,
            context: { mode: 'inline' },
          },
          created_by: 'canvas',
        }),
      })
      setSelectedTaskId(task.id)
      setShowCreate(false)
      setForm(emptyForm)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const openAgentTemplate = (template: AgentTemplate) => {
    setAgentTemplate(template)
    setAgentName(template.defaultName)
  }

  const registerTemplateAgent = async () => {
    if (!agentTemplate) return
    setSaving(true)
    setError(null)
    try {
      await api('/agents/register', {
        method: 'POST',
        body: JSON.stringify({
          name: agentName,
          agent_type: agentTemplate.agent_type,
          host_id: agentName,
          os: 'unknown',
          max_concurrency: 1,
          capabilities: agentTemplate.capabilities,
        }),
      })
      setAgentTemplate(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const toggleBroadcastAgent = (agentId: string) => {
    setBroadcastForm((current) => ({
      ...current,
      selectedAgentIds: current.selectedAgentIds.includes(agentId)
        ? current.selectedAgentIds.filter((id) => id !== agentId)
        : [...current.selectedAgentIds, agentId],
    }))
  }

  const sendBroadcast = async () => {
    setSaving(true)
    setError(null)
    try {
      const selectedAgents = agents.filter((agent) =>
        broadcastForm.selectedAgentIds.includes(agent.id),
      )
      const requiredNames = selectedAgents.map((agent) => agent.name)
      const response = await api<SessionCreateResponse>('/sessions', {
        method: 'POST',
        body: JSON.stringify({
          goal: broadcastForm.goal,
          invite: {
            capabilities: {},
            required_names: requiredNames,
            preferred_names: requiredNames,
            min_count: Math.max(1, requiredNames.length),
            role: 'participant',
          },
          cost_policy: {
            max_active_by_agent_type: {
              codex: broadcastForm.maxCodex,
              scc: broadcastForm.maxScc,
              reasonix: broadcastForm.maxReasonix,
              hermes: broadcastForm.maxHermes,
            },
            prefer_existing_participants: true,
            spawn_only_if_role_vacant: true,
          },
          owner: 'canvas',
        }),
      })
      setActiveSessionId(response.session_id)
      setShowBroadcast(false)
      setBroadcastForm(emptyBroadcast)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const finishSession = async () => {
    if (!activeSessionId) return
    setSaving(true)
    setError(null)
    try {
      const message = {
        type: 'session_done',
        outcome: 'success',
        summary: 'Session closed from Canvas.',
      }
      await streamingApi(`/sessions/${activeSessionId}/message`, {
        method: 'POST',
        body: JSON.stringify(message),
      })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const publishMockStream = async () => {
    if (!selectedTask) return
    const sessionId = selectedTask.id
    const event: AgentStreamEvent = {
      session_id: sessionId,
      msg_id: crypto.randomUUID(),
      agent_id: selectedTask.lease_owner ?? 'mock-agent',
      type: 'text',
      payload: { content: `mock stream ${new Date().toLocaleTimeString()}` },
      timestamp: new Date().toISOString(),
    }
    try {
      await streamingApi(`/sessions/${sessionId}/events`, {
        method: 'POST',
        body: JSON.stringify(event),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <GitBranch size={22} />
          <div>
            <h1>UnionAgents</h1>
            <span>Phase 2 Canvas</span>
          </div>
        </div>

        <button className="primary-button" onClick={() => setShowCreate(true)}>
          <CirclePlus size={18} />
          New task
        </button>
        <button className="primary-button broadcast-button" onClick={() => setShowBroadcast(true)}>
          <Megaphone size={18} />
          Broadcast
        </button>

        <section>
          <h2>Task types</h2>
          <div className="palette">
            {taskTypes.map((type) => (
              <button
                key={type}
                draggable
                onDragStart={(event) => event.dataTransfer.setData('task-type', type)}
                onClick={() => {
                  setForm({ ...emptyForm, task_type: type })
                  setShowCreate(true)
                }}
              >
                {type}
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="section-title">
            <h2>Agent templates</h2>
            <Play size={16} />
          </div>
          <div className="palette">
            {agentTemplates.map((template) => (
              <button
                key={template.label}
                draggable
                onDragStart={(event) =>
                  event.dataTransfer.setData('agent-template', template.label)
                }
                onClick={() => openAgentTemplate(template)}
              >
                {template.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="section-title">
            <h2>Agents</h2>
            <Bot size={16} />
          </div>
          <div className="agent-list">
            {agents.map((agent) => (
              <div key={agent.id} className="agent-row">
                <span
                  className={`agent-light ${agent.status === 'online' ? 'online' : 'offline'}`}
                />
                <div>
                  <strong>{agent.name}</strong>
                  <small>
                    {displayAgentType(capabilityAgent(agent))} / {agent.os}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </section>
      </aside>

      <section className="canvas-panel">
        <header className="topbar">
          <div>
            <strong>{tasks.length} tasks</strong>
            <span>{API_BASE}</span>
            <span>{STREAMING_BASE}</span>
          </div>
          <div className="topbar-actions">
            <div className="cost-guard">
              <ShieldCheck size={15} />
              <span>Codex {gatewayHealth?.cost_guard?.codex?.active ?? 0}/1</span>
              <span>SCC {gatewayHealth?.cost_guard?.scc?.active ?? 0}/1</span>
              <span>Reasonix {gatewayHealth?.cost_guard?.reasonix?.active ?? 0}/2</span>
            </div>
            <button className="ghost-button" onClick={() => void refresh()}>
              {loading ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}
              Refresh
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner">
            <AlertTriangle size={18} />
            <span>{error}</span>
            <button onClick={() => setError(null)}>
              <X size={16} />
            </button>
          </div>
        )}

        <div
          className="flow-wrap"
          onDrop={(event) => {
            event.preventDefault()
            const type = event.dataTransfer.getData('task-type')
            const agentLabel = event.dataTransfer.getData('agent-template')
            if (type) {
              setForm({ ...emptyForm, task_type: type })
              setShowCreate(true)
            }
            if (agentLabel) {
              const template = agentTemplates.find((item) => item.label === agentLabel)
              if (template) openAgentTemplate(template)
            }
          }}
          onDragOver={(event) => event.preventDefault()}
        >
          <LayoutToolbar config={layout} onChange={setLayout} />
          <StagePipeline stages={stages} currentStage={currentStage} onStageClick={(s) => setCurrentStage(s)} />
          <ReactFlow
            nodes={applyLayout(nodes, layout)}
            edges={edges}
            onConnect={(connection) => {
              void onConnect(connection)
            }}
            onNodeClick={(_, node) => setSelectedTaskId(node.id)}
            fitView
          >
            <Background />
            <MiniMap nodeStrokeWidth={3} pannable zoomable />
            <Controls />
          </ReactFlow>
          <ChatInput onSend={(_msg) => { setCurrentStage("论证"); setStages(s => s.map(st => st.name === "论证" ? {...st, status: "active", round: 1} : st)); }} />
        </div>
      </section>

      <aside className={`drawer ${selectedTask || activeSessionId ? 'open' : ''}`}>
        {activeSessionId ? (
          <>
            <button className="close-button" onClick={() => setActiveSessionId(null)}>
              <X size={18} />
            </button>
            <div className="drawer-head">
              <span className="status-pill session-status">
                {activeSession?.status ?? 'active'}
              </span>
              <h2>Session</h2>
              <p>{activeSessionId}</p>
            </div>

            <dl className="task-meta">
              <div>
                <dt>Participants</dt>
                <dd>{activeSession?.participants.length ?? 0}</dd>
              </div>
              <div>
                <dt>Connections</dt>
                <dd>{activeSession?.connections ?? 0}</dd>
              </div>
            </dl>

            <section className="drawer-section">
              <h3>Participants</h3>
              <div className="session-participants">
                {(activeSession?.participants ?? []).map((agentId) => {
                  const agent = gatewayHealth?.agents?.find((item) => item.agent_id === agentId)
                  return (
                    <div key={agentId} className="session-participant">
                      <strong>{agent?.agent_name ?? agentId}</strong>
                      <small>{agent?.status ?? 'unknown'} / {agent?.agent_type ?? 'agent'}</small>
                    </div>
                  )
                })}
                {!(activeSession?.participants ?? []).length && <span>No participants yet</span>}
              </div>
            </section>

            <section className="drawer-section">
              <div className="terminal-actions">
                <h3>Session Stream</h3>
                <button className="ghost-button" ***REMOVED***d={saving} onClick={() => void finishSession()}>
                  <Square size={14} />
                  End
                </button>
              </div>
              <TerminalPanel
                key={activeSessionId}
                sessionId={activeSessionId}
                events={sessionEvents[activeSessionId] ?? []}
              />
            </section>

            <section className="drawer-section">
              <h3>Timeline</h3>
              <div className="event-list">
                {(sessionEvents[activeSessionId] ?? []).slice(-20).reverse().map((event) => (
                  <div key={event.msg_id} className="event-row info">
                    <Activity size={14} />
                    <div>
                      <strong>{String(event.payload.event_type ?? event.type)}</strong>
                      <span>{streamLine(event)}</span>
                      <small>{formatTime(event.timestamp)}</small>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : selectedTask ? (
          <>
            <button className="close-button" onClick={() => setSelectedTaskId(null)}>
              <X size={18} />
            </button>
            <div className="drawer-head">
              <span
                className="status-pill"
                style={{ background: statusColor[selectedTask.status] ?? '#64748b' }}
              >
                {selectedTask.status}
              </span>
              <h2>{selectedTask.title}</h2>
              <p>{selectedTask.description || 'No description'}</p>
            </div>

            <dl className="task-meta">
              <div>
                <dt>Type</dt>
                <dd>{selectedTask.task_type}</dd>
              </div>
              <div>
                <dt>Priority</dt>
                <dd>{selectedTask.priority}</dd>
              </div>
              <div>
                <dt>Dependencies</dt>
                <dd>{selectedTask.dependencies.length}</dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{formatTime(selectedTask.updated_at)}</dd>
              </div>
            </dl>

            <section className="drawer-section">
              <div className="terminal-actions">
                <h3>Agent Stream</h3>
                <button className="ghost-button" onClick={() => void publishMockStream()}>
                  <Play size={14} />
                  Mock
                </button>
                <button className="ghost-button" ***REMOVED***d>
                  <Square size={14} />
                  Stop
                </button>
              </div>
              <TerminalPanel
                key={selectedTask.id}
                sessionId={selectedTask.id}
                events={streamEvents[selectedTask.id] ?? []}
              />
            </section>

            <section className="drawer-section">
              <h3>Payload</h3>
              <pre>{JSON.stringify(selectedTask.payload, null, 2)}</pre>
            </section>

            <section className="drawer-section">
              <h3>Acceptance</h3>
              <pre>{JSON.stringify(selectedTask.acceptance_check, null, 2)}</pre>
            </section>

            <section className="drawer-section">
              <h3>Events</h3>
              <div className="event-list">
                {events.map((event) => (
                  <div key={event.id} className={`event-row ${event.level}`}>
                    <Activity size={14} />
                    <div>
                      <strong>{event.event_type}</strong>
                      <span>{event.message}</span>
                      <small>{formatTime(event.created_at)}</small>
                    </div>
                  </div>
                ))}
                {!events.length && (
                  <div className="empty-events">
                    <Clock3 size={16} />
                    No events yet
                  </div>
                )}
              </div>
            </section>
          </>
        ) : (
          <div className="drawer-empty">
            <CheckCircle2 size={28} />
            <span>Select a task</span>
          </div>
        )}
      </aside>

      {showCreate && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-head">
              <h2>Create task</h2>
              <button onClick={() => setShowCreate(false)}>
                <X size={18} />
              </button>
            </div>
            <label>
              Title
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <label>
              Type
              <select
                value={form.task_type}
                onChange={(event) =>
                  setForm((current) => ({ ...current, task_type: event.target.value }))
                }
              >
                {taskTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label>
              Description
              <textarea
                rows={2}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </label>
            <label>
              Instruction
              <textarea
                rows={5}
                value={form.instruction}
                onChange={(event) =>
                  setForm((current) => ({ ...current, instruction: event.target.value }))
                }
              />
            </label>
            <div className="form-grid">
              <label>
                Required capabilities JSON
                <textarea
                  rows={5}
                  value={form.required_capabilities}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      required_capabilities: event.target.value,
                    }))
                  }
                />
              </label>
              <label>
                Acceptance check JSON
                <textarea
                  rows={5}
                  value={form.acceptance_check}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, acceptance_check: event.target.value }))
                  }
                />
              </label>
            </div>
            <button
              className="primary-button"
              ***REMOVED***d={saving || !form.title.trim() || !form.instruction.trim()}
              onClick={() => void onCreate()}
            >
              {saving ? <Loader2 className="spin" size={16} /> : <CirclePlus size={16} />}
              Create
            </button>
          </div>
        </div>
      )}

      {showBroadcast && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-head">
              <h2>Broadcast session</h2>
              <button onClick={() => setShowBroadcast(false)}>
                <X size={18} />
              </button>
            </div>
            <label>
              Goal
              <textarea
                rows={4}
                value={broadcastForm.goal}
                onChange={(event) =>
                  setBroadcastForm((current) => ({ ...current, goal: event.target.value }))
                }
              />
            </label>
            <section className="drawer-section">
              <h3>Invite agents</h3>
              <div className="broadcast-agent-grid">
                {agents.map((agent) => (
                  <label key={agent.id} className="broadcast-agent">
                    <input
                      type="checkbox"
                      checked={broadcastForm.selectedAgentIds.includes(agent.id)}
                      onChange={() => toggleBroadcastAgent(agent.id)}
                    />
                    <span>
                      <strong>{agent.name}</strong>
                      <small>{displayAgentType(capabilityAgent(agent))}</small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
            <section className="drawer-section">
              <h3>Cost Guard</h3>
              <div className="form-grid">
                <label>
                  Codex max
                  <input
                    type="number"
                    min={0}
                    value={broadcastForm.maxCodex}
                    onChange={(event) =>
                      setBroadcastForm((current) => ({
                        ...current,
                        maxCodex: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                <label>
                  SCC max
                  <input
                    type="number"
                    min={0}
                    value={broadcastForm.maxScc}
                    onChange={(event) =>
                      setBroadcastForm((current) => ({
                        ...current,
                        maxScc: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                <label>
                  Reasonix max
                  <input
                    type="number"
                    min={0}
                    value={broadcastForm.maxReasonix}
                    onChange={(event) =>
                      setBroadcastForm((current) => ({
                        ...current,
                        maxReasonix: Number(event.target.value),
                      }))
                    }
                  />
                </label>
                <label>
                  Hermes max
                  <input
                    type="number"
                    min={0}
                    value={broadcastForm.maxHermes}
                    onChange={(event) =>
                      setBroadcastForm((current) => ({
                        ...current,
                        maxHermes: Number(event.target.value),
                      }))
                    }
                  />
                </label>
              </div>
            </section>
            {activeSessionId && (
              <div className="session-result">
                Active session: <strong>{activeSessionId}</strong>
              </div>
            )}
            <button
              className="primary-button"
              ***REMOVED***d={
                saving ||
                !broadcastForm.goal.trim() ||
                broadcastForm.selectedAgentIds.length === 0
              }
              onClick={() => void sendBroadcast()}
            >
              {saving ? <Loader2 className="spin" size={16} /> : <Megaphone size={16} />}
              Send broadcast
            </button>
          </div>
        </div>
      )}

      {agentTemplate && (
        <div className="modal-backdrop">
          <div className="modal small-modal">
            <div className="modal-head">
              <h2>Register agent</h2>
              <button onClick={() => setAgentTemplate(null)}>
                <X size={18} />
              </button>
            </div>
            <label>
              Agent name
              <input
                value={agentName}
                onChange={(event) => setAgentName(event.target.value)}
              />
            </label>
            <dl className="task-meta">
              <div>
                <dt>Type</dt>
                <dd>{agentTemplate.agent_type}</dd>
              </div>
              <div>
                <dt>Concurrency</dt>
                <dd>1</dd>
              </div>
            </dl>
            <section className="drawer-section">
              <h3>Capabilities</h3>
              <pre>{JSON.stringify(agentTemplate.capabilities, null, 2)}</pre>
            </section>
            <button
              className="primary-button"
              ***REMOVED***d={saving || !agentName.trim()}
              onClick={() => void registerTemplateAgent()}
            >
              {saving ? <Loader2 className="spin" size={16} /> : <Play size={16} />}
              Register
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

export default App
