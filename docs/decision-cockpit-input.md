# 指挥舱统一输入框 — 设计决策（落定）

**决策日期：** 2026-06-07
**决策者：** 老板
**状态：** 落定，不交叉论证

## 核心法则

```
操作 = 只一个输入框
信息 = 铺满屏幕

用户手指只做一件事：打字
用户眼睛做的事：看数据
```

## 一、砍

Agent 详情弹窗（entry.js `openDetail`）中以下全部删除：

- `dispatch-type` 下拉框（8种任务类型选择）
- `dispatch-type-custom` 自定义输入
- `dispatch-title` 标题输入框
- `dispatch-desc` 描述输入框
- `dispatch-send` / `dispatch-cancel` 按钮
- `dispatch_result` 结果展示区

替代方案：Agent 详情弹窗改为只读信息面板（ID、Status、Type、Host、OS、Capabilities）。

## 二、加

指挥舱页面（entry.js）中央区域下半部，Console Bar 上方：

```
┌─────────────────────────────────┐
│                                 │
│   Omima Beside 品牌区 + KPI     │
│                                 │
├─────────────────────────────────┤
│                                 │
│  ┌───────────────────────────┐  │
│  │                           │  │
│  │   自然语言输入框（3行）     │  │
│  │   唯一操作入口             │  │
│  │                           │  │
│  └───────────────────────────┘  │
│  发送按钮  模式：自动识别        │
│                                 │
│  ILS 反馈区（动态展开）          │
│  · 相似案例                     │
│  · 歧义提醒                     │
│  · 风险标签                     │
│  [确认] [修改]                  │
│                                 │
├─────────────────────────────────┤
│ Console Bar                     │
└─────────────────────────────────┘
```

## 三、后台路由

Rust 新增 Tauri Command：`route_intent(raw_text: String) -> IntentResult`

```
用户输入 → route_intent()
              ├─ 调 POST /iron-law/enrich（ILS 前置增强）
              ├─ 意图分类：task / secret / query
              └─ 返回 { intent, ils_enrichment, suggested_action }
```

| 意图 | 行为 |
|------|------|
| task | 调用 ILS 分解 → POST /tasks → 入队 |
| secret_store | 调用 Omima 存储 |
| secret_query | 调用 Omima 检索 |

## 四、铁律角色

- Part 1（向量化动态结构）：负责分解用户一句话为结构化任务 + 匹配 Agent
- Part 2（边界）：在 ILS 反馈区展示歧义/风险，让用户确认后执行
- 管道永不阻塞：ILS 只增强输入，不阻断发送

## 五、改动清单

| 文件 | 类型 | 内容 |
|------|------|------|
| `src/entry.js` | 修改 | 删 Agent 表单 + 加输入框 + ILS 反馈区 |
| `src-tauri/src/lib.rs` | 新增 | `route_intent` command |
| `src-tauri/Cargo.toml` | 不变 | 已有 reqwest/serde，无需加依赖 |
| 服务端 `/iron-law/enrich` | 不变 | 已部署可用 |

## 六、Omima 对接

等 Omima 接口就绪后，输入框的 secret 意图路由到 Omima 后端。
现阶段默认走 task 路由。
