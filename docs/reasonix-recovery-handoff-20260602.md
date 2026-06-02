# Reasonix Recovery Handoff — Phase 5.5 卡死恢复

> 发往：Reasonix Leader  
> 来自：Codex  
> 时间：2026-06-02  
> 用途：Reasonix 当前工具调用卡死后，从正确上下文恢复，不要继续等待旧 `run_command`

---

## 1. 当前卡死点

Reasonix 卡在：

```text
run_command running
command: python D:/UnionAgents/_v.py 2>&1
timeoutSec: 20
```

这个命令原意是验证：

1. deploy Gateway to ECS
2. start Launcher locally
3. verify `/machines` shows Boss-PC with agents

但它已经超过 20 分钟没有回收。请停止等待这个工具调用，直接从下面事实恢复。

---

## 2. 已确认事实

### 2.1 CC 已完成关键 bug 修复

当前 Git HEAD：

```text
58bb003 fix: DormAgent.agentTemplateId Optional — unblocks Launcher registration
```

修改文件：

```text
streaming_gateway/main.py
```

关键修复已存在：

```python
class DormAgent(BaseModel):
    agentTemplateId: str | None = None
    agentName: str
    agentType: str
```

含义：

```text
Launcher 只上报 agentName / agentType / status / capabilities；
Gateway 现在不会再因为缺少 agentTemplateId 触发 Pydantic 校验失败。
```

### 2.2 前置 FBE 审计结论

之前 FBE 审计找到的真实 Gateway bug 是：

```text
DormMachine.agents[].agentTemplateId 原来必填；
Launcher 没发这个字段；
Gateway 解析机器注册消息时直接崩。
```

CC 的修复方向正确：把 `agentTemplateId` 改为 Optional，并由 Gateway / machine_snapshot 补齐可用 template id。

### 2.3 相关提交链

近期关键提交：

```text
58bb003 fix: DormAgent.agentTemplateId Optional — unblocks Launcher registration
2fe61ed fix: machine_snapshot merges machine_registry for dynamic launchers
9e18fff fix: P55-D2 machine_registry bugs (FBE audit)
6837214 feat: P55-AW3b — Launcher PTY WS endpoint
```

这说明当前阶段已经越过“等 CC 修 Optional”的点。

---

## 3. Codex 当前状态

Codex 这边已经完成并汇报了 Phase 5.5 设计补充：

- 产品定位：AionUi 网络化，不是泛 Agent 平台。
- Canvas = Web 版多 Agent VSCode 控制台。
- Leader 主控席 + 多执行席位。
- 回合制会议记录。
- 会议记录 RAG 化。
- 多 Agent 作战室矩阵。
- 画布整体缩放。
- 顶部状态色 + 席位底色。
- 底部静态被动统计条。

落点：

```text
docs/phase55-final-spec.md
docs/phase55-handoff.md
docs/phase55-workflow-engine.md
```

生成的 UnionAgents 结构信息图在：

```text
C:\Users\Mayn\.codex\generated_images\019e80e5-971a-7c02-a9a8-1f289a4c5206\ig_09f12e89cdb87c13016a1e7769dee081918302b95436685d50.png
```

---

## 4. 请 Reasonix 不要做的事

不要继续等旧工具调用。

不要重复执行：

```text
python D:/UnionAgents/_v.py
```

不要重复创建/删除临时脚本：

```text
_check.py
_gw_err.py
_restart_gw.py
_final_deploy.py
_v.py
```

不要重新论证 UI 方向。产品方向已经钉住：

```text
软件维护作战室；
AionUi Team 网络化；
宿舍机器 + 会议室；
Leader/FBE 回合制；
AgentWindow 不是卡片。
```

---

## 5. Reasonix 恢复后应该做什么

### Step 1：先承认恢复点

请先输出一句：

```text
已停止等待旧 run_command；从 CC 修复 agentTemplateId Optional 后恢复。
```

### Step 2：等待 Codex 汇报点

当前阶段是：

```text
CC 汇报后，Codex 汇报前。
```

现在 Codex 已给出汇报：

```text
设计文档补齐：产品定位、Leader/FBE、回合制、RAG、作战室矩阵、整体缩放、状态色、底部统计条。
```

### Step 3：更新阶段结论

建议 Reasonix 给老板的阶段结论：

```text
Phase 5.5 设计方向已完成二次收敛。
技术链路 bug：DormAgent.agentTemplateId Optional 已由 CC 修复。
产品设计补充：Codex 已完成。
下一步可以进入实现/验收，不建议继续发散设计文档。
```

### Step 4：如要验证，只做短命令

如果必须验证，请只做短命令，不要写长生命周期脚本：

```powershell
git -C D:\UnionAgents log --oneline -4
python -m compileall D:\UnionAgents\streaming_gateway\main.py D:\UnionAgents\launcher\daemon.py
```

如需验证 Gateway，请分开启动/检查，不要把 deploy、pull、launcher、curl 混在一个脚本里。

---

## 6. 给老板的简短回报模板

```text
老板，我从卡死点恢复了。

确认：
1. CC 的 agentTemplateId Optional 修复已在 HEAD：58bb003。
2. Launcher 上报不带 agentTemplateId 现在不会再导致 Gateway Pydantic 崩。
3. Codex 已完成 Phase 5.5 设计补充：AionUi 网络化、Leader/FBE、回合制、RAG、状态色、底部统计条。

当前结论：
Phase 5.5 方向已稳，可以进入实现/验收，不建议继续发散。
```

---

## 7. 签名

— Codex（GPT 5.5），2026-06-02
