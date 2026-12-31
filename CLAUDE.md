@AGENTS.md

## Claude Code 专属说明

- 运行 `scripts/install-claude-commands.sh` 或 Windows 下的 `scripts/install-claude-commands.bat`，将 `skills/*.md` 复制到 `~/.claude/commands/`，安装斜杠命令。
- 使用 `Task` / `Agent` 分派子任务，`WebSearch`、`WebFetch` 检索和获取资料，`Bash` 执行命令，`Read`、`Write` 读写文件。
- `/investment-team` 和 `/news-pulse` 使用原生团队编排工具 `TeamCreate`、`TaskCreate`、`TaskUpdate`、`SendMessage`、`TeamDelete` 建队、管理任务、传递消息并清理团队。`/private-company-research` 使用其中的 `TeamCreate`、`TaskCreate` 和 `TeamDelete`。

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `JGXC100/ai-berkshire` (via the `gh` CLI; PRs as a request surface: off). See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default canonical triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root, created lazily). See `docs/agents/domain.md`.
