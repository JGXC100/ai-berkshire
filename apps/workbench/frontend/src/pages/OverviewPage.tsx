import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverviewData } from "../lib/api";
import { Badge, Card, KpiCard, SectionTitle } from "../components/ui";

const BAR_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "#64748b", "#0ea5e9"];

export function OverviewPage({
  data,
  onOpenReport,
  onFilterCompany,
  onNavigate,
}: {
  data: OverviewData;
  onOpenReport: (path: string) => void;
  onFilterCompany: (company: string) => void;
  onNavigate: (tab: "library" | "tools" | "markets" | "evals") => void;
}) {
  const { stats } = data;
  return (
    <div className="space-y-7">
      <SectionTitle
        title="投研全景概览"
        sub={`数据加载于 ${data.loaded_at} · 最新报告日期 ${stats.latest_date || "—"}`}
        action={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate("library")}
              className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 cursor-pointer"
            >
              浏览研报库
            </button>
            <button
              onClick={() => onNavigate("tools")}
              className="px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              打开估值台
            </button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <KpiCard label="成品研报" value={stats.published_count.toLocaleString()} sub={`总索引 ${stats.indexed_count}`} tone="accent" />
        <KpiCard label="待审底稿" value={stats.draft_count.toLocaleString()} sub="默认隐藏于阅读视图" />
        <KpiCard label="覆盖公司" value={stats.company_count.toLocaleString()} sub="含公众号映射" />
        <KpiCard label="巴菲特筛股" value={stats.buffett_shortlist_count.toLocaleString()} sub="三地入围清单" />
        <KpiCard label="晨星折价库" value={stats.morningstar_count.toLocaleString()} sub="快照 CSV 记录" />
        <KpiCard label="数据审计回归" value={stats.audit_pass} sub="report_audit 进程内" tone="accent" />
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold">近 12 个月成品产出</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">按报告日期统计（已排除底稿与重复）</p>
            </div>
            <Badge tone="accent">实时统计</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.months} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="篇数" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold">按 Report Bucket 分布</h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">来自统一 _catalog 分类规则</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.buckets} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={68} tick={{ fontSize: 11, fill: "var(--ink-muted)" }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="篇数" radius={[0, 4, 4, 0]}>
                  {data.buckets.map((b, idx) => (
                    <Cell key={b.name} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom grid */}
      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">最新成品报告</h3>
            <button
              onClick={() => onNavigate("library")}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              查看全部 →
            </button>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {data.recent_reports.map((it) => (
              <button
                key={it.path}
                onClick={() => onOpenReport(it.path)}
                className="w-full py-2.5 flex items-start justify-between gap-3 text-left hover:bg-[var(--surface-muted)]/60 -mx-2 px-2 rounded-md transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--ink)] truncate">{it.title}</div>
                  <div className="text-xs text-[var(--ink-muted)] mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="tabular-nums">{it.date || "—"}</span>
                    <span>·</span>
                    <span>{it.group}</span>
                    <span>·</span>
                    <span>{it.bucket}</span>
                  </div>
                </div>
                <Badge>{it.type}</Badge>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-5">
          <div>
            <h3 className="text-sm font-semibold mb-3">报告最多的公司</h3>
            <div className="flex flex-wrap gap-2">
              {data.top_companies.map((c) => (
                <button
                  key={c.name}
                  onClick={() => onFilterCompany(c.name)}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] text-xs hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer tabular-nums"
                >
                  {c.name} <span className="opacity-65 ml-0.5">{c.count}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)]">
            <h3 className="text-sm font-semibold mb-2.5">内容类型分布</h3>
            <div className="space-y-1.5">
              {data.types.slice(0, 7).map((t) => (
                <div key={t.name} className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-muted)]">{t.name}</span>
                  <span className="tabular-nums font-medium">{t.count}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
