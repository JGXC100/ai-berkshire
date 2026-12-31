import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Trash2 } from "lucide-react";
import { api, type TerminalCalcResponse, type TerminalPresets } from "../lib/api";
import { Badge, Card, ErrorBanner, SectionTitle } from "../components/ui";

type ToolTab = "terminal" | "mcap" | "cross" | "calc" | "audit";

export function ToolsPage({
  auditInitialPath,
  auditInitialText,
}: {
  auditInitialPath: string | null;
  auditInitialText?: { label: string; text: string } | null;
}) {
  const [tab, setTab] = useState<ToolTab>(auditInitialPath || auditInitialText ? "audit" : "terminal");

  useEffect(() => {
    if (auditInitialPath || auditInitialText) {
      setTab("audit");
    }
  }, [auditInitialPath, auditInitialText]);

  const tabs: { id: ToolTab; label: string }[] = [
    { id: "terminal", label: "终值 PE / 情景 IRR" },
    { id: "mcap", label: "市值验算" },
    { id: "cross", label: "多源交叉验证" },
    { id: "calc", label: "精确 Decimal 计算器" },
    { id: "audit", label: "报告数据抽检与判决" },
  ];

  return (
    <div className="space-y-6">
      <SectionTitle
        title="估值与审计工具台"
        sub="所有计算直接调用仓库 tools/ 下的纯函数接口（financial_rigor / terminal_value / report_audit）"
      />

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-sm border transition-colors cursor-pointer ${
              tab === t.id
                ? "bg-[var(--accent)] text-white border-[var(--accent)] font-medium"
                : "bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "terminal" && <TerminalPanel />}
      {tab === "mcap" && <MarketCapPanel />}
      {tab === "cross" && <CrossValidatePanel />}
      {tab === "calc" && <ExactCalcPanel />}
      {tab === "audit" && <AuditPanel initialPath={auditInitialPath || ""} initialText={auditInitialText || null} />}
    </div>
  );
}

function TerminalPanel() {
  const [presets, setPresets] = useState<TerminalPresets | null>(null);
  const [company, setCompany] = useState("腾讯");
  const [currency, setCurrency] = useState("HKD");
  const [roic, setRoic] = useState(0.2);
  const [g, setG] = useState(0.03);
  const [r, setR] = useState(0.1);
  const [result, setResult] = useState<TerminalCalcResponse | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.terminalPresets().then(setPresets).catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    setErr("");
    api
      .terminalCalc({ roic, g, r, company, currency })
      .then(setResult)
      .catch((e) => setErr(e.message));
  }, [roic, g, r, company, currency]);

  return (
    <div className="grid lg:grid-cols-12 gap-5">
      <Card className="lg:col-span-4 p-5 space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--ink-muted)]">预置公司（可选）</label>
          <select
            value={company}
            onChange={(e) => {
              const name = e.target.value;
              setCompany(name);
              const spec = presets?.presets[name];
              if (spec) {
                setRoic(spec.roic);
                setG(spec.g[1]);
              }
            }}
            className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="">自定义参数</option>
            {presets &&
              Object.keys(presets.presets).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--ink-muted)]">币种口径</label>
          <div className="flex gap-2">
            {["HKD", "USD", "CNY"].map((c) => (
              <button
                key={c}
                onClick={() => setCurrency(c)}
                className={`flex-1 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  currency === c
                    ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          {presets?.currency_bands[currency] && (
            <p className="text-[11px] text-[var(--ink-subtle)]">
              r 区间 {(presets.currency_bands[currency].r[0] * 100).toFixed(1)}%–
              {(presets.currency_bands[currency].r[1] * 100).toFixed(1)}% ·{" "}
              {presets.currency_bands[currency].note}
            </p>
          )}
        </div>

        <SliderField label="增量 ROIC" value={roic} min={0.05} max={0.6} step={0.01} fmt={(v) => `${(v * 100).toFixed(0)}%`} onChange={setRoic} />
        <SliderField label="永续增速 g" value={g} min={0} max={0.06} step={0.005} fmt={(v) => `${(v * 100).toFixed(1)}%`} onChange={setG} />
        <SliderField label="折现率 r" value={r} min={0.05} max={0.15} step={0.005} fmt={(v) => `${(v * 100).toFixed(1)}%`} onChange={setR} />

        {err && <ErrorBanner message={err} />}
      </Card>

      <div className="lg:col-span-8 space-y-5">
        {result && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card className="p-4">
                <div className="text-[11px] text-[var(--ink-subtle)]">退出 PE</div>
                <div className={`text-2xl font-semibold tabular-nums mt-1 ${result.valid ? "text-[var(--accent)]" : "text-[var(--danger)]"}`}>
                  {result.pe !== null ? `${result.pe.toFixed(1)}x` : "失效"}
                </div>
              </Card>
              <Card className="p-4">
                <div className="text-[11px] text-[var(--ink-subtle)]">留存率 g/ROIC</div>
                <div className="text-2xl font-semibold tabular-nums mt-1">{(result.retention * 100).toFixed(1)}%</div>
              </Card>
              <Card className="p-4">
                <div className="text-[11px] text-[var(--ink-subtle)]">派息率</div>
                <div className="text-2xl font-semibold tabular-nums mt-1">{(result.payout * 100).toFixed(1)}%</div>
              </Card>
              <Card className="p-4">
                <div className="text-[11px] text-[var(--ink-subtle)]">分母 r − g</div>
                <div className={`text-2xl font-semibold tabular-nums mt-1 ${result.narrow_spread ? "text-[var(--warn)]" : result.valid ? "text-[var(--ink)]" : "text-[var(--danger)]"}`}>
                  {(result.spread * 100).toFixed(1)}pp
                </div>
              </Card>
            </div>

            {result.narrow_spread && (
              <div className="rounded-lg bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-4 py-2.5 text-xs text-[var(--warn)]">
                分母 r − g 低于 5pp 有效性下限，退出倍数对微小假设变动极度敏感。
              </div>
            )}

            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-3">退出 PE 随折现率 r 敏感性曲线</h3>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={result.curve} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="r_pct" tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                    <YAxis tickFormatter={(v) => `${v}x`} tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                    <Tooltip
                      formatter={(v: any) => [`${v}x`, "退出 PE"]}
                      labelFormatter={(l) => `折现率 r = ${l}%`}
                      contentStyle={{ background: "var(--surface)", borderColor: "var(--border)", borderRadius: 8, fontSize: 12 }}
                    />
                    <ReferenceLine x={Number((r * 100).toFixed(1))} stroke="var(--warn)" strokeDasharray="4 4" />
                    <Line type="monotone" dataKey="pe" stroke="var(--chart-1)" strokeWidth={2.5} dot={{ r: 3 }} connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {result.preset_eval && (
              <Card className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">
                      {result.preset_eval.company} · 三情景十年 IRR（{result.preset_eval.currency}）
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)]">
                      期望 IRR {result.preset_eval.expected_irr ?? "—"}% · 标准差 {result.preset_eval.std_irr ?? "—"}% · 风险调整比{" "}
                      {result.preset_eval.risk_adj_ratio ?? "—"}（Rf={result.preset_eval.rf_pct}%）
                    </p>
                  </div>
                  <Badge tone="accent">预置基准联动</Badge>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm tabular-nums">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-xs text-[var(--ink-muted)]">
                        <th className="py-2 text-left">情景</th>
                        <th className="py-2 text-right">永续增速 g</th>
                        <th className="py-2 text-right">分母 r−g</th>
                        <th className="py-2 text-right">退出 PE</th>
                        <th className="py-2 text-right">10年 IRR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {result.preset_eval.rows.map((row) => (
                        <tr key={row.label}>
                          <td className="py-2 font-medium">{row.label}</td>
                          <td className="py-2 text-right">{(row.g * 100).toFixed(2)}%</td>
                          <td className="py-2 text-right">{(row.spread * 100).toFixed(2)}pp</td>
                          <td className="py-2 text-right">{row.pe !== null ? `${row.pe.toFixed(1)}x` : "失效"}</td>
                          <td className="py-2 text-right font-semibold">{row.irr !== null ? `${row.irr.toFixed(2)}%` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  fmt,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  fmt: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs">
        <span className="font-medium text-[var(--ink-muted)]">{label}</span>
        <span className="tabular-nums font-semibold">{fmt(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[var(--accent)]"
      />
    </div>
  );
}

function MarketCapPanel() {
  const [price, setPrice] = useState("510");
  const [shares, setShares] = useState("9110000000");
  const [reported, setReported] = useState("4650000000000");
  const [currency, setCurrency] = useState("HKD");
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState("");

  const run = () => {
    setErr("");
    api
      .marketCap({ price: Number(price), shares: Number(shares), reported: Number(reported), currency })
      .then(setRes)
      .catch((e) => setErr(e.message));
  };

  return (
    <Card className="p-6 max-w-2xl space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <InputField label="股价" value={price} onChange={setPrice} />
        <InputField label="总股本（股）" value={shares} onChange={setShares} />
        <InputField label="报告市值（原生币种）" value={reported} onChange={setReported} />
        <InputField label="币种" value={currency} onChange={setCurrency} />
      </div>
      <button onClick={run} className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer">
        立即验算
      </button>
      {err && <ErrorBanner message={err} />}
      {res && (
        <div className="p-4 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] space-y-1.5 text-sm tabular-nums">
          <div className="flex items-center gap-2">
            <Badge tone={res.status === "ok" ? "accent" : res.status === "warn" ? "warn" : "danger"}>
              {res.status === "ok" ? "验证通过" : res.status === "warn" ? "小幅偏差" : "偏差超标"}
            </Badge>
            <span>偏差 {res.deviation_pct !== null ? `${res.deviation_pct.toFixed(2)}%` : "∞"}</span>
          </div>
          <div>计算市值：{Number(res.calculated).toLocaleString()} {res.currency}</div>
          <div>报告市值：{Number(res.reported).toLocaleString()} {res.currency}</div>
        </div>
      )}
    </Card>
  );
}

function CrossValidatePanel() {
  const [field, setField] = useState("营业收入（亿元）");
  const [tol, setTol] = useState("2");
  const [rows, setRows] = useState([
    { source: "公司年报", value: "7518" },
    { source: "Yahoo Finance", value: "7500" },
    { source: "StockAnalysis", value: "7520" },
  ]);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState("");

  const run = () => {
    setErr("");
    const values: Record<string, number> = {};
    for (const row of rows) {
      if (row.source.trim() && row.value.trim() !== "") {
        values[row.source.trim()] = Number(row.value);
      }
    }
    api
      .crossValidate({ field, values, tolerance_pct: Number(tol) })
      .then(setRes)
      .catch((e) => setErr(e.message));
  };

  return (
    <Card className="p-6 max-w-3xl space-y-4">
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="sm:col-span-2">
          <InputField label="数据字段名" value={field} onChange={setField} />
        </div>
        <InputField label="容差（%）" value={tol} onChange={setTol} />
      </div>
      <div className="space-y-2">
        {rows.map((row, idx) => (
          <div key={idx} className="flex gap-2">
            <input
              value={row.source}
              onChange={(e) => setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, source: e.target.value } : r)))}
              placeholder="来源名称"
              className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
            />
            <input
              value={row.value}
              onChange={(e) => setRows((rs) => rs.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))}
              placeholder="数值"
              className="w-40 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums"
            />
            <button
              onClick={() => setRows((rs) => rs.filter((_, i) => i !== idx))}
              className="p-2 rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          onClick={() => setRows((rs) => [...rs, { source: "", value: "" }])}
          className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> 添加信源
        </button>
      </div>
      <button onClick={run} className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer">
        交叉验证
      </button>
      {err && <ErrorBanner message={err} />}
      {res && (
        <div className="p-4 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] space-y-2 text-sm tabular-nums">
          <div className="flex items-center gap-2">
            <Badge tone={res.all_consistent ? "accent" : "danger"}>
              {res.all_consistent ? "多源一致" : "存在超差"}
            </Badge>
            <span>中位数共识值：{res.consensus}</span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {res.entries.map((e: any) => (
              <div key={e.source} className="py-1.5 flex justify-between text-xs">
                <span>{e.source}</span>
                <span className={e.ok ? "text-[var(--accent)]" : "text-[var(--danger)]"}>
                  {e.value}（偏差 {e.deviation_pct !== null ? `${e.deviation_pct.toFixed(2)}%` : "∞"}）
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

function ExactCalcPanel() {
  const [expr, setExpr] = useState("(1717 / 1096) ** (1 / 10) - 1");
  const [res, setRes] = useState<{ expr: string; exact: string; formatted: string } | null>(null);
  const [err, setErr] = useState("");

  const run = () => {
    setErr("");
    api.exactCalc(expr).then(setRes).catch((e) => setErr(e.message));
  };

  return (
    <Card className="p-6 max-w-2xl space-y-4">
      <InputField label="算术表达式（Restricted Decimal AST，无浮点漂移）" value={expr} onChange={setExpr} />
      <div className="flex flex-wrap gap-2 text-xs">
        {["0.1 + 0.2", "510 * 9.11e9", "(1 + 0.15) ** 10"].map((sample) => (
          <button
            key={sample}
            onClick={() => setExpr(sample)}
            className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface-muted)] font-mono cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>
      <button onClick={run} className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer">
        精确求值
      </button>
      {err && <ErrorBanner message={err} />}
      {res && (
        <div className="p-4 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] font-mono text-sm space-y-1 break-all">
          <div>格式化：{res.formatted}</div>
          <div className="text-[var(--accent)] font-semibold">精确值：{res.exact}</div>
        </div>
      )}
    </Card>
  );
}

function AuditPanel({
  initialPath,
  initialText,
}: {
  initialPath: string;
  initialText: { label: string; text: string } | null;
}) {
  const [path, setPath] = useState(initialPath || "reports/五粮液/五粮液-research-20261222.md");
  const [items, setItems] = useState<any[]>([]);
  const [verdict, setVerdict] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const extract = () => {
    setErr("");
    setLoading(true);
    setVerdict(null);
    api
      .auditExtract(path, 0.15, 42)
      .then((res) => setItems(res.items || []))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (initialPath) {
      setPath(initialPath);
    }
  }, [initialPath]);

  useEffect(() => {
    if (!initialText?.text) return;
    setErr("");
    setLoading(true);
    setVerdict(null);
    setPath(initialText.label);
    api
      .auditExtractText({ text: initialText.text, label: initialText.label, ratio: 0.15, seed: 42 })
      .then((res) => setItems(res.items || []))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [initialText]);

  const compute = () => {
    setErr("");
    api
      .auditVerdict(
        items.map((it) => ({
          ...it,
          fetched_value: it.fetched_value === "" || it.fetched_value === null ? null : Number(it.fetched_value),
          fetched_value2: it.fetched_value2 === "" || it.fetched_value2 === null ? null : Number(it.fetched_value2),
        }))
      )
      .then(setVerdict)
      .catch((e) => setErr(e.message));
  };

  return (
    <Card className="p-6 space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder="报告相对路径，如 reports/五粮液/五粮液-research-20261222.md"
          className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm font-mono"
        />
        <button onClick={extract} disabled={loading} className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer disabled:opacity-50">
          {loading ? "提取中..." : "抽样 15% 数据点"}
        </button>
      </div>
      {err && <ErrorBanner message={err} />}
      {verdict && (
        <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center gap-3 text-sm tabular-nums">
          <Badge tone={verdict.verdict === "PASS" ? "accent" : verdict.verdict === "REVIEW" ? "warn" : "danger"}>
            判决：{verdict.verdict}
          </Badge>
          <span>通过 {verdict.pass_count}</span>
          <span>警告 {verdict.warn_count}</span>
          <span>不通过 {verdict.fail_count}</span>
          <span>待补证 {verdict.pending_count}</span>
        </div>
      )}
      {items.length > 0 && (
        <div className="space-y-3">
          <div className="overflow-x-auto border border-[var(--border)] rounded-lg">
            <table className="w-full text-xs tabular-nums">
              <thead>
                <tr className="bg-[var(--surface-muted)] border-b border-[var(--border)] text-[var(--ink-muted)]">
                  <th className="p-2.5 text-left">行</th>
                  <th className="p-2.5 text-left">标签</th>
                  <th className="p-2.5 text-right">报告值</th>
                  <th className="p-2.5 text-left">主来源核验值</th>
                  <th className="p-2.5 text-left">主来源名称</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {items.map((it, idx) => (
                  <tr key={it.id}>
                    <td className="p-2.5 text-[var(--ink-subtle)]">{it.line_number}</td>
                    <td className="p-2.5 font-medium max-w-[260px] truncate">{it.label}</td>
                    <td className="p-2.5 text-right">
                      {it.reported_value} {it.unit}
                    </td>
                    <td className="p-2.5">
                      <input
                        value={it.fetched_value ?? ""}
                        onChange={(e) =>
                          setItems((arr) => arr.map((r, i) => (i === idx ? { ...r, fetched_value: e.target.value } : r)))
                        }
                        placeholder="留空=待补证"
                        className="w-28 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg)]"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        value={it.fetched_source ?? ""}
                        onChange={(e) =>
                          setItems((arr) => arr.map((r, i) => (i === idx ? { ...r, fetched_source: e.target.value } : r)))
                        }
                        placeholder="年报/Eastmoney"
                        className="w-36 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg)]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button onClick={compute} className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer">
            执行 compute_verdict 判决
          </button>
        </div>
      )}
    </Card>
  );
}

function InputField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-[var(--ink-muted)]">{label}</label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums focus:outline-none focus:border-[var(--accent)]"
      />
    </div>
  );
}
