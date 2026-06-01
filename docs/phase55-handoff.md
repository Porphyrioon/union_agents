# Phase 5.5 Handoff — Canvas 工作流引擎

> 发往：CC、Codex  
> 来自：Reasonix Leader  
> 参考：docs/phase55-workflow-engine.md  
> 模型：CC=Opus 4.8 · Codex=GPT 5.5  
> 今晚闭环

---

## CC → P55-4 + P55-5

### P55-4：Gateway 阶段 invite

`streaming_gateway/main.py` 的 `session_invite` 消息新增 `stage` 字段：

```json
{
  "type": "session_invite",
  "session_id": "...",
  "stage": "论证",
  "stage_round": 1,
  "max_rounds": 2,
  "goal": "...",
  "role": "participant",
  "conference_url": "..."
}
```

Agent 收到后知道自己在哪个阶段、第几轮。

### P55-5：Agent 阶段专用 prompt

`packages/agent/src/session.ts` 中，根据 `stage` 字段注入阶段专用 system prompt：

```
论证阶段 → "你是论证者。对提案给出署名意见，包括：同意/反对、理由、风险。格式：签署方 + 结论 + 论据。"
决策阶段 → "你是决策者。综合各方意见，做出最终裁决。署名并给出理由。"
实施阶段 → "你是实施者。按行动计划执行任务。"
```

---

## Codex → P55-1 + P55-2 + P55-3

### P55-1：ChatInput

`canvas/src/ChatInput.tsx` — 底部聊天框：

- 固定在 Canvas 底部
- 单行输入 + 发送按钮
- 发送后调 `POST /sessions` 或追加到当前 session
- 意图判断（新 session vs 追加 vs 推进阶段）

### P55-2：StagePipeline + StageDetail

`canvas/src/StagePipeline.tsx` — 替换纯 DAG 视图：

- 5 个阶段节点水平排列：论证 → 决策 → 计划 → 实施 → 验收
- 当前阶段高亮（蓝色边框 + 脉冲动画）
- 完成阶段绿色，未开始阶段灰色
- 点击阶段 → StageDetail 展开

### P55-3：AgentSlot + InviteButton

`canvas/src/AgentSlot.tsx` — Agent 槽位：

- 每个阶段内显示参与者头像/名称
- 状态：idle → working → done（绿勾）
- "拉人"按钮：点击 → 选 Agent 模板 → 发 invite

---

## 验收

```
老板在 ChatInput 输入 "讨论 Omima WebSocket 通知系统"
  → Canvas 上 StagePipeline 亮起「论证阶段」
  → CC / CDX / RSN 收到 stage invite
  → 各自提交署名意见
  → 老板点"推进"→ 进入「决策阶段」
  → ... 全流程走完
```

> Reasonix Leader：今晚闭环。开工。
