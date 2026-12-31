import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  History,
  Play,
  Settings,
  Sparkles,
  Square,
  Users,
  X,
} from "lucide-react";
import {
  api,
  type AIConfig,
  type SkillDetail,
  type SkillRunRecord,
  type SkillRunSummary,
  type SkillSummary,
} from "../lib/api";
import { MarkdownDoc } from "../components/MarkdownDoc";
import { Badge, Card, ErrorBanner, LoadingState, SectionTitle } from "../components/ui";

const QUICK_URLS = [
  { label: "OpenAI", url: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { label: "OpenRouter", url: "https://openrouter.ai/api/v1", model: "anthropic/claude-sonnet-4.5" },
  { label: "DeepSeek", url: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { label: "Ollama 本地", url: "http://127.0.0.1:11434/v1", model: "qwen2.5:14b" },
];

export function SkillsPage({
  onSendOutputToAudit,
}: {
  onSendOutputToAudit: (label: string, text: string) => void;
}) {
  const [aiCfg, setAiCfg] = useState<AIConfig | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [skillFilter, setSkillFilter] = useState("");
  const [selectedId, setSelectedId] = useState("investment-research");
  const [skillDetail, setSkillDetail] = useState<SkillDetail | null>(null);
  const [showSource, setShowSource] = useState(false);

  const [args, setArgs] = useState("");
  const [quoteMarket, setQuoteMarket] = useState("");
  const [quoteCode, setQuoteCode] = useState("");
  const [extraContext, setExtraContext] = useState("");

  const [runs, setRuns] = useState<SkillRunSummary[]>([]);
  const [activeRun, setActiveRun] = useState<SkillRunRecord | null>(null);
  const [activeRoleTab, setActiveRoleTab] = useState<string>("lead");
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");
  const [launching, setLaunching] = useState(false);

  const loadMeta = useCallback(() => {
    Promise.all([api.aiConfig(), api.skills(), api.skillRuns(25)])
      .then(([cfg, sk, rs]) => {
        setAiCfg(cfg);
        setSkills(sk.items);
        setRuns(rs.items);
      })
      .catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (!selectedId) return;
    api
      .skillDetail(selectedId)
      .then(setSkillDetail)
      .catch((e) => setErr(e.message));
  }, [selectedId]);

  // Poll active running task
  useEffect(() => {
    if (!activeRun || (activeRun.status !== "running" && activeRun.status !== "queued")) return;
    const timer = setInterval(() => {
      api
        .skillRun(activeRun.id)
        .then((rec) => {
          setActiveRun(rec);
          if (rec.status !== "running" && rec.status !== "queued") {
            api.skillRuns(25).then((rs) => setRuns(rs.items)).catch(() => {});
          }
        })
        .catch(() => {});
    }, 800);
    return () => clearInterval(timer);
  }, [activeRun?.id, activeRun?.status]);

  const groupedSkills = useMemo(() => {
    const q = skillFilter.trim().toLowerCase();
    const filtered = q
      ? skills.filter((s) => `${s.id} ${s.label} ${s.title} ${s.category}`.toLowerCase().includes(q))
      : skills;
    const map = new Map<string, SkillSummary[]>();
    for (const s of filtered) {
      if (!map.has(s.category)) map.set(s.category, []);
      map.get(s.category)!.push(s);
    }
    return Array.from(map.entries());
  }, [skills, skillFilter]);

  const startRun = () => {
    setErr("");
    setLaunching(true);
    setActiveRoleTab("lead");
    api
      .runSkill({
        skill_id: selectedId,
        arguments: args,
        extra_context: extraContext,
        quote_market: quoteMarket,
        quote_code: quoteCode,
      })
      .then((rec) => {
        setActiveRun(rec);
        setShowSource(false);
        return api.skillRuns(25);
      })
      .then((rs) => setRuns(rs.items))
      .catch((e) => setErr(e.message))
      .finally(() => setLaunching(false));
  };

  const cancelRun = () => {
    if (!activeRun) return;
    api.cancelSkillRun(activeRun.id).then(setActiveRun).catch((e) => setErr(e.message));
  };

  const openHistoryRun = (runId: string) => {
    setErr("");
    setActiveRoleTab("lead");
    api
      .skillRun(runId)
      .then((rec) => {
        setActiveRun(rec);
        setSelectedId(rec.skill_id);
        setArgs(rec.arguments);
        setShowSource(false);
      })
      .catch((e) => setErr(e.message));
  };

  const displayedMarkdown = useMemo(() => {
    if (!activeRun) return "";
    if (activeRoleTab === "lead") return activeRun.output;
    const role = activeRun.roles.find((r) => r.id === activeRoleTab);
    return role?.output || "";
  }, [activeRun, activeRoleTab]);

  const copyOutput = () => {
    if (!displayedMarkdown) return;
    navigator.clipboard.writeText(displayedMarkdown).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const downloadOutput = () => {
    if (!activeRun || !displayedMarkdown) return;
    const blob = new Blob([displayedMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeRun.skill_id}-${activeRun.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="AI 技能台"
        sub="直接点选仓库 skills/*.md、填写标的或行业，通过已配置的 AI 接口发起分析并自动做 L1 检查"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {aiCfg && (
              <Badge tone={aiCfg.backend === "mock" ? "warn" : "accent"}>
                {aiCfg.backend === "mock"
                  ? "Mock 演示模式"
                  : `${aiCfg.backend} · ${aiCfg.model || "default"}`}
              </Badge>
            )}
            <button
              onClick={() => setShowSettings(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              AI 接口设置
            </button>
          </div>
        }
      />

      {err && <ErrorBanner message={err} />}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left: Skill picker + history */}
        <div className="lg:col-span-4 min-w-0 space-y-5">
          <Card className="overflow-hidden">
            <div className="p-3 border-b border-[var(--border)]">
              <input
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="筛选 23 个 Skill..."
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="max-h-[48vh] overflow-y-auto p-2 space-y-3">
              {groupedSkills.map(([cat, list]) => (
                <div key={cat} className="space-y-1">
                  <div className="px-2 text-[11px] font-medium text-[var(--ink-subtle)] tracking-wider uppercase">
                    {cat}
                  </div>
                  {list.map((sk) => {
                    const on = sk.id === selectedId;
                    return (
                      <button
                        key={sk.id}
                        onClick={() => {
                          setSelectedId(sk.id);
                          setShowSource(false);
                        }}
                        className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                          on
                            ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "hover:bg-[var(--surface-muted)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium truncate">{sk.label}</span>
                          {sk.is_team && (
                            <Badge tone="accent">
                              <Users className="w-3 h-3 mr-0.5" /> 4视角
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--ink-subtle)] truncate mt-0.5">
                          /{sk.id}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)]">
              <History className="w-3.5 h-3.5" />
              运行历史（local/workbench_runs/）
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border)]">
              {runs.length === 0 ? (
                <div className="p-4 text-xs text-[var(--ink-subtle)] text-center">暂无运行记录</div>
              ) : (
                runs.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => openHistoryRun(r.id)}
                    className={`w-full px-4 py-2.5 text-left hover:bg-[var(--surface-muted)] cursor-pointer ${
                      activeRun?.id === r.id ? "bg-[var(--surface-muted)]" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{r.arguments}</span>
                      <Badge
                        tone={
                          r.status === "done"
                            ? "accent"
                            : r.status === "error"
                            ? "danger"
                            : "warn"
                        }
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-[var(--ink-subtle)] mt-0.5 tabular-nums flex items-center justify-between gap-2">
                      <span className="truncate">{r.skill_label}</span>
                      <span>{r.duration_s !== null ? `${r.duration_s}s` : "..."}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Right: Runner form & output */}
        <div className="lg:col-span-8 min-w-0 space-y-5">
          {skillDetail && (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{skillDetail.category}</Badge>
                    <code className="text-[11px] font-mono text-[var(--ink-subtle)]">
                      {skillDetail.source_path}
                    </code>
                    {skillDetail.is_team && <Badge tone="accent">4 角色并行 + Team Lead 汇总</Badge>}
                  </div>
                  <h3 className="font-serif-editorial text-lg font-bold mt-1.5 leading-snug">
                    {skillDetail.title}
                  </h3>
                </div>
                <button
                  onClick={() => setShowSource((v) => !v)}
                  className="px-2.5 py-1 rounded-md border border-[var(--border)] text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                >
                  {showSource ? "收起指令原文" : "查看 Skill 指令"}
                </button>
              </div>

              {showSource ? (
                <div className="max-h-96 overflow-y-auto p-4 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
                  <MarkdownDoc
                    content={skillDetail.content}
                    basePath={skillDetail.source_path}
                    onOpenReport={() => {}}
                  />
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--ink-muted)]">
                      分析对象 / 参数（对应 <code>$ARGUMENTS</code>）
                    </label>
                    <input
                      value={args}
                      onChange={(e) => setArgs(e.target.value)}
                      placeholder="例如：五粮液 / 腾讯 2026Q3 / 中国存储芯片行业"
                      className="w-full px-3 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[var(--ink-muted)]">可选行情快照</label>
                      <select
                        value={quoteMarket}
                        onChange={(e) => setQuoteMarket(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
                      >
                        <option value="">不附加行情</option>
                        <option value="ashare">A 股（腾讯行情）</option>
                        <option value="twstock">台股（FinMind）</option>
                      </select>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-xs font-medium text-[var(--ink-muted)]">股票代码（可选）</label>
                      <input
                        value={quoteCode}
                        onChange={(e) => setQuoteCode(e.target.value)}
                        disabled={!quoteMarket}
                        placeholder={quoteMarket === "twstock" ? "如 2330" : "如 600519 / 000858"}
                        className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm font-mono disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--ink-muted)]">
                      附加参考材料（可选，可粘贴财报摘要、电话会纪要或公告）
                    </label>
                    <textarea
                      value={extraContext}
                      onChange={(e) => setExtraContext(e.target.value)}
                      rows={3}
                      placeholder="粘贴你希望模型基于其分析的一手数据或摘要..."
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[var(--ink-subtle)]">
                      自动注入今日基准日期与 AGENTS.md 客观投研原则；结果仅保存于 gitignored 的 local/
                    </span>
                    <div className="flex items-center gap-2">
                      {activeRun?.status === "running" && (
                        <button
                          onClick={cancelRun}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--danger)]/40 text-[var(--danger)] text-sm font-medium cursor-pointer"
                        >
                          <Square className="w-3.5 h-3.5" /> 取消
                        </button>
                      )}
                      <button
                        onClick={startRun}
                        disabled={launching || !args.trim() || activeRun?.status === "running"}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {launching ? "启动中..." : "开始分析"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* Output card */}
          {activeRun && (
            <Card className="p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      activeRun.status === "done"
                        ? "accent"
                        : activeRun.status === "error"
                        ? "danger"
                        : "warn"
                    }
                  >
                    {activeRun.stage || activeRun.status}
                  </Badge>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {activeRun.backend} · {activeRun.model}
                    {activeRun.duration_s !== null ? ` · ${activeRun.duration_s}s` : ""}
                  </span>
                  {activeRun.l1_summary && (
                    <Badge
                      tone={
                        activeRun.l1_summary.verdict_hint === "PASS"
                          ? "accent"
                          : activeRun.l1_summary.verdict_hint === "REVISE"
                          ? "warn"
                          : "danger"
                      }
                    >
                      L1: {activeRun.l1_summary.verdict_hint}
                    </Badge>
                  )}
                </div>
                {displayedMarkdown && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      onClick={copyOutput}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                    >
                      {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? "已复制" : "复制"}
                    </button>
                    <button
                      onClick={downloadOutput}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border)] hover:bg-[var(--surface-muted)] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> 下载 MD
                    </button>
                    <button
                      onClick={() =>
                        onSendOutputToAudit(`${activeRun.skill_id}:${activeRun.id}`, displayedMarkdown)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" /> 送至抽检台
                    </button>
                  </div>
                )}
              </div>

              {activeRun.is_team && activeRun.roles.length > 0 && (
                <div className="space-y-2.5">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {activeRun.roles.map((role) => (
                      <button
                        key={role.id}
                        onClick={() => role.output && setActiveRoleTab(role.id)}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          activeRoleTab === role.id
                            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                            : "border-[var(--border)] bg-[var(--surface-muted)]/60"
                        } ${role.output ? "cursor-pointer" : "cursor-default"}`}
                      >
                        <div className="text-[11px] font-medium truncate">{role.name}</div>
                        <div className="mt-1 flex items-center justify-between text-[11px]">
                          <Badge
                            tone={
                              role.status === "done"
                                ? "accent"
                                : role.status === "error"
                                ? "danger"
                                : "warn"
                            }
                          >
                            {role.status}
                          </Badge>
                          <span className="tabular-nums text-[var(--ink-subtle)]">
                            {role.duration_s !== null ? `${role.duration_s}s` : ""}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                  {activeRun.output && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <button
                        onClick={() => setActiveRoleTab("lead")}
                        className={`px-2.5 py-1 rounded-md border cursor-pointer ${
                          activeRoleTab === "lead"
                            ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                            : "border-[var(--border)] text-[var(--ink-muted)]"
                        }`}
                      >
                        综合定稿（Team Lead）
                      </button>
                      {activeRun.roles.map((r) => (
                        <button
                          key={r.id}
                          disabled={!r.output}
                          onClick={() => setActiveRoleTab(r.id)}
                          className={`px-2.5 py-1 rounded-md border cursor-pointer disabled:opacity-40 ${
                            activeRoleTab === r.id
                              ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                              : "border-[var(--border)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {r.name.split(" · ")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeRun.error && <ErrorBanner message={activeRun.error} />}

              {activeRun.l1_summary && activeRun.l1_summary.fails.length > 0 && (
                <div className="p-3 rounded-lg bg-[var(--warn-soft)] border border-[var(--warn)]/30 text-xs text-[var(--warn)] space-y-1">
                  <div className="font-semibold">L1 确定性检查提示：</div>
                  {activeRun.l1_summary.fails.map((f) => (
                    <div key={f.id}>
                      • {f.id}: {f.reason || f.status}
                    </div>
                  ))}
                </div>
              )}

              {activeRun.status === "running" && !displayedMarkdown ? (
                <LoadingState label={activeRun.stage || "模型分析中..."} />
              ) : displayedMarkdown ? (
                <MarkdownDoc
                  content={displayedMarkdown}
                  basePath={`skills/${activeRun.skill_id}.md`}
                  onOpenReport={() => {}}
                />
              ) : null}
            </Card>
          )}

          {!activeRun && (
            <Card className="p-10 text-center text-sm text-[var(--ink-muted)] space-y-2">
              <Sparkles className="w-6 h-6 text-[var(--accent)] mx-auto opacity-80" />
              <div>在左侧选定一个 Skill，填入公司名或行业后点击「开始分析」。</div>
              <div className="text-xs text-[var(--ink-subtle)]">
                若尚未配置真实 API Key，默认可用 Mock 演示模式体验完整单 Skill 与 4 角色团队并行流程。
              </div>
            </Card>
          )}
        </div>
      </div>

      {showSettings && (
        <AISettingsModal
          config={aiCfg}
          onClose={() => setShowSettings(false)}
          onSaved={(cfg) => {
            setAiCfg(cfg);
            setShowSettings(false);
          }}
        />
      )}
    </div>
  );
}

function AISettingsModal({
  config,
  onClose,
  onSaved,
}: {
  config: AIConfig | null;
  onClose: () => void;
  onSaved: (cfg: AIConfig) => void;
}) {
  const [backend, setBackend] = useState(config?.backend || "mock");
  const [baseUrl, setBaseUrl] = useState(config?.base_url || "https://api.openai.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(config?.model || "gpt-4o-mini");
  const [timeout, setTimeoutVal] = useState(String(config?.timeout || 180));
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const save = async (clearKey = false) => {
    setSaving(true);
    setMsg(null);
    try {
      const updated = await api.saveAIConfig({
        backend,
        base_url: baseUrl,
        api_key: apiKey || undefined,
        clear_api_key: clearKey,
        model,
        timeout: Number(timeout) || 180,
      });
      onSaved(updated);
    } catch (e: any) {
      setMsg({ kind: "err", text: e.message });
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setMsg(null);
    try {
      // Persist current fields before testing (keeps existing key if blank)
      await api.saveAIConfig({
        backend,
        base_url: baseUrl,
        api_key: apiKey || undefined,
        model,
        timeout: Number(timeout) || 180,
      });
      const res = await api.testAI();
      setMsg({ kind: "ok", text: `连接成功（${res.backend} / ${res.model}，${res.duration_s}s）：${res.reply_preview}` });
      setApiKey("");
    } catch (e: any) {
      setMsg({ kind: "err", text: e.message });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
      <Card className="w-full max-w-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-serif-editorial text-lg font-bold">AI 接口设置</h3>
            <p className="text-xs text-[var(--ink-muted)]">
              保存至 gitignored 的 <code>local/workbench_config.json</code>（权限 0600，绝不提交 Git）
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-[var(--surface-muted)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--ink-muted)]">调用通道（Backend）</label>
            <select
              value={backend}
              onChange={(e) => setBackend(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)]"
            >
              <option value="mock">Mock 演示桩（免 Key，离线验证流程）</option>
              <option value="openai">OpenAI 兼容接口（OpenAI / OpenRouter / DeepSeek / Ollama）</option>
              <option value="anthropic">Anthropic Messages API</option>
              <option value="agy">Antigravity CLI (agy) {config?.available_backends.agy ? "✓" : "（未安装）"}</option>
              <option value="claude">Claude Code CLI (claude) {config?.available_backends.claude ? "✓" : "（未安装）"}</option>
              <option value="codex">Codex CLI (codex) {config?.available_backends.codex ? "✓" : "（未安装）"}</option>
            </select>
          </div>

          {(backend === "openai" || backend === "anthropic") && (
            <>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--ink-muted)]">Base URL</label>
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-xs"
                />
                {backend === "openai" && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {QUICK_URLS.map((q) => (
                      <button
                        key={q.label}
                        onClick={() => {
                          setBaseUrl(q.url);
                          setModel(q.model);
                        }}
                        className="px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-muted)] text-[11px] cursor-pointer hover:border-[var(--accent)]"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <label className="font-medium text-[var(--ink-muted)]">API Key</label>
                  {config?.has_api_key && (
                    <span className="text-[var(--accent)]">
                      已存 {config.api_key_masked}（来源：{config.key_source}）
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={config?.has_api_key ? "留空保持现有密钥不变" : "粘贴 API Key"}
                    className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-xs"
                  />
                  {config?.has_api_key && (
                    <button
                      onClick={() => save(true)}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
                    >
                      清除
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <label className="text-xs font-medium text-[var(--ink-muted)]">模型名称</label>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="如 gpt-4o / deepseek-chat / claude-sonnet-4-5"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--ink-muted)]">超时（秒）</label>
              <input
                type="number"
                value={timeout}
                onChange={(e) => setTimeoutVal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] tabular-nums text-xs"
              />
            </div>
          </div>
        </div>

        {msg && (
          <div
            className={`px-3 py-2 rounded-lg text-xs border ${
              msg.kind === "ok"
                ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent)]/25"
                : "bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/25"
            }`}
          >
            {msg.text}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <button
            onClick={test}
            disabled={testing || saving}
            className="px-3.5 py-2 rounded-lg border border-[var(--border)] text-xs font-medium hover:bg-[var(--surface-muted)] cursor-pointer disabled:opacity-50"
          >
            {testing ? "测试中..." : "测试连接"}
          </button>
          <button
            onClick={() => save(false)}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            {saving ? "保存中..." : "保存设置"}
          </button>
        </div>
      </Card>
    </div>
  );
}
