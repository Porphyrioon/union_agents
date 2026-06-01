# Wuyingyun Worker Setup Handoff

> 目标：准备两台无影云机器作为 UnionAgents Worker。
> 一台 Windows Server，一台 Ubuntu 24。
> 不要求清空整机，只要求建立干净 Worker 工作目录，先跑通注册、poll、heartbeat。

## 总原则

- 不清空整机。
- 不复用旧项目目录。
- 不复用旧 `.venv` 或 `node_modules`。
- 只新建一个干净 Worker 目录。
- Worker 只需要主动访问中心 ECS，不需要公网入站。
- 第一阶段不要放高权限密钥，只验证 Worker 能连接 Orchestrator。

## 中心 ECS 信息

请先从项目负责人确认：

```text
ORCHESTRATOR_URL=http://<central-ecs-ip>:8000
```

验收命令：

```bash
curl http://<central-ecs-ip>:8000/health
```

如果这个命令不通，先不要继续配置 Worker。

---

## Windows Server 无影云

### 1. 建工作目录

PowerShell：

```powershell
New-Item -ItemType Directory -Force -Path D:\UnionAgentsWorker
```

### 2. 安装基础工具

需要安装：

- Git for Windows
- Python 3.11+ 或 Python 3.12
- curl，Windows 通常自带 `curl.exe`

安装后验证：

```powershell
python --version
git --version
curl.exe --version
```

### 3. 允许本地脚本执行

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

### 4. 配置环境变量

把 `<central-ecs-ip>` 改成中心 ECS IP：

```powershell
$env:ORCHESTRATOR_URL="http://<central-ecs-ip>:8000"
$env:AGENT_TYPE="codewhile"
$env:WORKER_NAME="wuying-win-01"
$env:WORKSPACE_ROOT="D:\UnionAgentsWorker"
$env:MAX_CONCURRENCY="1"
```

### 5. 验证能访问中心 ECS

```powershell
curl.exe $env:ORCHESTRATOR_URL/health
```

预期看到类似：

```json
{"status":"ok","service":"orchestrator","time":"..."}
```

### 6. 等待项目代码下发

等中心侧提供 UnionAgents 代码后，在项目根目录执行：

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .
.\worker\start_windows.ps1
```

---

## Ubuntu 24 无影云

### 1. 建工作目录

```bash
mkdir -p ~/***REMOVED***-worker
```

如果需要系统目录：

```bash
sudo mkdir -p /opt/***REMOVED***-worker
sudo chown -R "$USER:$USER" /opt/***REMOVED***-worker
```

二选一即可，推荐先用：

```bash
~/***REMOVED***-worker
```

### 2. 安装基础工具

```bash
sudo apt update
sudo apt install -y git python3 python3-venv python3-pip curl unzip
```

验证：

```bash
python3 --version
git --version
curl --version
```

### 3. 配置环境变量

把 `<central-ecs-ip>` 改成中心 ECS IP：

```bash
export ORCHESTRATOR_URL="http://<central-ecs-ip>:8000"
export AGENT_TYPE="codewhile"
export WORKER_NAME="wuying-ubuntu-01"
export WORKSPACE_ROOT="$HOME/***REMOVED***-worker"
export MAX_CONCURRENCY="1"
```

### 4. 验证能访问中心 ECS

```bash
curl "$ORCHESTRATOR_URL/health"
```

预期看到类似：

```json
{"status":"ok","service":"orchestrator","time":"..."}
```

### 5. 等待项目代码下发

等中心侧提供 UnionAgents 代码后，在项目根目录执行：

```bash
python3 -m venv .venv
./.venv/bin/python -m pip install -e .
chmod +x ./worker/start_linux.sh
./worker/start_linux.sh
```

---

## 两台机器都不要做的事

- 不要清空系统盘。
- 不要删除已有业务文件。
- 不要把高权限云厂商密钥直接写进项目文件。
- 不要把 GitHub、Cloudflare、AWS 等长期密钥写进日志或 handoff。
- 不要开放公网入站端口给 Worker。
- 不要在旧项目目录里直接跑 Worker。

---

## 最小验收标准

每台机器只要能完成以下三项，就算准备完成：

Windows：

```powershell
python --version
git --version
curl.exe http://<central-ecs-ip>:8000/health
```

Ubuntu：

```bash
python3 --version
git --version
curl http://<central-ecs-ip>:8000/health
```

中心 Orchestrator 启动后，再执行 Worker 注册和运行。

---

## 交付回报格式

配置完成后，请回报：

```text
机器类型：Windows Server / Ubuntu 24
WORKER_NAME：
Python 版本：
Git 版本：
curl /health 是否成功：
使用的 WORKSPACE_ROOT：
是否已启动 worker：
错误信息（如果有）：
```
