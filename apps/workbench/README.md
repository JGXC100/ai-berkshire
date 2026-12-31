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

## Docker 部署

仓库根目录已提供多阶段 [Dockerfile](../../Dockerfile)、[docker-compose.yml](../../docker-compose.yml) 与 [.dockerignore](../../.dockerignore)（构建时自动编译前端、安装 Python 依赖及运行所需的 `git` / `curl`，排除 `local/`、`.env` 和本地密钥）：

```bash
# 在仓库根目录启动（默认绑定 127.0.0.1:8000）
docker compose up -d --build

# 查看日志与健康状态
docker compose logs -f workbench
docker compose ps
```

- **持久化目录**：AI 接口设置（`local/workbench_config.json`）与技能运行历史（`local/workbench_runs/`）存放在命名卷 `workbench_local`（挂载至 `/app/local`），重建镜像不丢失；如需直接挂载宿主机目录可改为 `./local:/app/local`（Linux 上提前 `chown -R 1000:1000 local`）。
- **可选环境变量**（可直接写在宿主机 `.env` 或 Compose 环境中）：`WORKBENCH_BIND`（默认 `127.0.0.1`）、`WORKBENCH_PORT`（默认 `8000`）、`TZ`（默认 `Asia/Shanghai`）、`OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENROUTER_API_KEY`、`ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL`、`EVAL_JUDGE_MODEL`、`FINMIND_TOKEN`。
- **更新研报**：重新执行 `git pull && docker compose up -d --build` 即可，也可按 `docker-compose.yml` 注释将 `.git/`、`reports/`、`skills/` 等目录以 `:ro` 只读挂载。
- **公网安全提示**：工作台本身无登录鉴权，部署到公网服务器时请保持 `WORKBENCH_BIND=127.0.0.1`，并通过 Nginx/Caddy/VPN/Cloudflare Access 等反向代理加鉴权后访问。

## 后端测试

```bash
cd apps/workbench
backend/.venv/bin/python -m unittest discover -s backend/tests -v
```

## 安全与边界

- 仅绑定 `127.0.0.1`；不对外网开放
- 所有文件读取经过 `safe_repo_path` 白名单校验（仅允许 `reports/`、`投资炼丹/`、`筛选公司/`、`assets/`、`data/`），禁止越界读取
- 不修改任何研报、配置或触发 Git 操作
