# Phase 6.0 — 生产就绪

> Leader：Reasonix  
> 日期：2026-06-02  
> 上阶段：5 台机器在线，Postgres 持久化，回合制+Task 执行全通

---

## 交付物

### 1. 登录页（前端）— Codex

`canvas/src/LoginPage.tsx`：
- 用户名/密码表单
- 登录成功 → 存 token 到 localStorage
- 登录失败 → 错误提示
- Gateway `POST /auth/login` 端点验证

### 2. 认证中间件（后端）— Claude

`streaming_gateway/auth.py`：
- `POST /auth/login` — 验证 credentials，返回 JWT token
- 中间件：所有 `/sessions` `/machines` 等敏感端点校验 `Authorization: Bearer <token>`
- 初始账号：admin / admin（可配置）

### 3. 结构化日志（后端）— Claude

- Gateway 所有请求记录到日志文件（JSON 格式）
- 日志轮转（按天）
- 关键事件：session 创建、agent 加入、round 操作

### 4. 生产部署（DevOps）— Reasonix

- Gateway systemd service（自动重启）
- Launcher systemd service（每台机器）
- Nginx HTTPS + 反代配置
- 健康检查 + 告警

## 验收

```
1. 打开 http://111.228.42.18 → 跳转登录页
2. 输入 admin/admin → 进入 Canvas
3. 无 token → API 返回 401
4. Gateway 日志文件 /var/log/***REMOVED***/gateway.log 有结构化 JSON
5. Gateway 崩溃后 systemd 自动重启
```

## 分工

| 任务 | 负责 |
|------|------|
| 登录页 + token 管理 | Codex |
| 认证后端 + JWT | Claude |
| 结构化日志 | Claude |
| systemd + 生产部署 | Reasonix |
## P7 安全建设（大项）

- 安全建设暂定为大计划 P7，作为独立大项单独规划与执行，不挤占当前 P0-P3 交付主线。
- 重点范围先定为：入口收口、鉴权授权、审计日志、凭证轮换、依赖/镜像扫描、告警与应急处置。
- 相关内容后续再拆成专门方案，不和当前生产交付混写。
