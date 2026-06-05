# UAS Canvas — 明线前端原生客户端

## 定位
Windows 原生指挥舱，egui/eframe 实现。第一屏同时展示：
- 宿舍 Standby（Agent roster）
- 会议室（明线建设）
- 任务流程
- Agent 对话
- 推理摘要（No raw CoT）
- 阻塞与证据
- 模型驾驶舱

## 技术栈
- Rust 1.96.0 stable-x86_64-pc-windows-msvc
- egui 0.31 / eframe 0.31
- wgpu 渲染后端（WARP 软件渲染兜底）

## 构建
```powershell
$env:RUSTUP_HOME = "D:\Rust\rustup"
$env:CARGO_HOME = "D:\Rust\cargo"
$env:Path = "D:\Rust\cargo\bin;$env:Path"
cargo run --release
```

## 安全边界
- 不展示真实 token / API key
- 不展示原始 chain-of-thought
- 不调用 SCC / TCC 暗线
- 不连接 Gateway（非联网模式）
- roster 硬编码，不从 roster_key 解析

## 交接
接收人: 二弟 / wuying-01  
交接人: 小寇  
日期: 2026-06-05
