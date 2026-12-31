import { useEffect, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { RefreshCw, Search } from "lucide-react";
import { api } from "../lib/api";
import { Badge, Card, ErrorBanner, LoadingState, SectionTitle } from "../components/ui";

type MarketTab = "buffett" | "morningstar" | "quotes";

export function MarketsPage() {
  const [tab, setTab] = useState<MarketTab>("buffett");
  return (
    <div className="space-y-6">
      <SectionTitle
        title="筛股与市场数据"
        sub="静态快照离线条目秒开；A 股 / 台股实时行情仅在点击查询时按需拉取（后端 60s TTL 缓存）"
      />
      <div className="flex flex-wrap gap-2">
        {[
          { id: "buffett" as MarketTab, label: "巴菲特三地筛股" },
          { id: "morningstar" as MarketTab, label: "晨星公允价值折价" },
          { id: "quotes" as MarketTab, label: "A 股 / 台股实时行情" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-sm border cursor-pointer ${
              tab === t.id
                ? "bg-[var(--accent)] text-white border-[var(--accent)] font-medium"
                : "bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "buffett" && <BuffettPanel />}
      {tab === "morningstar" && <MorningstarPanel />}
      {tab === "quotes" && <QuotesPanel />}
    </div>
  );
}

function BuffettPanel() {
  const [q, setQ] = useState("");
  const [market, setMarket] = useState("");
  const [tier, setTier] = useState("");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .buffett({ q, market, tier, limit: 100, offset: 0 })
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [q, market, tier]);

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索代码或公司简称"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
          />
        </div>
        <select value={market} onChange={(e) => setMarket(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm">
          <option value="">全部市场</option>
          {data?.facets.markets.map((m: any) => (
            <option key={m.name} value={m.name}>
              {m.name} ({m.count})
            </option>
          ))}
        </select>
        <select value={tier} onChange={(e) => setTier(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm">
          <option value="">全部通过层级</option>
          {data?.facets.tiers.map((t: any) => (
            <option key={t.name} value={t.name}>
              {t.name} ({t.count})
            </option>
          ))}
        </select>
      </Card>
      {err && <ErrorBanner message={err} />}
      {!data ? (
        <LoadingState />
      ) : (
        <Card className="overflow-hidden">
          <div className="px-4 py-2.5 text-xs text-[var(--ink-muted)] border-b border-[var(--border)] flex justify-between">
            <span>来源：{data.source}</span>
            <span className="tabular-nums">共 {data.total} 条（显示前 {data.items.length} 条）</span>
          </div>
          <div className="overflow-x-auto max-h-[60vh]">
            <table className="w-full text-sm tabular-nums">
              <thead className="sticky top-0 bg-[var(--surface-muted)]">
                <tr className="border-b border-[var(--border)] text-xs text-[var(--ink-muted)]">
                  <th className="p-3 text-left">代码</th>
                  <th className="p-3 text-left">公司简称</th>
                  <th className="p-3 text-left">市场</th>
                  <th className="p-3 text-left">最高通过层级</th>
                  <th className="p-3 text-left">复核项</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.items.map((r: any, i: number) => (
                  <tr key={`${r["代码"]}-${i}`} className="hover:bg-[var(--surface-muted)]/50">
                    <td className="p-3 font-mono text-xs">{r["代码"]}</td>
                    <td className="p-3 font-medium">{r["公司简称"]}</td>
                    <td className="p-3">
                      <Badge>{r["市场"]}</Badge>
                    </td>
                    <td className="p-3">
                      <Badge tone="accent">{r["最高通过层级"]}</Badge>
                    </td>
                    <td className="p-3 text-xs text-[var(--ink-muted)]">{r["复核项"]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function MorningstarPanel() {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [moat, setMoat] = useState("");
  const [minUpside, setMinUpside] = useState("");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .morningstar({ q, sector, moat, min_upside: minUpside, limit: 100, offset: 0 })
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [q, sector, moat, minUpside]);

  return (
    <div className="space-y-4">
      <Card className="p-4 grid sm:grid-cols-4 gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="代码 / 公司名 / 行业" className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm" />
        <select value={sector} onChange={(e) => setSector(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm">
          <option value="">全部行业</option>
          {data?.facets.sectors.map((s: any) => (
            <option key={s.name} value={s.name}>
              {s.name} ({s.count})
            </option>
          ))}
        </select>
        <select value={moat} onChange={(e) => setMoat(e.target.value)} className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm">
          <option value="">全部护城河</option>
          {data?.facets.moats.map((m: any) => (
            <option key={m.name} value={m.name}>
              {m.name} ({m.count})
            </option>
          ))}
        </select>
        <input value={minUpside} onChange={(e) => setMinUpside(e.target.value)} placeholder="最低潜在涨幅 %" className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm tabular-nums" />
      </Card>
      {err && <ErrorBanner message={err} />}
      {data && (
        <>
          <Card className="p-5">
            <h3 className="text-sm font-semibold mb-3">收盘价 vs 公允价值散点图（前 250 条匹配）</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" dataKey="close_price" name="收盘价" unit="$" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                  <YAxis type="number" dataKey="fair_value" name="公允价值" unit="$" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                  <ZAxis type="number" dataKey="upside_pct" range={[30, 180]} name="潜在涨幅%" />
                  <Tooltip
                    cursor={{ strokeDasharray: "3 3" }}
                    formatter={(val: any, name: any) => [val, name]}
                    content={({ payload }) => {
                      const d = payload?.[0]?.payload;
                      if (!d) return null;
                      return (
                        <div className="p-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs shadow-sm tabular-nums">
                          <div className="font-semibold">{d.ticker} · {d.name}</div>
                          <div>现价 ${d.close_price} / 公允 ${d.fair_value}</div>
                          <div className="text-[var(--accent)]">潜在涨幅 {d.upside_pct}% · {d.moat}</div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={data.scatter} fill="var(--chart-1)" fillOpacity={0.65} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="px-4 py-2.5 text-xs text-[var(--ink-muted)] border-b border-[var(--border)] flex justify-between">
              <span>快照：{data.source}</span>
              <span className="tabular-nums">共 {data.total} 条（显示前 {data.items.length} 条）</span>
            </div>
            <div className="overflow-x-auto max-h-[55vh]">
              <table className="w-full text-sm tabular-nums">
                <thead className="sticky top-0 bg-[var(--surface-muted)] text-xs text-[var(--ink-muted)]">
                  <tr className="border-b border-[var(--border)]">
                    <th className="p-3 text-left">代码</th>
                    <th className="p-3 text-left">名称</th>
                    <th className="p-3 text-right">收盘价</th>
                    <th className="p-3 text-right">公允价值</th>
                    <th className="p-3 text-right">潜在涨幅</th>
                    <th className="p-3 text-left">护城河</th>
                    <th className="p-3 text-left">行业</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {data.items.map((r: any) => (
                    <tr key={`${r.rank}-${r.ticker}`} className="hover:bg-[var(--surface-muted)]/50">
                      <td className="p-3 font-mono text-xs">{r.ticker}</td>
                      <td className="p-3 font-medium">{r.name}</td>
                      <td className="p-3 text-right">{r.close_price ?? "—"}</td>
                      <td className="p-3 text-right">{r.fair_value ?? "—"}</td>
                      <td className="p-3 text-right font-semibold text-[var(--accent)]">{r.upside_pct !== null ? `${r.upside_pct}%` : "—"}</td>
                      <td className="p-3"><Badge>{r.moat}</Badge></td>
                      <td className="p-3 text-xs text-[var(--ink-muted)]">{r.sector}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function QuotesPanel() {
  const [market, setMarket] = useState<"ashare" | "twstock">("ashare");
  const [code, setCode] = useState("600519");
  const [quote, setQuote] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [wl, setWl] = useState<{ watchlist: Record<string, string[]>; fundamentals: Record<string, any> } | null>(null);

  useEffect(() => {
    api.watchlist().then(setWl).catch(() => {});
  }, []);

  const fetchQuote = (m = market, c = code) => {
    setErr("");
    setLoading(true);
    const fn = m === "ashare" ? api.quoteAShare : api.quoteTWStock;
    fn(c)
      .then(setQuote)
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  };

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <select
            value={market}
            onChange={(e) => {
              const next = e.target.value as "ashare" | "twstock";
              setMarket(next);
              setCode(next === "ashare" ? "600519" : "2330");
              setQuote(null);
            }}
            className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm"
          >
            <option value="ashare">A 股（腾讯行情）</option>
            <option value="twstock">台股（FinMind）</option>
          </select>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={market === "ashare" ? "600519 / 000858" : "2330 / 2454"}
            className="flex-1 px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm font-mono"
          />
          <button
            onClick={() => fetchQuote()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            查询实时行情
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {(market === "ashare" ? ["600519", "000858", "600036", "000807"] : ["2330", "2454", "2317"]).map((sym) => (
            <button
              key={sym}
              onClick={() => {
                setCode(sym);
                fetchQuote(market, sym);
              }}
              className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface-muted)] font-mono cursor-pointer hover:border-[var(--accent)]"
            >
              {sym}
            </button>
          ))}
        </div>

        {err && <ErrorBanner message={err} />}

        {quote && (
          <div className="p-4 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-serif-editorial text-lg font-bold">
                  {quote.quote.name} ({quote.quote.code})
                </span>
                <Badge tone="accent">{quote.market}</Badge>
                {quote.cached && <Badge tone="warn">60s 缓存命中</Badge>}
              </div>
              <span className="text-xs text-[var(--ink-muted)]">
                来源：{quote.source} · {quote.fetched_at}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
              <div><div className="text-[11px] text-[var(--ink-subtle)]">最新价</div><div className="text-xl font-semibold">{quote.quote.price}</div></div>
              <div><div className="text-[11px] text-[var(--ink-subtle)]">涨跌幅</div><div className="text-xl font-semibold">{quote.quote.change_pct ?? "—"}%</div></div>
              <div><div className="text-[11px] text-[var(--ink-subtle)]">PE / PB</div><div className="text-xl font-semibold">{quote.quote.pe ?? "—"} / {quote.quote.pb ?? "—"}</div></div>
              <div><div className="text-[11px] text-[var(--ink-subtle)]">52周区间</div><div className="text-sm font-medium mt-1">{quote.quote.low_52w ?? "—"} ~ {quote.quote.high_52w ?? "—"}</div></div>
            </div>
            {quote.quote.market_cap_check && (
              <div className="text-xs text-[var(--ink-muted)] border-t border-[var(--border)] pt-2">
                市值自洽核验：{quote.quote.market_cap_check}
              </div>
            )}
          </div>
        )}
      </Card>

      {wl && (
        <Card className="p-5 space-y-4">
          <h3 className="text-sm font-semibold">仓库自选池快照（data/watchlist.json）</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {Object.entries(wl.watchlist).map(([group, symbols]) => (
              <div key={group} className="p-3 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]">
                <div className="text-[11px] font-mono text-[var(--ink-subtle)] mb-2">{group}</div>
                <div className="flex flex-wrap gap-1.5">
                  {symbols.length === 0 ? (
                    <span className="text-xs text-[var(--ink-subtle)]">（空）</span>
                  ) : (
                    symbols.map((s) => (
                      <Badge key={s}>{s}</Badge>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
