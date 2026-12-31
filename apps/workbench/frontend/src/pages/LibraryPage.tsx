import { useEffect, useState } from "react";
import { FileCheck2, FileText, Search, ShieldAlert } from "lucide-react";
import { api, type ReportDetailResponse, type ReportListResponse } from "../lib/api";
import { MarkdownDoc } from "../components/MarkdownDoc";
import { Badge, Card, ErrorBanner, LoadingState, SectionTitle } from "../components/ui";

export function LibraryPage({
  initialPath,
  initialGroup,
  onClearInitial,
  onSendToAudit,
}: {
  initialPath: string | null;
  initialGroup: string;
  onClearInitial: () => void;
  onSendToAudit: (path: string) => void;
}) {
  const [q, setQ] = useState("");
  const [bucket, setBucket] = useState("");
  const [group, setGroup] = useState(initialGroup);
  const [rtype, setRtype] = useState("");
  const [includeDrafts, setIncludeDrafts] = useState(false);
  const [bodySearch, setBodySearch] = useState(false);
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState<ReportListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectedPath, setSelectedPath] = useState<string | null>(initialPath);
  const [detail, setDetail] = useState<ReportDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    if (initialGroup) {
      setGroup(initialGroup);
      setOffset(0);
      onClearInitial();
    }
  }, [initialGroup, onClearInitial]);

  useEffect(() => {
    if (initialPath) {
      setSelectedPath(initialPath);
      onClearInitial();
    }
  }, [initialPath, onClearInitial]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      api
        .reports({ q, bucket, group, rtype, include_drafts: includeDrafts, body_search: bodySearch, limit: 40, offset })
        .then((res) => {
          if (!active) return;
          setList(res);
          if (!selectedPath && res.items.length > 0) {
            setSelectedPath(res.items[0].path);
          }
        })
        .catch((err) => {
          if (active) setError(err.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q, bucket, group, rtype, includeDrafts, bodySearch, offset]);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setDetailLoading(true);
    setDetailError("");
    api
      .report(selectedPath)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setDetailError(err.message);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPath]);

  return (
    <div className="space-y-5">
      <SectionTitle
        title="研报库"
        sub="统一复用 tools/_catalog.py 与 reports/index.json · 覆盖 reports/、投资炼丹/ 与 筛选公司/"
      />

      {/* Filter Bar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[var(--ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setOffset(0);
              }}
              placeholder="搜索公司、标题、关键词或日期（如 拼多多 2026-12）"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            value={bucket}
            onChange={(e) => {
              setBucket(e.target.value);
              setGroup("");
              setOffset(0);
            }}
            className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="">全部 Bucket</option>
            {list?.facets.buckets.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name} ({b.count})
              </option>
            ))}
          </select>
          <select
            value={rtype}
            onChange={(e) => {
              setRtype(e.target.value);
              setOffset(0);
            }}
            className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="">全部类型</option>
            {list?.facets.types.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.count})
              </option>
            ))}
          </select>
          <select
            value={group}
            onChange={(e) => {
              setGroup(e.target.value);
              setOffset(0);
            }}
            className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm max-w-[190px]"
          >
            <option value="">全部公司/专题</option>
            {list?.facets.groups.map((g) => (
              <option key={g.name} value={g.name}>
                {g.name} ({g.count})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeDrafts}
                onChange={(e) => {
                  setIncludeDrafts(e.target.checked);
                  setOffset(0);
                }}
                className="accent-[var(--accent)]"
              />
              显示底稿（Draft）
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={bodySearch}
                onChange={(e) => {
                  setBodySearch(e.target.checked);
                  setOffset(0);
                }}
                className="accent-[var(--accent)]"
              />
              检索正文全文（较慢）
            </label>
            {(q || bucket || group || rtype) && (
              <button
                onClick={() => {
                  setQ("");
                  setBucket("");
                  setGroup("");
                  setRtype("");
                  setOffset(0);
                }}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                重置筛选
              </button>
            )}
          </div>
          <span className="tabular-nums">匹配 {list?.total ?? "—"} 篇</span>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}

      {/* Master-detail */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <Card className="lg:col-span-4 min-w-0 overflow-hidden">
          <div className="max-h-[72vh] overflow-y-auto divide-y divide-[var(--border)]">
            {loading && !list ? (
              <LoadingState />
            ) : list && list.items.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--ink-muted)]">未匹配到报告</div>
            ) : (
              list?.items.map((it) => {
                const active = it.path === selectedPath;
                return (
                  <button
                    key={it.path}
                    onClick={() => setSelectedPath(it.path)}
                    className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                      active ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-muted)]/70"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-sm leading-snug line-clamp-2 ${active ? "font-semibold text-[var(--accent-ink)]" : "font-medium"}`}>
                        {it.title}
                      </span>
                      {it.is_draft && <Badge tone="warn">Draft</Badge>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                      <span>{it.date || "—"}</span>
                      <span>·</span>
                      <span>{it.group}</span>
                      <span>·</span>
                      <span>{it.type}</span>
                      {it.body_match && <Badge tone="accent">正文命中</Badge>}
                    </div>
                  </button>
                );
              })
            )}
          </div>
          {list && list.total > list.limit && (
            <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-between text-xs">
              <button
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - 40))}
                className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40 cursor-pointer"
              >
                上一页
              </button>
              <span className="tabular-nums text-[var(--ink-muted)]">
                {offset + 1}–{Math.min(offset + 40, list.total)} / {list.total}
              </span>
              <button
                disabled={offset + 40 >= list.total}
                onClick={() => setOffset((o) => o + 40)}
                className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] disabled:opacity-40 cursor-pointer"
              >
                下一页
              </button>
            </div>
          )}
        </Card>

        {/* Reader pane */}
        <Card className="lg:col-span-8 min-w-0 overflow-hidden p-5 md:p-8 min-h-[60vh]">
          {detailLoading ? (
            <LoadingState label="正在读取报告原文..." />
          ) : detailError ? (
            <ErrorBanner message={detailError} />
          ) : detail ? (
            <div className="space-y-6">
              <div className="border-b border-[var(--border)] pb-4 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{detail.meta.bucket}</Badge>
                  <Badge>{detail.meta.group}</Badge>
                  <Badge>{detail.meta.type}</Badge>
                  {detail.meta.is_draft && <Badge tone="warn">Draft 底稿</Badge>}
                  <span className="text-xs text-[var(--ink-subtle)] tabular-nums ml-auto">
                    {detail.meta.date || "—"} · {detail.char_count.toLocaleString()} 字符
                  </span>
                </div>
                <h1 className="font-serif-editorial text-2xl font-bold leading-snug">
                  {detail.meta.title}
                </h1>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                  <code className="font-mono text-[11px] bg-[var(--surface-muted)] px-2 py-1 rounded break-all">
                    {detail.meta.path}
                  </code>
                  <button
                    onClick={() => onSendToAudit(detail.meta.path)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <FileCheck2 className="w-3.5 h-3.5" />
                    送至数据抽检台
                  </button>
                </div>
              </div>

              <MarkdownDoc
                content={detail.content}
                basePath={detail.meta.path}
                onOpenReport={(p) => setSelectedPath(p)}
              />

              {detail.workpapers.length > 0 && (
                <div className="pt-5 border-t border-[var(--border)] space-y-2.5">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-[var(--warn)]" />
                    关联底稿与核验（{detail.workpapers.length}）
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {detail.workpapers.map((w) => (
                      <button
                        key={w.path}
                        onClick={() => setSelectedPath(w.path)}
                        className="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 text-left hover:border-[var(--accent)] cursor-pointer"
                      >
                        <div className="text-xs font-medium truncate">{w.title}</div>
                        <div className="text-[11px] text-[var(--ink-subtle)] mt-0.5 truncate">
                          {w.reason} · {w.path}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {detail.related.length > 0 && (
                <div className="pt-5 border-t border-[var(--border)] space-y-2.5">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[var(--accent)]" />
                    同组其他报告
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {detail.related.slice(0, 8).map((r) => (
                      <button
                        key={r.path}
                        onClick={() => setSelectedPath(r.path)}
                        className="p-2.5 rounded-lg border border-[var(--border)] text-left hover:bg-[var(--surface-muted)] cursor-pointer"
                      >
                        <div className="text-xs font-medium truncate">{r.title}</div>
                        <div className="text-[11px] text-[var(--ink-subtle)] mt-0.5 tabular-nums">
                          {r.date || "—"} · {r.type}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="py-20 text-center text-sm text-[var(--ink-muted)]">从左侧选择一篇报告阅读</div>
          )}
        </Card>
      </div>
    </div>
  );
}
