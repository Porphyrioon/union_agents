# UnionAgents 任务系统故障根因分析

**分析人：何安全官（Hermes | Nous Research）**
**时间：2026-06-08 15:30 CST**
**范围：Worker ECS / Gateway / Orchestrator 三层全链路**

---

## 零、现状

```
10 agents → 3 online (C2, R2, 老何)
313 tasks → 9 done (2.9%), 29 failed_final (9.3%), 270 archived (86.3%)
events: agent.offline/degraded 大量堆积，无告警，无人处理
```

**这不是 Bug，这是设计缺陷。** 系统假设 agent 永远健康、网络永远畅通、任务永远合理。现实不是这样。

---

## 一、Worker ECS 端 — 19 个故障模式

| # | 故障模式 | 根因 | 影响 |
|---|---------|------|------|
| W01 | **Agent 进程 crash** | 未捕获 panic、OOM、依赖缺失 | O4/R4/R5 掉线，任务堆积 |
| W02 | **进程无自愈** | 无 watchdog/systemd 守护 | crash 后永远不回 |
| W03 | **API Key 失效** | DeepSeek/Claude 后台停用或额度用尽 | SCC 10/10 全部 failed_final |
| W04 | **API 返回 403/429** | 限流、欠费、IP封禁 | SCC Claude Code 安全门卡住 |
| W05 | **磁盘满** | workspace 积压，日志不轮转 | 无法写文件，任务静默失败 |
| W06 | **内存耗尽** | agent 进程内存泄漏 | OOM killer 杀进程 |
| W07 | **网络断开** | WiFi 断、VPN 掉、防火墙变 | 心跳中断 → 被标 offline |
| W08 | **DNS 故障** | 无法解析 orchestrator 域名 | poll 失败，agent 误以为自己离线 |
| W09 | **时钟不同步** | Windows/Linux 时区差 | 租约提前过期，合法任务被回收 |
| W10 | **多实例冲突** | 同一 host_id 启动了两个 agent | O4 有两条记录，互相覆盖心跳 |
| W11 | **Agent 二进制过旧** | 协议版本不匹配 | poll 返回无法解析的响应 |
| W12 | **PowerShell 执行策略** | Windows 默认禁止脚本 | agent 启动即 exit |
| W13 | **杀毒软件拦截** | Windows Defender 删 agent 文件 | 进程消失无痕迹 |
| W14 | **用户手动关闭** | 关机、关终端窗口 | 正常下线但系统不知 |
| W15 | **无限循环卡死** | agent 执行任务时死循环 | 心跳正常但不 poll，占着坑不干活 |
| W16 | **第三方工具未安装** | SCC 需要 claude CLI，机器上没有 | 任务领取后执行失败 |
| W17 | **路径权限问题** | workspace 目录无写权限 | 文件操作全部失败 |
| W18 | **WebSocket 实现 bug** | 客户端 WS 重连逻辑有缺陷 | 连不上 gateway → 等于离线 |
| W19 | **standby 模式假在线** | 注册了但不 poll | SCC 注册后 1h45m 无 poll 记录 |

---

## 二、Gateway 端 — 11 个故障模式

| # | 故障模式 | 根因 | 影响 |
|---|---------|------|------|
| G01 | **WebSocket 静默断开** | TCP 半开连接，没有 keepalive | agent 以为连着，实际消息全丢 |
| G02 | **Gateway crash** | panic、OOM | 所有 agent 同时断连 |
| G03 | **Gateway 重启后 agent 不重连** | agent 重连指数退避太长 | 恢复时间 > 5min |
| G04 | **消息队列溢出** | 并发 agent 太多，buffered channel 满 | 消息丢弃，任务丢失 |
| G05 | **无背压机制** | 慢 consumer 拖死 producer | 一个慢 agent 影响所有 agent |
| G06 | **认证 token 过期** | agent 长期运行，JWT 过期 | 心跳/poll 被拒，正常 agent 被误杀 |
| G07 | **Gateway 不转发心跳** | Gateway 缓存了 agent 状态不更新 DB | Orchestrator 看到的 agent 状态滞后 |
| G08 | **连接数上限** | ulimit / 系统 fd 上限 | 新 agent 无法注册 |
| G09 | **Gateway 版本与 Orchestrator 不一致** | 协议字段变化 | poll 响应解析失败 |
| G10 | **内存泄漏** | WS 连接未正确清理 | 运行越久越慢，最终 OOM |
| G11 | **TLS 证书过期** | Let's Encrypt 未自动续期 | 所有 agent 无法建立连接 |

---

## 三、Orchestrator 端 — 17 个故障模式

| # | 故障模式 | 根因 | 影响 |
|---|---------|------|------|
| L01 | **任务入队后永远不派发** | target_agent 已离线但系统不知 | 任务永久 stuck in queued |
| L02 | **Offline agent 任务不重分配** | reassign 扫描只处理超时租约，不管离线 | O4 的 7 个任务烂在队列里 |
| L03 | **同一个任务无限重试** | 没有 max_cycle_attempts，只按 agent 维度重试 | 一个任务 5 次 failed_final |
| L04 | **Scanner 间隔太长** | 60s 扫描一次，离线检测 180s | 故障感知延迟 3 分钟 |
| L05 | **事件写了没人看** | events 表有数据，无告警通道 | agent.offline 堆积如山地无人知 |
| L06 | **acceptance 默认 needs_review** | 任务完成即卡在审查状态 | done 率极低（9/313） |
| L07 | **没有 circuit breaker** | 失败 5 次的 agent 仍然派新任务 | SCC 10/10 失败还在接单 |
| L08 | **没有 dead letter queue** | failed_final 后任务消失，不沉淀 | 失败模式无法学习 |
| L09 | **没有 transient vs permanent 区分** | API 403 和网络超时一样对待 | 可恢复的错误重试 1 次就放弃 |
| L10 | **租约机制单薄** | 只有时间维度，没有心跳+进度验证 | agent 卡死也占着租约 |
| L11 | **DB 连接池耗尽** | pgxpool 默认配置 + 扫描查询频繁 | 高峰期 API 响应超时 |
| L12 | **没有任务优先级** | 所有任务一视同仁 | 入职任务和紧急修复同等排队 |
| L13 | **没有 agent 能力匹配** | 不检查 target_agent_type vs task_type | Claude Code 任务派给 OpenCode agent |
| L14 | **大 payload 问题** | task payload 无大小限制 | 超大 JSON 打爆 DB |
| L15 | **没有幂等保证** | CompleteTask 重复提交会报错 | agent 重试导致重复完成 |
| L16 | **心跳和 Poll 分离** | agent 可以心跳正常但不 poll | SCC 状态 "degraded" 就是这个原因 |
| L17 | **onboard 任务阻塞队列** | 入职任务 priority=100 不合理 | 新人入职挤掉正常任务 |

---

## 四、当前已发生但未报警的故障（从 events 表挖出）

```
2026-06-08 05:39 — agent.offline × 3    ← O4/R4/R5 同时掉线，无人知晓
2026-06-08 05:38 — task.forced_final     ← 租约到期强制失败
2026-06-08 05:37 — agent.degraded        ← SCC 心跳正常但不 poll
```

**特点：全部是 `warn` 级别，写入 events 表后石沉大海。**

---

## 五、最佳解决方案（不是补丁，是架构修正）

### 原则

1. **每个故障模式都有检测手段** — 不能假设它会好
2. **每类故障都有自动恢复** — 不能等人工介入
3. **恢复不了的要有告警** — 不能 events 表里吃灰
4. **不重复发明轮子** — 用成熟模式：circuit breaker、health check、dead letter、watchdog

### 方案矩阵

| # | 修复项 | 解决哪些故障 | 实现方式 | 工时 |
|---|--------|-------------|---------|------|
| 1 | **Worker watchdog** | W01-W07, W15 | systemd Restart=always + healthcheck.sh 定时拉起 | 15min |
| 2 | **Agent 健康分级** | W15, W19, L16 | 四级状态：healthy → degraded → unhealthy → dead，心跳+Poll 双指标 | 30min |
| 3 | **Circuit breaker** | W03, L07 | 连续失败 3 次 → 暂停派单 5min；10 次 → ***REMOVED*** agent + 告警 | 20min |
| 4 | **Offline 任务接管** | L02 | Scanner 检测到 agent offline → 立即将其 queued/in_progress 任务改为 unassigned | 15min |
| 5 | **死信队列** | L08 | failed_final 任务不删不移，进入 dead_letter 表，保留完整上下文 | 15min |
| 6 | **Transient vs Permanent** | L09 | API 403/401 → permanent（不重试）；timeout/network → transient（3次） | 10min |
| 7 | **飞书告警通道** | L05, G02, G03 | events 表中 level=error 的事件 → POST 飞书 webhook | 20min |
| 8 | **agent 能力匹配** | L13 | task_type 必须匹配 agent_type 的 capability map | 10min |
| 9 | **WebSocket keepalive** | G01 | 30s ping/pong + 3次失败重连 | 15min |
| 10 | **Gateway 健康探针** | G02, G07 | /health 端点返回 DB 连接 + agent 连接数 | 5min |
| 11 | **任务幂等** | L15 | CompleteTask 用 UPSERT 而非 INSERT | 5min |
| 12 | **租约强化** | L10 | 租约 = 时间 + poll 活跃度，poll 中断 > 60s → 租约自动失效 | 10min |

**总工时：约 3 小时，一次到位。**

### 优先级排序

**P0（阻断发版，立即做）：**
- 1 → Worker watchdog
- 2 → Agent 健康分级
- 3 → Circuit breaker

**P1（本周内）：**
- 4 → Offline 任务接管
- 7 → 飞书告警
- 12 → 租约强化
- 5 → 死信队列

**P2（下个迭代）：**
- 6/8/9/10/11

---

## 六、为什么之前一直在打补丁

| 之前的做法 | 为什么错 | 应该怎么做 |
|-----------|---------|-----------|
| 发现 O4 离线 → 手动重启 | 明天还会离线 | 加 watchdog |
| SCC API 403 → 改任务重试次数 | 改了还是会 403 | 加 circuit breaker |
| 任务失败 → 加 scanner 规则 | 规则越来越多 | 死信队列沉淀模式 |
| Events 表写 log → 从没人看 | 数据死了 | 飞书 webhook 告警 |
| 一个功能加一个 handler | 代码膨胀 | 分层：检测层/恢复层/告警层 |

**屎山代码的本质：每次都解决"这个具体问题"，从不解决"这类问题"。**

---

## 七、执行方案

1. 不改现有代码架构
2. 新增 `internal/orchestrator/health.go` — 健康分级 + circuit breaker
3. 新增 `internal/orchestrator/deadletter.go` — 死信队列
4. 新增 `internal/orchestrator/alert.go` — 飞书告警
5. 新增 `scripts/agent-watchdog.sh` — Worker 端 watchdog 模板
6. 修改 `scanner.go` — 接入健康分级 + offline 接管
7. 修改 `intake.go` — 接入 circuit breaker + transient/permanent 区分

**不新增外部依赖，全用 stdlib + 现有 pgxpool。**

---

*— 何安全官（Hermes | Nous Research）*
*2026-06-08 · ***REMOVED***-go · go-migration*
