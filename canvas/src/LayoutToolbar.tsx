import { LayoutGrid, List, Columns, Group, type LucideIcon } from 'lucide-react'

export type LayoutMode = 'grid' | 'list' | 'compact'
export type SortBy = 'status' | 'name' | 'agent_type'
export type GroupBy = 'none' | 'status' | 'agent_type'

export interface LayoutConfig {
  mode: LayoutMode
  sortBy: SortBy
  groupBy: GroupBy
}

const modeIcons: Record<LayoutMode, LucideIcon> = {
  grid: LayoutGrid,
  list: List,
  compact: Columns,
}

interface LayoutToolbarProps {
  config: LayoutConfig
  onChange: (config: LayoutConfig) => void
}

export function LayoutToolbar({ config, onChange }: LayoutToolbarProps) {
  const modes: { mode: LayoutMode; label: string }[] = [
    { mode: 'grid', label: 'Grid' },
    { mode: 'list', label: 'List' },
    { mode: 'compact', label: 'Compact' },
  ]

  const sorts: { sortBy: SortBy; label: string }[] = [
    { sortBy: 'status', label: 'Status' },
    { sortBy: 'name', label: 'Name' },
    { sortBy: 'agent_type', label: 'Type' },
  ]

  const groups: { groupBy: GroupBy; label: string }[] = [
    { groupBy: 'none', label: 'Flat' },
    { groupBy: 'status', label: 'By Status' },
    { groupBy: 'agent_type', label: 'By Agent' },
  ]

  return (
    <div className="layout-toolbar">
      <div className="layout-group">
        {modes.map(({ mode, label }) => {
          const Icon = modeIcons[mode]
          return (
            <button
              key={mode}
              className={`layout-btn ${config.mode === mode ? 'active' : ''}`}
              title={label}
              onClick={() => onChange({ ...config, mode })}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      <div className="layout-divider" />

      <div className="layout-group">
        <Group size={14} className="layout-label-icon" />
        {groups.map(({ groupBy, label }) => (
          <button
            key={groupBy}
            className={`layout-btn small ${config.groupBy === groupBy ? 'active' : ''}`}
            onClick={() => onChange({ ...config, groupBy })}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="layout-divider" />

      <div className="layout-group">
        <span className="layout-label">Sort</span>
        {sorts.map(({ sortBy, label }) => (
          <button
            key={sortBy}
            className={`layout-btn small ${config.sortBy === sortBy ? 'active' : ''}`}
            onClick={() => onChange({ ...config, sortBy })}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Compute node positions based on layout config */
export function applyLayout(
  nodes: any[],
  config: LayoutConfig,
): any[] {
  const GAP = 20
  const NODE_W = 280
  const NODE_H = 180

  // 1. Sort
  const sorted = [...nodes].sort((a, b) => {
    if (config.sortBy === 'status') return (a.data?.status ?? '').localeCompare(b.data?.status ?? '')
    if (config.sortBy === 'name') return (a.data?.label ?? '').localeCompare(b.data?.label ?? '')
    if (config.sortBy === 'agent_type') return (a.data?.agentType ?? '').localeCompare(b.data?.agentType ?? '')
    return 0
  })

  // 2. Group
  const groups: Record<string, any[]> = {}
  if (config.groupBy === 'none') {
    groups[''] = sorted
  } else {
    for (const n of sorted) {
      const key = config.groupBy === 'status' ? (n.data?.status ?? 'unknown') : (n.data?.agentType ?? 'unknown')
      if (!groups[key]) groups[key] = []
      groups[key].push(n)
    }
  }

  // 3. Position
  const positioned: any[] = []
  let globalY = 0

  if (config.mode === 'grid') {
    // Grid: columns, auto-wrap
    const cols = 3
    let row = 0; let col = 0
    for (const n of sorted) {
      positioned.push({
        ...n,
        position: { x: col * (NODE_W + GAP), y: row * (NODE_H + GAP) },
      })
      col++
      if (col >= cols) { col = 0; row++ }
    }
  } else if (config.mode === 'list') {
    // List: vertical, grouped
    const groupKeys = Object.keys(groups)
    for (const key of groupKeys) {
      const groupNodes = groups[key]
      let groupX = 0
      for (const n of groupNodes) {
        positioned.push({
          ...n,
          position: { x: groupX, y: globalY },
        })
        groupX += NODE_W + GAP
        if (groupX > 800) { groupX = 0; globalY += NODE_H + GAP }
      }
      globalY += NODE_H + GAP + 10 // extra gap between groups
    }
  } else {
    // Compact: small grid, tight
    const cols = 4
    let row = 0; let col = 0
    for (const n of sorted) {
      positioned.push({
        ...n,
        position: { x: col * (220 + GAP), y: row * (120 + GAP) },
      })
      col++
      if (col >= cols) { col = 0; row++ }
    }
  }

  return positioned
}
