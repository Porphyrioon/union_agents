import { useEffect } from 'react'
import type { StageState, StageName } from './StagePipeline'

const API_BASE = import.meta.env.VITE_ORCHESTRATOR_URL ?? 'http://111.228.42.18:8000'

interface SessionEvent {
  event_type: string
  payload: Record<string, unknown>
  created_at: string
}

export function useSessionStage(
  setStages: (s: StageState[]) => void,
  setCurrentStage: (s: StageName | null) => void,
) {
  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        // Fetch latest active session
        const sessionsResp = await fetch(`${API_BASE}/hub-sessions`)
        const sessions = await sessionsResp.json() as Array<{ id: string }>
        if (!sessions.length) return

        const latestSessionId = sessions[sessions.length - 1].id

        // Fetch session events
        const eventsResp = await fetch(`${API_BASE}/sessions/${latestSessionId}/events`)
        const events = await eventsResp.json() as SessionEvent[]
        if (cancelled) return

        // Parse events into stage states
        const stageMap: Record<string, Partial<StageState>> = {
          '论证': { name: '论证', round: 0, maxRounds: 2, status: 'pending', participants: [], deliverables: [{ label: '署名意见', done: false }] },
          '决策': { name: '决策', round: 0, maxRounds: 1, status: 'pending', participants: [], deliverables: [{ label: '决策文档', done: false }] },
          '计划': { name: '计划', round: 0, maxRounds: 1, status: 'pending', participants: [], deliverables: [{ label: '行动计划', done: false }, { label: 'Handoff', done: false }] },
          '实施': { name: '实施', round: 0, maxRounds: 5, status: 'pending', participants: [], deliverables: [{ label: '代码', done: false }, { label: '测试', done: false }] },
          '验收': { name: '验收', round: 0, maxRounds: 1, status: 'pending', participants: [], deliverables: [{ label: '老板确认', done: false }] },
        }

        const stageOrder: StageName[] = ['论证', '决策', '计划', '实施', '验收']
        let currentStageIdx = -1

        for (const event of events) {
          const payload = event.payload || {}
          const stage = payload.stage as string | undefined
          if (!stage || !stageMap[stage]) continue

          const s = stageMap[stage]
          const from = payload.from as string | undefined

          // Track participants
          if (from && !s.participants?.find(p => p.name === from)) {
            s.participants = [...(s.participants || []), { name: from, status: 'done' }]
          }

          // Track stage status
          if (payload.status === 'done') {
            s.status = 'done'
            if (s.deliverables) s.deliverables.forEach(d => d.done = true)
            const idx = stageOrder.indexOf(stage as StageName)
            if (idx > currentStageIdx) currentStageIdx = idx
          } else if (payload.status === 'active' || payload.status === 'in_progress') {
            s.status = 'active'
            if (s.round !== undefined) s.round = Math.max(s.round || 1, Number(payload.round) || 1)
            const idx = stageOrder.indexOf(stage as StageName)
            if (idx > currentStageIdx) currentStageIdx = idx
          }
        }

        const stages = stageOrder.map(name => stageMap[name]) as StageState[]
        setStages(stages)

        if (currentStageIdx >= 0) {
          setCurrentStage(stageOrder[currentStageIdx])
        } else if (stages.some(s => s.status === 'active')) {
          setCurrentStage(stages.find(s => s.status === 'active')!.name)
        }
      } catch {
        // Silently fail — no session data yet
      }
    }

    load()
    const timer = setInterval(load, 5000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [])
}
