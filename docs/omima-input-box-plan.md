# Omima Beside 统一输入框开发计划

## 定位

指挥舱页面 (entry.js) 中央下半区，Console Bar 上方，
新增一个大型自然语言输入框。

它不是聊天框，不是任务表单，是 **统一意图入口**。

## 布局变更

```
┌──────────────────────────────────────────────┐
│ Topbar                                       │
├──────────┬────────────────────┬──────────────┤
│ 左翼     │                    │   右翼        │
│ Agent池  │   中央品牌区        │  流程链       │
│          │   + KPIs           │  ILS卡片     │
│          ├────────────────────┤              │
│          │                    │              │
│          │  ┌──────────────┐  │              │
│          │  │              │  │              │
│          │  │  自然语言    │  │              │
│          │  │  输入框      │  │              │
│          │  │  (大框)     │  │              │
│          │  │              │  │              │
│          │  └──────────────┘  │              │
│          │  ILS反馈区（动态）  │              │
├──────────┴────────────────────┴──────────────┤
│ Console Bar                                  │
└──────────────────────────────────────────────┘
```

## 三阶段实现

### 阶段 1：Rust 后端 — 统一意图路由

新增文件：`src-tauri/src/intent_router.rs`

新增 Tauri Command：`route_intent(raw_text: String) -> IntentResult`

```rust
// 意图路由逻辑
fn classify_intent(raw_text: &str) -> IntentType {
    // 关键词 + 简单规则
    if contains_pattern(raw_text, ["保存", "记住", "存储", "api key", "token", "密码"]) {
        IntentType::SecretStore
    } else if contains_pattern(raw_text, ["我的.*key", "api.*是什么", "读取.*密码"]) {
        IntentType::SecretQuery
    } else {
        IntentType::Task  // 默认走任务分解
    }
}
```

返回结构：
```json
{
  "intent": "task" | "secret_store" | "secret_query" | "ambiguous",
  "ils_enrichment": { ... },  // 来自 POST /iron-law/enrich
  "suggested_action": "创建任务" | "保存密码" | "查询密码" | "需要确认"
}
```

### 阶段 2：前端 — 输入框组件 + ILS 反馈

修改文件：`src/entry.js`

#### 2a. 输入框 HTML

放在中央品牌区下方，Console Bar 上方：

```html
<div class="unified-input-area">
  <textarea 
    id="unified-input"
    placeholder="输入指令...&#10;发任务：「帮我把 gateway 端口改成 8080」&#10;存密码：「保存 deepseek API key: sk-xxx」"
    rows="3"
  ></textarea>
  <div class="input-actions">
    <button id="btn-send" class="btn-send">发送</button>
    <span id="input-mode">模式：自动识别</span>
  </div>
</div>
```

#### 2b. ILS 反馈区

输入框下方动态展开：

```html
<div id="ils-feedback" class="ils-feedback hidden">
  <!-- 相似案例 -->
  <div id="ils-cases"></div>
  <!-- 歧义提醒 -->
  <div id="ils-ambiguity"></div>
  <!-- 风险标签 -->
  <div id="ils-risk"></div>
  <!-- 确认/取消 -->
  <div class="ils-confirm">
    <button id="ils-confirm-btn">确认发送</button>
    <button id="ils-cancel-btn">修改</button>
  </div>
</div>
```

#### 2c. 交互流程

```
用户输入 → 按下 Enter
  ↓
1. 调用 Rust command: route_intent(text)
  ↓
2. Rust 内部调用 POST /iron-law/enrich 获取 ILS 增强
  ↓
3. 返回 IntentResult 给前端
  ↓
4. 前端展示 ILS 反馈区：
   - 相似案例列表
   - 歧义检测（"那个服务"=哪个？列出候选）
   - 风险标签（高风险操作标红）
  ↓
5. 用户确认：
   - 确认 → 执行 route_intent 返回的 action
   - 修改 → 回到输入框
```

### 阶段 3：对接 Omima 密码管理

当 intent = secret_store 时，调 Omima MCP：

```rust
// 新增 Tauri Command
fn omima_store_secret(key: String, value: String) -> Result
fn omima_query_secret(key: String) -> Result<String>
fn omima_list_secrets() -> Result<Vec<String>>
```

Omima 后端是 mem_MCP（已在 111.228.42.18:3000 运行）。

## 涉及改动的文件

| 文件 | 改动 |
|------|------|
| `src-tauri/Cargo.toml` | 新增 route_intent, omima_* commands |
| `src-tauri/src/lib.rs` | 新增 intent_router 模块 + 注册 commands |
| `src/entry.js` | 新增输入框 + ILS 反馈区 + 交互逻辑 |
| 现有 ILS 端点 | 已有 `/iron-law/enrich`，无需改动 |

## ILS 铁律在此的角色

```
用户打字 "帮我把那个改一下"
  ↓
POST /iron-law/enrich { raw_text: "帮我把那个改一下" }
  ↓
返回：
  - ambiguity_flags: [指代词"那个", 缺失目标]
  - similar_cases: [上次改端口因防火墙故障...]
  - risk_level: low
  ↓
前端展示：
  ⚠️ 歧义：「那个」指什么？最近改过的有：
     • gateway 端口 (2小时前)
     • orchestrator 配置 (昨天)
  📚 相似案例：上次改端口没开防火墙 → 服务断了3小时
  🔵 风险：低
  [确认发送] [修改]
```

## 优先级

1. **阶段 1 + 2** — 先把输入框 + ILS 接起来（核心功能）
2. **阶段 3** — 等 Omima 那边接口就绪后再对接
