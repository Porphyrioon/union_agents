# DeepSeek-AI 全产品深度研究 — 对 UnionAgents 系统建设的参考与应用建议
**研究人：Hermes / 老何**
**日期：2026-06-04**
**项目地址：** https://github.com/deepseek-ai

---

## 一、DeepSeek-AI 产品全景图

DeepSeek-AI 在 GitHub 共有 **34 个仓库**，覆盖**大模型、推理优化、基础设施、代码助手、Agent 生态**五大领域。

### 产品矩阵分类

| 领域 | 产品 | 定位 |
|------|------|------|
| **大模型** | DeepSeek-V3 (671B/37B MoE) | 通用大语言模型，128K上下文，性能对标 GPT-4o/Claude-3.5 |
| **大模型** | DeepSeek-R1 (671B/37B MoE) | 推理模型，对标 OpenAI o1，数学/代码/推理任务最优 |
| **大模型** | DeepSeek-Coder (1B-33B) | 代码专用模型，支持86种语言，16K上下文 |
| **大模型** | DeepSeek-Prover-V2 (671B/7B) | 数学形式化证明，Lean 4 专用，MiniF2F 88.9% pass率 |
| **大模型** | Janus/Janus-Pro/JanusFlow | 统一多模态理解和生成，解耦视觉编码 |
| **推理优化** | DeepGEMM | FP8/FP4/BF16 GEMM kernel库，JIT编译 |
| **推理优化** | FlashMLA | 高效多头潜在注意力 kernel，H800 660 TFLOPS |
| **推理优化** | DeepEP | 专家并行通信库 |
| **推理优化** | DualPipe | 双向流水线并行，计算-通信重叠 |
| **推理优化** | TileKernels | tilelang kernel库 |
| **基础设施** | 3FS (Fire-Flyer FS) | 高性能分布式文件系统，NVMe SSD + RDMA，6.6 TiB/s |
| **基础设施** | smallpond | 数据排序框架 |
| **基础设施** | open-infra-index | 基础设施索引 |
| **创新研究** | Engram | 条件记忆，O(1)知识查找，长上下文增强 |
| **创新研究** | Visual Causal Flow | 视觉因果流 |
| **创新研究** | Contexts Optical Compression | 上下文光学压缩 |
| **Agent 生态** | awesome-deepseek-agent | Agent集成指南，支持 Hermes/Codex/Claude Code 等20+工具 |
| **Agent 生态** | awesome-deepseek-integration | 集成到流行软件 |
| **参考** | profile-data | 性能分析数据 |

---

## 二、核心产品功能详解

### 2.1 DeepSeek-V3 — 通用大语言模型

| 属性 | 规格 |
|------|------|
| 参数 | 671B 总参数，37B 激活（MoE 架构） |
| 上下文 | 128K |
| 预训练数据 | 14.8万亿 token |
| 训练成本 | 2.788M H800 GPU小时（约 $5.5M） |
| 关键创新 | 无辅助损失负载均衡 + Multi-Token Prediction + FP8混合精度训练 |
| 性能 | MMLU 87.1, HumanEval 65.2, MATH 61.6 |
| 许可证 | MIT（代码）+ Model Agreement（权重），**支持商用** |

**亮点：** MoE架构，用37B激活参数达到671B全参数效果，训练成本只有 $5.5M，性价比极高。

### 2.2 DeepSeek-R1 — 推理模型

| 属性 | 规格 |
|------|------|
| 训练方法 | 大规模强化学习（RL），不依赖SFT |
| 关键能力 | 自然涌现出自我验证、反思推理行为 |
| 性能 | AIME 2024 79.8（vs o1 79.2），MATH-500 97.3（vs o1 96.4） |
| 蒸馏模型 | DeepSeek-R1-Distill-Qwen-32B 超越 o1-mini |
| 推荐设置 | temperature=0.6, top-p=0.95, max_length=32768 |

**对我们的意义：** R1 的推理能力非常适合做任务分解、代码审计、问题诊断。

### 2.3 DeepSeek-Coder — 代码模型

| 属性 | 规格 |
|------|------|
| 训练数据 | 2万亿 token（87%代码，13%自然语言） |
| 支持语言 | 86种编程语言 |
| 模型规模 | 1B, 5.7B, 6.7B, 33B |
| 关键能力 | 项目级代码补全，Fill-in-the-Middle，16K上下文 |
| 性能 | DeepSeek-Coder-Instruct-33B 超越 GPT-3.5-turbo |

**对我们的意义：** 本地部署代码模型，降低对云端API依赖，代码审查和补全。

### 2.4 Janus-Pro — 统一多模态模型

| 属性 | 规格 |
|------|------|
| 能力 | 同时支持图像理解 + 图像生成 |
| 创新 | 解耦视觉编码，解决理解和生成任务的冲突 |
| 模型规模 | 1B, 7B |
| 上下文 | 4096 |

**对我们的意义：** 图像理解和生成一体化，OMIMA 可以直接用 Janus 处理设计图、架构图。

### 2.5 Engram — 条件记忆模块

| 属性 | 规格 |
|------|------|
| 创新 | 将经典 N-gram 升级为现代 N-gram embedding，实现 O(1) 知识查找 |
| 作用 | 增强长上下文任务性能，作为 MoE 的互补稀疏维度 |
| 规模 | 已验证 27B 预训练 |

**对我们的意义：** Engram 的条件记忆思想和我们 mem-mcp 的"经验案例召回"理念高度一致，可以借鉴。

### 2.6 3FS — 分布式文件系统

| 属性 | 规格 |
|------|------|
| 性能 | 180节点集群 6.6 TiB/s 读取吞吐 |
| 存储介质 | NVMe SSD + RDMA 网络 |
| 用途 | 训练/推理的 KVCache 存储，数据排序 |
| 排序基准 | 110.5 TiB 数据 30分钟排序完，3.66 TiB/min |

**对我们的意义：** 当 UnionAgents 案例库规模达到TB级时，可以考虑用 3FS 做分布式存储层。

---

## 三、对 UnionAgents 系统建设的具体应用建议

### 3.1 模型层应用

| 场景 | 建议用哪个模型 | 理由 |
|------|---------------|------|
| **通用对话/任务理解** | DeepSeek-V3 | 128K长上下文，性价比最高 |
| **复杂任务分解/代码审计** | DeepSeek-R1 | 推理能力最强，AIME/MATH 对标 o1 |
| **代码审查/补全** | DeepSeek-Coder-33B | 代码专用，86种语言，可本地部署 |
| **图像理解（架构图/设计图）** | Janus-Pro-7B | 统一多模态，无需多个模型 |
| **多模态经验案例处理** | Janus-Pro + RAG-Anything | Janus 理解图表 + RAG-Anything 构建知识图谱 |

### 3.2 推理优化层应用

| 组件 | 对我们的价值 |
|------|------------|
| **DeepGEMM** | 如果本地部署大模型，可以大幅优化推理速度 |
| **FlashMLA** | DeepSeek-R1/V3 推理专用优化，减少注意力计算瓶颈 |
| **DeepEP** | 多节点分布式推理，优化专家并行通信 |

### 3.3 基础设施层应用

| 组件 | 对我们的价值 |
|------|------------|
| **3FS** | 案例库大规模分布式存储，TB级案例索引 |
| **Engram** | 借鉴条件记忆思想，优化 mem-mcp 的 O(1) 快速查找 |

### 3.4 Agent 生态层应用

**awesome-deepseek-agent 已经明确支持我们的工具链：**
- ✅ Hermes（官方有集成指南）
- ✅ Claude Code（官方有集成指南）
- ✅ Codex（官方有集成指南）
- ✅ OpenCode（官方有集成指南）
- ✅ DeepSeek-TUI（官方有集成指南）

**建议：** 所有我们的 Agent 节点都可以直接用 DeepSeek-V4-Flash / DeepSeek-V4-Pro 作为后端模型，平台 API 已经兼容 OpenAI 格式，切换零成本。

---

## 四、与我们现有系统的互补分析

### 4.1 和 ECC Hermes 硬门控设计的关系
- DeepSeek 的模型**作为执行引擎**，ECC 的硬门控**作为流程保障**
- 我们的 ILS 铁律系统正好把两者结合：**DeepSeek-R1 做推理，ILS 做流程门控**

### 4.2 和 RAG-Anything 的关系
- DeepSeek Janus 做**图像理解**，RAG-Anything 做**多模态文档索引**
- 组合起来：**Janus 理解图片内容 → RAG-Anything 构建跨模态知识图谱 → 我们做任务分解案例沉淀**

### 4.3 和 Understand-Anything 的关系
- DeepSeek-Coder 做**代码生成**，Understand-Anything 做**代码结构理解**
- 组合起来：**理解代码结构 → 生成代码变更 → 审查代码质量**

### 4.4 和 mem-mcp 的关系
- Engram 的条件记忆思想可以**优化 mem-mcp 的 O(1) 快速查找**
- 当前 mem-mcp 是向量相似搜索，Engram 提供了**另一种更快的稀疏查找维度**

---

## 五、决策建议汇总

### ✅ 建议立即采纳
| 措施 | 效果 |
|------|------|
| **所有 Agent 节点切换到 DeepSeek-V4-Flash/Pro 作为默认后端** | 成本最低，性能好，兼容 OpenAI 格式 |
| **任务分解用 DeepSeek-R1** | 推理能力最强，分解质量更好 |
| **代码审查用 DeepSeek-Coder-33B** | 代码专用，可本地部署 |

### ⚠️ 建议中期引入
| 措施 | 效果 |
|------|------|
| **Janus-Pro 作为多模态处理引擎** | 一体化图像理解+生成，简化多模态处理流程 |
| **3FS 作为分布式存储层** | 案例库大规模扩展时使用 |
| **Engram 思想优化 mem-mcp** | 增加 O(1) 条件记忆查找，降低延迟 |

### 💡 建议长期跟踪
| 方向 | 价值 |
|------|------|
| **DeepGEMM/FlashMLA 本地推理优化** | 大规模本地部署时需要 |
| **awesome-deepseek-agent 生态贡献** | 提升 UnionAgents 在 Agent 生态的影响力 |

---

## 六、总结

DeepSeek-AI 产品线完整，从**模型 → 推理优化 → 基础设施 → Agent 生态**全覆盖，对我们 UnionAgents 系统建设**非常有参考价值**：

1. **模型层**：DeepSeek-V3/R1/Coder 性价比极高，建议作为默认后端
2. **推理优化**：DeepGEMM/FlashMLA 可以本地部署优化
3. **基础设施**：3FS 做分布式存储，Engram 借鉴条件记忆思想
4. **Agent 生态**：awesome-deepseek-agent 已经官方支持我们的工具链，开箱即用

**最核心结论：** DeepSeek 的模型 + 我们的 ILS 铁律系统 + ECC 硬门控 + RAG-Anything 多模态处理，组合起来就是完整的 **OMIMA 人脑↔AI无感接口**技术栈。

---

**研究人署名：** Hermes / 老何
