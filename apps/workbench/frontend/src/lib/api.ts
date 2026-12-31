export interface ReportMeta {
  id: string;
  title: string;
  path: string;
  bucket: string;
  group: string;
  series?: string;
  type: string;
  date: string;
  status?: string;
  ticker?: string;
  is_draft: boolean;
  body_match?: boolean;
}

export interface OverviewData {
  loaded_at: string;
  stats: {
    published_count: number;
    draft_count: number;
    indexed_count: number;
    company_count: number;
    buffett_shortlist_count: number;
    morningstar_count: number;
    audit_pass: string;
    latest_date: string;
  };
  buckets: { name: string; count: number }[];
  types: { name: string; count: number }[];
  months: { month: string; count: number }[];
  top_companies: { name: string; count: number }[];
  recent_reports: ReportMeta[];
}

export interface ReportListResponse {
  total: number;
  offset: number;
  limit: number;
  items: ReportMeta[];
  facets: {
    buckets: { name: string; count: number }[];
    types: { name: string; count: number }[];
    groups: { name: string; count: number }[];
  };
}

export interface ReportDetailResponse {
  meta: ReportMeta;
  content: string;
  char_count: number;
  workpapers: { path: string; title: string; reason: string }[];
  related: ReportMeta[];
}

export interface TerminalPresets {
  base_r: number;
  min_spread: number;
  rf: Record<string, number>;
  currency_bands: Record<string, { r: [number, number]; g_max: number; rf: number; note: string }>;
  presets: Record<string, { roic: number; g: number[]; p: number[]; irr10: number[]; k: number }>;
}

export interface TerminalCalcResponse {
  roic: number;
  g: number;
  r: number;
  pe: number | null;
  retention: number;
  payout: number;
  spread: number;
  narrow_spread: boolean;
  valid: boolean;
  curve: { r_pct: number; pe: number | null; spread_pct: number; valid: boolean; narrow: boolean }[];
  preset_eval: {
    company: string;
    currency: string;
    rf_pct: number;
    rows: { label: string; g: number; pe: number | null; irr: number | null; spread: number }[];
    expected_irr: number | null;
    std_irr: number | null;
    risk_adj_ratio: number | null;
    curve: { r_pct: number; expected_irr: number | null; risk_adj: number | null }[];
  } | null;
}

export interface AIConfig {
  backend: string;
  base_url: string;
  model: string;
  timeout: number;
  has_api_key: boolean;
  api_key_masked: string;
  key_source: "local" | "env" | "none";
  available_backends: Record<string, boolean>;
  config_path: string;
}

export interface SkillSummary {
  id: string;
  label: string;
  title: string;
  category: string;
  profile: string;
  is_team: boolean;
  roles: { id: string; name: string }[];
  uses_arguments: boolean;
  char_count: number;
  source_path: string;
}

export interface SkillDetail extends Omit<SkillSummary, "uses_arguments" | "char_count" | "roles"> {
  roles: { id: string; name: string; focus: string }[];
  content: string;
}

export interface SkillRunSummary {
  id: string;
  skill_id: string;
  skill_label: string;
  arguments: string;
  status: string;
  backend: string;
  model: string;
  is_team: boolean;
  created_at: string;
  duration_s: number | null;
  l1_status: string | null;
}

export interface SkillRunRecord {
  id: string;
  skill_id: string;
  skill_label: string;
  skill_title: string;
  profile: string;
  arguments: string;
  backend: string;
  model: string;
  is_team: boolean;
  status: "queued" | "running" | "done" | "error" | "cancelled";
  stage: string;
  roles: { id: string; name: string; status: string; duration_s: number | null; output: string; error: string }[];
  output: string;
  error: string;
  usage: Record<string, unknown>;
  l1_summary: {
    verdict_hint: "PASS" | "REVISE" | "REJECT";
    fail_count: number;
    fails: { id: string; status: string; reason: string }[];
    signals: Record<string, unknown>;
    char_count: number;
  } | null;
  created_at: string;
  finished_at: string | null;
  duration_s: number | null;
}

export interface EvalsOverview {
  leaderboard: {
    main: Record<string, string>[];
    ablation: Record<string, string>[];
  };
  offline_summary: {
    unit_tests: number;
    audit_cases: number;
    numeric_fields: number;
    mock_rejected: number;
    pack_count: number;
    good_passed: number;
    good_total: number;
    bad_flagged: number;
    bad_total: number;
    protocol_sha256: string;
    commit: string;
    new_errors: string[];
  } | null;
  verification: Record<string, Record<string, {
    tp: number; tn: number; fp: number; fn: number;
    precision: number | null; recall: number | null; f1: number | null;
  }>> | null;
  audit_regression: {
    passed: number;
    total: number;
    cases: { id: string; split: string; expected: string; actual: string; passed: boolean }[];
  };
  forecast: {
    pilot_groups: Record<string, {
      n: number; forecast45: number; vr: number; total: number | null;
      hits: number; sign_errors: number; within_factor_two: number;
    }>;
    panel50: {
      decision: string;
      reasons: string[];
      groups: {
        split: string; firms: number; n: number;
        baseline_sae: number; candidate_sae: number;
        factor_two_rate: number; sign_error_rate: number;
        coverage: number; flip_n: number; flip_pred: number;
      }[];
    };
    multi: {
      decision: string;
      reasons: string[];
      groups: {
        split: string; firms: number; n: number;
        baseline_sae: number; candidate_sae: number;
        factor_two_rate: number; sign_error_rate: number;
        coverage: number; flip_n: number; flip_pred: number;
      }[];
    };
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) message = String(data.detail);
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  overview: () => request<OverviewData>("/api/overview"),
  refreshCatalog: () => request<OverviewData>("/api/catalog/refresh", { method: "POST" }),
  reports: (params: Record<string, string | number | boolean>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== "" && v !== undefined && v !== null) qs.set(k, String(v));
    }
    return request<ReportListResponse>(`/api/reports?${qs.toString()}`);
  },
  report: (path: string) => request<ReportDetailResponse>(`/api/report?path=${encodeURIComponent(path)}`),
  marketCap: (body: { price: number; shares: number; reported: number; currency: string }) =>
    request<any>("/api/tools/market-cap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  crossValidate: (body: { field: string; values: Record<string, number>; tolerance_pct: number }) =>
    request<any>("/api/tools/cross-validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  exactCalc: (expr: string) =>
    request<{ expr: string; exact: string; formatted: string }>("/api/tools/calc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expr }),
    }),
  terminalPresets: () => request<TerminalPresets>("/api/tools/terminal/presets"),
  terminalCalc: (body: { roic: number; g: number; r: number; company?: string; currency?: string; g_shift?: number }) =>
    request<TerminalCalcResponse>("/api/tools/terminal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  auditExtract: (path: string, ratio = 0.15, seed = 42) =>
    request<any>(`/api/tools/audit/extract?path=${encodeURIComponent(path)}&ratio=${ratio}&seed=${seed}`),
  auditExtractText: (body: { text: string; label?: string; ratio?: number; seed?: number }) =>
    request<any>("/api/tools/audit/extract-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  auditVerdict: (results: Record<string, unknown>[]) =>
    request<any>("/api/tools/audit/verdict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ results }),
    }),
  aiConfig: () => request<AIConfig>("/api/ai/config"),
  saveAIConfig: (body: {
    backend: string;
    base_url?: string;
    api_key?: string;
    clear_api_key?: boolean;
    model?: string;
    timeout?: number;
  }) =>
    request<AIConfig>("/api/ai/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  testAI: () =>
    request<{ ok: boolean; backend: string; model: string; duration_s: number; reply_preview: string }>("/api/ai/test", {
      method: "POST",
    }),
  skills: () => request<{ items: SkillSummary[] }>("/api/skills"),
  skillDetail: (id: string) => request<SkillDetail>(`/api/skills/${encodeURIComponent(id)}`),
  runSkill: (body: {
    skill_id: string;
    arguments: string;
    extra_context?: string;
    quote_market?: string;
    quote_code?: string;
  }) =>
    request<SkillRunRecord>("/api/skills/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  skillRuns: (limit = 30) => request<{ items: SkillRunSummary[] }>(`/api/skills/runs/list?limit=${limit}`),
  skillRun: (runId: string) => request<SkillRunRecord>(`/api/skills/runs/${encodeURIComponent(runId)}`),
  cancelSkillRun: (runId: string) =>
    request<SkillRunRecord>(`/api/skills/runs/${encodeURIComponent(runId)}/cancel`, { method: "POST" }),
  buffett: (params: Record<string, string | number>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== "" && v !== undefined) qs.set(k, String(v));
    }
    return request<any>(`/api/screens/buffett?${qs.toString()}`);
  },
  morningstar: (params: Record<string, string | number>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== "" && v !== undefined) qs.set(k, String(v));
    }
    return request<any>(`/api/screens/morningstar?${qs.toString()}`);
  },
  watchlist: () => request<{ watchlist: Record<string, string[]>; fundamentals: Record<string, any> }>("/api/markets/watchlist"),
  quoteAShare: (code: string) => request<any>(`/api/markets/quote/ashare/${encodeURIComponent(code)}`),
  quoteTWStock: (code: string) => request<any>(`/api/markets/quote/twstock/${encodeURIComponent(code)}`),
  evalsOverview: () => request<EvalsOverview>("/api/evals/overview"),
};
