import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`}
    >
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string | number;
  sub?: string;
  tone?: "default" | "accent" | "warn" | "danger";
}) {
  const toneClass =
    tone === "accent"
      ? "text-[var(--accent)]"
      : tone === "warn"
      ? "text-[var(--warn)]"
      : tone === "danger"
      ? "text-[var(--danger)]"
      : "text-[var(--ink)]";
  return (
    <Card className="p-4 flex flex-col justify-between gap-1.5">
      <span className="text-[11px] font-medium tracking-wider uppercase text-[var(--ink-subtle)]">
        {label}
      </span>
      <span className={`text-2xl font-semibold tabular-nums tracking-tight ${toneClass}`}>
        {value}
      </span>
      {sub && <span className="text-xs text-[var(--ink-muted)] truncate">{sub}</span>}
    </Card>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "warn" | "danger";
}) {
  const cls =
    tone === "accent"
      ? "bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent)]/20"
      : tone === "warn"
      ? "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/25"
      : tone === "danger"
      ? "bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/25"
      : "bg-[var(--surface-muted)] text-[var(--ink-muted)] border-[var(--border)]";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap ${cls}`}>
      {children}
    </span>
  );
}

export function SectionTitle({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-serif-editorial text-xl font-bold tracking-tight text-[var(--ink)]">
          {title}
        </h2>
        {sub && <p className="text-sm text-[var(--ink-muted)] mt-0.5">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function LoadingState({ label = "加载中..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-16 text-sm text-[var(--ink-muted)]">
      <span className="inline-block w-2 h-2 rounded-full bg-[var(--accent)] mr-2.5 animate-pulse" />
      {label}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
      {message}
    </div>
  );
}
