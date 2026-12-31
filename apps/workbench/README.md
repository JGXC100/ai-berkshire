# AI Berkshire 可视化投研工作台

本地优先、严格只读仓库文件的可视化投研工作台（默认仅绑定 `127.0.0.1`），直接复用根目录 `tools/` 和 `evals/` 的纯标准库模块。

## 功能模块

- **概览首页**：研报库总量、按桶/类型/月份分布图、高频公司与最新成品研报
- **研报库**：复用 `tools/_catalog.py` 与 `reports/index.json`（涵盖 `reports/`、`投资炼丹/`、`筛选公司/`），默认隐藏 `Draft`（支持开关切换），支持元数据与正文全文检索、Markdown 阅读及关联底稿展示
- **AI 技能台**：可视化点选 23 个 `skills/*.md`、填写分析对象与可选行情快照/附加材料，通过网页配置的 AI 接口（OpenAI 兼容 / Anthropic / 本机 CLI / Mock 演示）异步执行；`investment-team`、`earnings-team` 自动拆为 4 视角并行 + 汇总，完成后自动跑 `evals/checks_l1` 检查，历史与配置仅保存在 gitignored 的 `local/`
- **估值与审计工具台**：
  - 市值验算（`financial_rigor.compute_market_cap`）
  - 多源交叉验证（`financial_rigor.compute_cross_validate`）
  - 精确 Decimal 计算器（`financial_rigor.compute_exact_calc`）
  - 终值 PE 敏感性曲线 & 预置公司三情景 IRR（`terminal_value`）
  - 报告数据抽检提取与准出判决（`report_audit.extract_data_points` / `compute_verdict`）
- **筛股与市场数据**：巴菲特三地筛股清单、晨星公允价值折价散点与表格、A 股 / 台股按需实时行情查询（后端 60s TTL 缓存）
- **评测与十年预测**：`evals/LEADERBOARD.md` 主榜与消融榜、`panel50` / `multi` 公司等权误差对比、`26/26` 确定性审计回归

## 启动方式

```bash
cd apps/workbench
chmod +x dev.sh

# 开发模式（自动建 .venv、装依赖，启动 FastAPI:8000 + Vite:5173）
./dev.sh

# 单进程构建模式（FastAPI 托管 frontend/dist/ -> http://127.0.0.1:8000）
./dev.sh prod
```

## 后端测试

```bash
cd apps/workbench
backend/.venv/bin/python -m unittest discover -s backend/tests -v
```

## 安全与边界

- 仅绑定 `127.0.0.1`；不对外网开放
- 所有文件读取经过 `safe_repo_path` 白名单校验（仅允许 `reports/`、`投资炼丹/`、`筛选公司/`、`assets/`、`data/`），禁止越界读取
- 不修改任何研报、配置或触发 Git 操作
