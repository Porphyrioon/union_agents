# ILS v3.0 — 铁律前置增强设计文档

## 问题诊断

### 旧架构 (v2.x)

```
飞书 ──→ Hermes(解释) ──→ 结构化任务 ──→ ILS Gate ──→ 任务队列 ──→ Agent
           ↑                                  ↑
      语义在此被消解                     铁律在此介入（太晚）
```

**核心问题：铁律安装在任务出口，从未见过用户的原始表达。**

1. Hermes 收到用户消息后，先用自己的推理去理解、翻译、结构化
2. 所有歧义消解、目标锁定、边界划定都是 Hermes 单方面完成的
3. 到 ILS 手里时，已经是"干净"的任务单——没有歧义，没有风险，没有历史
4. ILS 的向量化 RAG 匹配的是 Hermes 的措辞风格，不是用户的措辞风格
5. 5 个 YAML Gate 定义了完整的宪法，但 hooks.py 只记日志（`ils_log.info()`），永不阻断

**验证数据：**
- 231 个任务，仅 21 个完成，干涉率近 100%
- `POST /tasks` 零 ILS 校验，直接 INSERT（最大的后门）
- Chain dispatch 零校验
- Boundary 服务不可达时返回 `compliant: true`（容错过度）

### 新架构 (v3.0)

```
飞书 ──→ ILS Pre-Intake(增强) ──→ Hermes(带着铁律上下文解释) ──→ 任务队列 ──→ Agent
              ↑
         铁律在此介入
         - RAG 召回（用户原话）
         - 歧义检测
         - 风险评估
         - 生成 Hermes 引导语
```

**核心位移：铁律从"任务后置检查"变为"需求前置增强"。**

## 数据流对比

| 阶段 | 旧架构 (v2.x) | 新架构 (v3.0) |
|------|-------------|-------------|
| 用户发消息 | Hermes 直接理解 | → `POST /iron-law/enrich` |
| 意图解析 | Hermes 单方面推断 | Hermes 带着 ILS 上下文确认 |
| 歧义处理 | Hermes 猜测 → 出错再修正 | ILS 预检测 → Hermes 主动确认 |
| 风险记忆 | 无 | RAG 召回历史相似案例 |
| 管道保护 | ILS hooks 在管道路径上 | ILS 仅在 pre-intake 介入，管道永不断 |

## 新增文件

### `iron_law/pre_intake.py`
- `enrich()` 主函数
- `_detect_ambiguity()` — 4 种歧义模式（指代词、缺失目标、复合需求、高风险）
- `_search_similar_cases()` — RAG 召回（强制用用户原话）
- `_assess_risk()` — 综合风险评估
- `_build_guidance()` — 生成 Hermes 自然语言引导语

### `iron_law/intake.py` (新增端点)
- `POST /iron-law/enrich` — 接收原始消息，返回增强上下文

### Hermes 技能
- `ils-pre-intake` — 告诉 Hermes 如何在收到消息时调用增强端点

## API

```
POST /iron-law/enrich

Request:
{
  "raw_text": "帮我把那个服务的端口改一下",
  "user_id": "boss",
  "project": "omima"
}

Response:
{
  "enriched": true,
  "similar_cases": [...],
  "ambiguity_flags": [
    {"type": "vague_reference", "span": "那个", "suggestion": "..."},
    {"type": "missing_target", "span": "...", "suggestion": "..."}
  ],
  "risk_level": "medium",
  "risk_reasons": ["存在 1 处指代歧义"],
  "hermes_guidance": "[ILS PRE-INTAKE] ...",
  "processing_ms": 300.7
}
```

## 可靠性设计

- **Degraded mode**: 所有后端服务（RAG、DB）不可用时，返回空结果但不抛错
- **管道不中断**: enrich 失败时，Hermes 仍正常收到原始消息
- **无状态**: 每次调用独立，不依赖任何会话状态

## 已验证效果

| 输入 | 歧义检测 | 风险 | 效果 |
|------|---------|------|------|
| "帮我把那个服务的端口改一下" | 指代词 + 缺失目标 | low | Hermes 会主动问"哪个服务" |
| "把数据库删了重建，然后改端口，顺便换密码" | 指代+复合+高风险 | HIGH | Hermes 会先出 dry-run 计划 |
| "创建一个 /health 端点返回 ok" | 无歧义 | low | 正常执行 |
