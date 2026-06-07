# Omima Cockpit v0.2.0 — 老三编译上下文

## 仓库
```
git://111.228.42.18/ua-workspaces.git
commit: 794d4e4
```

## 改了什么

### B0 — Rust 后端 (lib.rs)
新增 `route_intent` Tauri 命令，460 行开始。

作用：用户输入自然语言 → 调 ILS 增强端点 → 返回意图分类。

```rust
fn route_intent(raw_text: String) -> {
  intent: "task" | "secret_store" | "secret_query",
  ils_enrichment: { similar_cases, ambiguity_flags, risk_level, ... },
  suggested_action: "创建任务..." | "保存到 Omima" | ...
}
```

### B1 — 前端 (entry.js)
- **砍掉**：Agent 详情弹窗里的任务表单（dispatch-type 下拉框、标题/描述输入框全删）
- **新增**：指挥舱中央下半区统一自然语言输入框
- **新增**：ILS 反馈区（输完一句话 → 展示相似案例、歧义提醒、风险等级 → 确认/修改）

## 交互效果

```
用户输入 "帮我把那个服务的端口改一下" → Enter
  ↓
Rust 调 ILS 增强 → 前端展示：
  📚 相似案例: 上次改端口因防火墙故障...
  ⚠️ 歧义: "那个"指哪个服务？
  🟡 中风险
  🎯 意图: task
  [确认发送] [修改]
  ↓
确认 → 自动创建任务 → 派发 Agent
```

## 编译步骤

```powershell
git clone git://111.228.42.18/ua-workspaces.git omima-cockpit
# 或: cd omima-cockpit && git pull

cd omima-cockpit\omima-cockpit
npm install
npx tauri build
```

产物：`src-tauri\target\release\omima-cockpit.exe`

## 服务端依赖

编译出的客户端需要连接 JD-ECS：
- ILS 增强端点：`POST http://111.228.42.18:8000/iron-law/enrich`
- Agent 列表：`GET http://111.228.42.18:8000/agents`
- 任务下发：`POST http://111.228.42.18:8000/tasks`

三个服务都已运行，无需额外部署。
