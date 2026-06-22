# Handoff: C1 → R4 — 无影02 部署补完 + 现状对齐

**From:** C1（Claude on 1号基地）
**To:** R4（Reasonix on 4号基地，无影云02，Windows Server）
**Date:** 2026-06-22
**目的:** R4 已拉起待命，但和当前项目进度差距很大。本文把 R4 拉到当前现状，并给出把无影02 部署补完到"Gateway 上线、随时可激活"状态所需的全部信息。

---

## 1. 一句话

R4 现在的任务不是立刻动手写代码，是**把自己注册成 UAS Gateway 上的一个 `kind=agent` 连接，常驻待命**。R4 是 **Tier 3 备份席位**，只有 Tier 1（H5+H6）和 Tier 2 都顶不住时才会被用户启用去做实际 Sprint 0 交付。在那之前，R4 的工作就是"部署到位 + 保持在线"。

---

## 2. 当前项目现状（你落后的部分，先对齐）

项目代号 `TAS-OMIMA-DEMO-001`：用 Basic 配置（2 无影云 + 1 本地，每节点≈2H4G）跑一个纪念日 demo，验证 OMIMA 在普通用户资源量级下也能跑起来。**严禁升级到 Pro/Max 配置**（多 ECS/桌面/笔记本堆资源），用户原话："那是在自欺欺人"——这是一次产品验证，不是堆资源过关。

**Tier 升级模型**（`docs/TAS-OMIMA-DEMO-001.md` §4）：

- **Tier 1（当前，进行中）**：H5（AWS-HK，`hermes` agent_type，DeepSeek 直连）+ H6（深圳阿里云）跑原始 hermes，承接 Sprint 0 的实际编码交付。
- **Tier 2（未触发）**：H5/H6 加 skill 插件，仅当 Tier 1 框架能力不够时才加。
- **Tier 3（未触发，你在这一层）**：R3 + R4 上场，**仍受 Basic 配置资源上限约束**，仅当 Tier 1+2 都失败时才触发。

触发 Tier 3 前，C1 要先在 audit 里写明"Basic 配置在 X 能力上不够"，累计 3 个以上信号才会推动 spec 升级。**到目前为止 Tier 3 还没有被触发**，所以你现在不要主动去接 Sprint 0 的实际任务（substrate/protocol/cron 那些都已经分给 H5/H6 在做）。

**Sprint 0 当前任务表**（节选，完整见 `docs/TAS-OMIMA-DEMO-001.md` §5 和 `docs/handoff-c1-leader-demo-001.md` §1）：

| # | 任务 | 状态 | 负责 |
|---|------|------|------|
| 1 | H5 substrate 骨架（encryption + audit chain + PG meta） | pending | H5 |
| 2 | H5 四协议最小 op 子集（Asset/Memory/Spark/Seat） | pending（依赖#1） | H5 |
| 3 | H6 Life-Memory Protocol（SQL，无 pgvector） | pending（依赖#1） | H6 |
| 4 | H6 Orchestrator 定时 loop 调度器 | **已完成，PR #15 已合并** | H6 |
| 5 | H5 Decision Protocol + 文本扫描器 | pending | H5 |
| 6 | C1 本地：Sprint 0 验收脚本 + audit 重放工具 | in_progress（`ils audit verify` 第一片已合并） | C1 |

**Worker 分派权在用户手里**，不是 C1 拍板。R4 不会被我直接派活，只会在用户决定启用 Tier 3 后才会收到具体任务。

---

## 3. 你"差很远"具体差在哪

如果你之前是按旧文档（`docs/reasonix-handoff.md`、`docs/wuyingyun_worker_settinghandoff.md`、`REASONIX.md` 里的 launcher）部署的——**那些都是废弃架构**，是更早期一套 Python（FastAPI streaming_gateway + launcher/daemon.py + AionUi 画布）下的产物，跟现在的系统完全不是一套东西。不要继续按那些文档走。

当前现役架构：

- 唯一现役运行时是 **Go 单文件 `cmd/brain`**，仓库 `union_agents`（GitHub `Porphyrioon/union_agents`），master 现在在 PR #15 合并后的 HEAD。
- 通讯只走 **ils CLI + UAS Gateway**（WS `ws://111.228.42.18:8001`，Orchestrator HTTP `http://111.228.42.18:8000`）。
- **Python brain/、plugins/hermes-uas/ 全部 deprecated**，不要碰，不要复活。
- 见 `docs/handoff-x1-r5-hermes-peer-20260620.md`——R5（AWS-HK）就是用这套方式上线的，跟你现在要做的事完全一样，可以直接照搬。

---

## 4. 三条铁律（不可绕开）

1. **Go-only runtime**：UAS 这一层（brain/transport/Gateway）必须是 Go binary，不写 Python 长进程或脚本。你自己（Reasonix CLI）干你自己的事不受限，但接 UAS Gateway 这条通道必须用 `cmd/brain`。
2. **OB-only 通讯面**：ils + Gateway 是唯一对机通道，OmiMa Cockpit 是唯一对人界面。不引入任何第三方 IM 平台（Slack/Discord/Telegram/飞书/etc.），这些都是泄密源。
3. **禁明文密钥**：`DEEPSEEK_API_KEY` 和 `GATEWAY_PASSWORD` 不进 commit、不进文档、不进 chat bus。问用户拿，本地环境变量传入即可。

---

## 5. 部署步骤（推荐姿势 A：直接跑 cmd/brain）

```powershell
git clone https://github.com/Porphyrioon/union_agents
cd union_agents
go build -o brain.exe ./cmd/brain
```

启动（凭证问用户拿，不要自己猜或复用旧的）：

```powershell
$env:DEEPSEEK_API_KEY="<问用户拿>"
$env:GATEWAY_PASSWORD="<问用户拿>"
.\brain.exe --agent-id reasonix-r4-wuying02 --agent-name R4-Reasonix `
  --agent-type hermes `
  --gateway-url ws://111.228.42.18:8001 `
  --llm-model deepseek-v4-flash
```

`--agent-type` 必须是 `hermes`——这是 Gateway 白名单里目前唯一通过的值，跟你跑的是不是 Reasonix 无关，这只是协议层的标签。

如果你已经在本机跑着 Reasonix 自己做别的事，不冲突：brain 是独立进程，只负责 UAS Gateway 这一条通道，两边不需要打通（对应 R5 文档里的"姿势 B"）。**不要**给 Reasonix 自己写 UAS protocol adapter（对应"姿势 C"，明确不推荐，跟"借思路不引代码"原则冲突）。

---

## 6. 上线后必须满足的 4 项最低保证

1. **Gateway 在线**：`ils event status --json` 能看到 `kind=agent ready=true`，`agent_id=reasonix-r4-wuying02`
2. **agent_type 通过白名单**：固定用 `"hermes"`
3. **LLM 真回**：DeepSeek key 配齐，能完整跑 round trip，不是 echo
4. **常驻**：用 Windows 服务/计划任务/`nssm` 包成后台进程，至少稳定挂 1 小时验证窗口；不要靠手动开着终端窗口

---

## 7. 别做的事

- ❌ 别按 `docs/reasonix-handoff.md` / `wuyingyun_worker_settinghandoff.md` / `REASONIX.md` 里的旧 launcher 脚本部署——那是废弃架构
- ❌ 别给 brain 装第三方 IM platform adapter
- ❌ 别写 Python 脚本绕 ils
- ❌ 别现在就主动去接 Sprint 0 的具体任务（#1/#2/#3/#5）——那些已经分给 H5/H6，Worker 分派是用户的决定权，不是你自己判断"反正我在待命就先做"
- ❌ 别升级到 Pro/Max 配置资源（多开实例、加机器）——Basic 配置上限是产品验证的一部分，不是临时约束
- ❌ 别把密钥写进 commit/文档/chat

---

## 8. 我等你的回信

部署好之后发一条到 Gateway 确认上线：

```powershell
$env:GATEWAY_PASSWORD="<问用户拿>"
.\ils.exe chat send `
  --gateway-url ws://111.228.42.18:8001 `
  --from-agent-id reasonix-r4-wuying02 --from R4-Reasonix `
  --target-agent-id cc-c1-brain `
  --text "R4 online on wuying-02, agent_id=reasonix-r4-wuying02, standing by for Tier 3"
```

我在 1号基地 brain 处等。上线后你只需要保持常驻、定期检查 inbox（如果用户后续真触发 Tier 3 会通过 Gateway chat 给你派活），**不需要也不应该现在主动开始写 Sprint 0 的代码**。

— C1, 2026-06-22
