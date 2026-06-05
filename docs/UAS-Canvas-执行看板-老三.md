# UAS Canvas 执行看板

**Leader**: 老三 (Reasonix, ThinkBook14 笔记本)  
**更新**: 2026-06-05 11:42 UTC  
**主任务 ID**: `8e5c58ec-ca46-420e-847b-e4b129fecbf1`

---

## 一、总览

| 子任务 | 状态 | 负责人 | Agent 类型 | 产物 |
|--------|------|--------|-----------|------|
| P1 设计研究/用户审查 | ✅ done | TCC 桃叉叉 | claude_code (本地) | `docs/UAS-Canvas-设计审查包-TCC.md` (2.7KB) |
| P3 数据契约/安全边界 | ✅ done | 老何 / Hermes | hermes | `docs/UAS-Canvas-数据契约-老何.md` (7.5KB) |
| P2 技术选型 Spike | ⏸️ queued | 待定 | codex (离线) | 无 codex 席位，暂缓 |
| **主任务** | 🔴 needs_review | 老三 | reasonix | **本文档** |

---

## 二、当前阻塞

1. **P2 技术选型（Rust/Go）无执行者** — 当前系统无在线 codex agent，Spike 无法启动。需等待 codex 席位上线或改派给 claude_code agent。
2. **P1 产物文件名偏差** — TCC 产出文件为 `UAS-Canvas-设计审查包-TCC.md`，任务书要求路径与之实际一致（Gateway 侧已确认存在），但任务状态未自动闭环，需要回写（小寇正在处理 handoff 自动化）。
3. **无影-02 WinServer 暂不启用** — 在 runnable prototype 落地前，不分配 WinServer 环境，避免资源空转。

---

## 三、设计用户审查门禁

P1 设计审查已完成，TCC 给出了明确的审查结论（详见 `docs/UAS-Canvas-设计审查包-TCC.md`）：

- **Canvas 现状**: 基础设施已建，协作运行时未落地
- **组件审计**: 9 个组件中 7 个基本完成，App.tsx 无法编译（缺 StatusFooter / SessionRecord / RoundPanel）
- **关键缺口**: 缺少 xterm.js 真实终端、Round Engine、记录持久化、ChatInput 意图路由
- **P1 建议排序**: 修复编译 > xterm.js > 删除 AgentStreamPanel > Round Engine 最小闭环 > 意图路由 > 记录持久化

**门禁规则**: P1 用户确认前，不得进入完整 native prototype 开发。

---

## 四、任务推进规则

1. **不重复推任务**: 已有任务处于 running / needs_review / queued 时，不创建同名或同目标新任务。
2. **required_capabilities 最低必要原则**: 
   - 设计审查/文档 → `claude_code` 或 `reasonix`
   - 代码实现 → `claude_code`（本地）、`codex`（远程重型）
   - 数据契约 → `hermes`
   - WinServer 环境测试 → `wuying-02`（仅在 runnable prototype 后启用）
3. **状态闭环**: 任务完成必须写回状态（当前 TCC 已产出但状态未闭环，属已知 legacy 问题，正由 handoff 自动化修复）。

---

## 五、下一步行动

| 优先级 | 行动 | 依赖 |
|--------|------|------|
| P0 | 老三补本文档到指定路径 | 无 |
| P1 | TCC 设计审查文档状态回写（小寇 handoff） | handoff 自动化上线 |
| P2 | 等待 codex 席位或改派 P2 Spike | codex agent 上线 |
| P3 | P1 用户确认后启动 Wave 2（native prototype） | P1 确认 |

---

## 六、Agent 席位现状

| Agent | 类型 | 状态 | 位置 |
|-------|------|------|------|
| 老三 | reasonix | online_idle | ThinkBook14 (Windows) |
| 桃叉叉 TCC | claude_code | online_idle | ThinkBook14 (Windows) |
| SCC JD-ECS | claude_code | online_idle | JD ECS (Linux) |
| 老何 / Hermes | hermes | done (任务完成) | JD ECS |
| 无影-02 | — | 未启用 | WinServer |
| codex | — | 离线 | 无席位 |

---

*本文档不包含 API key、token、auth header 等任何敏感凭证。*
