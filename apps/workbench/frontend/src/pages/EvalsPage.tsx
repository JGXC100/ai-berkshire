import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { EvalsOverview } from "../lib/api";
import { Badge, Card, KpiCard, SectionTitle } from "../components/ui";

export function EvalsPage({ data }: { data: EvalsOverview }) {
  const s = data.offline_summary;
  const panelData = data.forecast.panel50.groups.map((g) => ({
    label: `panel50/${g.split}`,
    基线SAE: g.baseline_sae,
    候选SAE: g.candidate_sae,
    倍数命中: g.factor_two_rate,
  }));
  const multiData = data.forecast.multi.groups.map((g) => ({
    label: `multi/${g.split}`,
    基线SAE: g.baseline_sae,
    候选SAE: g.candidate_sae,
    倍数命中: g.factor_two_rate,
  }));
  const chartData = [...panelData, ...multiData];

  const mainRows = data.leaderboard.main;
  const mainCols = mainRows[0] ? Object.keys(mainRows[0]) : [];

  return (
    <div className="space-y-6">
      <SectionTitle
        title="评测与十年预测控制台"
        sub={
          s
            ? `离线快照 commit ${s.commit.slice(0, 7)} · protocol ${s.protocol_sha256.slice(0, 10)}`
            : "实时复算 evals/forecast.py 与 report_audit 确定性回归"
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <KpiCard label="单元测试" value={s ? s.unit_tests : "—"} sub="offline.py 统计" tone="accent" />
        <KpiCard
          label="审计回归"
          value={`${data.audit_regression.passed}/${data.audit_regression.total}`}
          sub="进程内 compute_verdict"
          tone={data.audit_regression.passed === data.audit_regression.total ? "accent" : "danger"}
        />
        <KpiCard label="残缺拦截" value={s ? `${s.mock_rejected}/${s.pack_count}` : "—"} sub="mock 全轨 P0 拦截" />
        <KpiCard label="好样本 L1 通过" value={s ? `${s.good_passed}/${s.good_total}` : "—"} sub="校准集零误杀" />
        <KpiCard label="坏样本 L1 标记" value={s ? `${s.bad_flagged}/${s.bad_total}` : "—"} sub="其余需 L2 裁判" tone="warn" />
      </div>

      {/* Leaderboard */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between">
          <h3 className="text-sm font-semibold">模型 + Harness 主榜（evals/LEADERBOARD.md）</h3>
          <Badge>只读解析</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs tabular-nums">
            <thead className="bg-[var(--surface-muted)] text-[var(--ink-muted)] border-b border-[var(--border)]">
              <tr>
                {mainCols.map((c) => (
                  <th key={c} className="p-3 text-left whitespace-nowrap">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {mainRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-[var(--surface-muted)]/50">
                  {mainCols.map((c) => (
                    <td key={c} className="p-3 whitespace-nowrap">
                      {row[c]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Forecast comparison */}
      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold">十年归母利润回放 · 公司等权标准化绝对误差</h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">数值越低越好（panel50 / multi 对比年增 5% 基线）</p>
            </div>
            <Badge tone="warn">{data.forecast.panel50.decision}</Badge>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--ink-muted)" }} />
                <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                <Tooltip contentStyle={{ background: "var(--surface)", borderColor: "var(--border)", borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="基线SAE" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="候选SAE" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h3 className="text-sm font-semibold">26 项审计回归状态矩阵</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
            {data.audit_regression.cases.map((c) => (
              <div
                key={`${c.split}-${c.id}`}
                className={`px-2 py-1.5 rounded-md border text-[11px] font-mono flex items-center justify-between gap-1 ${
                  c.passed
                    ? "bg-[var(--accent-soft)] border-[var(--accent)]/20 text-[var(--accent-ink)]"
                    : "bg-[var(--danger-soft)] border-[var(--danger)]/30 text-[var(--danger)]"
                }`}
              >
                <span className="truncate">{c.id}</span>
                <span>{c.actual}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
