import type { ReactNode } from "react";
import {
  BookOpen,
  Calculator,
  FlaskConical,
  LayoutDashboard,
  LineChart,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";

export type TabId = "overview" | "library" | "skills" | "tools" | "markets" | "evals";

const NAV_ITEMS: { id: TabId; label: string; desc: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "概览", desc: "研报与系统全景", icon: LayoutDashboard },
  { id: "library", label: "研报库", desc: "检索与全文阅读", icon: BookOpen },
  { id: "skills", label: "AI 技能台", desc: "点选 Skill 分析", icon: Sparkles },
  { id: "tools", label: "估值与审计", desc: "计算与数据抽检", icon: Calculator },
  { id: "markets", label: "筛股与行情", desc: "筛选池与实时价", icon: LineChart },
  { id: "evals", label: "评测控制台", desc: "榜单与十年回放", icon: FlaskConical },
];

export function Layout({
  active,
  onSelect,
  theme,
  onToggleTheme,
  onRefresh,
  refreshing,
  children,
}: {
  active: TabId;
  onSelect: (id: TabId) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-full flex bg-[var(--bg)] text-[var(--ink)]">
      {/* Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-white flex items-center justify-center font-serif-editorial font-bold text-sm">
              AB
            </div>
            <div>
              <div className="font-serif-editorial font-bold text-[15px] leading-tight">
                AI Berkshire
              </div>
              <div className="text-[11px] text-[var(--ink-subtle)] tracking-wide">
                价值投研工作台
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ id, label, desc, icon: Icon }) => {
            const on = active === id;
            return (
              <button
                key={id}
                onClick={() => onSelect(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                  on
                    ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium leading-tight">{label}</div>
                  <div className="text-[11px] opacity-75 truncate mt-0.5">{desc}</div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border)] space-y-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface-muted)] text-[11px] text-[var(--ink-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>本地只读 · 127.0.0.1</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={onRefresh}
              disabled={refreshing}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              刷新索引
            </button>
            <button
              onClick={onToggleTheme}
              title={theme === "light" ? "切换深色模式" : "切换浅色模式"}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] cursor-pointer"
            >
              {theme === "light" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header className="md:hidden sticky top-0 z-20 flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur">
          <div className="font-serif-editorial font-bold text-sm">AI Berkshire</div>
          <div className="flex items-center gap-1 overflow-x-auto">
            {NAV_ITEMS.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => onSelect(id)}
                className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap ${
                  active === id
                    ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] font-medium"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                {label}
              </button>
            ))}
            <button
              onClick={onToggleTheme}
              className="p-1.5 rounded-md text-[var(--ink-muted)]"
            >
              {theme === "light" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 md:px-8 py-6 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
