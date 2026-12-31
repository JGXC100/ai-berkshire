import { useCallback, useEffect, useState } from "react";
import { api, type EvalsOverview, type OverviewData } from "./lib/api";
import { Layout, type TabId } from "./components/Layout";
import { ErrorBanner, LoadingState } from "./components/ui";
import { OverviewPage } from "./pages/OverviewPage";
import { LibraryPage } from "./pages/LibraryPage";
import { ToolsPage } from "./pages/ToolsPage";
import { MarketsPage } from "./pages/MarketsPage";
import { EvalsPage } from "./pages/EvalsPage";
import { SkillsPage } from "./pages/SkillsPage";

export default function App() {
  const [tab, setTab] = useState<TabId>("overview");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("ab-theme");
    return saved === "dark" ? "dark" : "light";
  });
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [evals, setEvals] = useState<EvalsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");

  const [libPath, setLibPath] = useState<string | null>(null);
  const [libGroup, setLibGroup] = useState("");
  const [auditPath, setAuditPath] = useState<string | null>(null);
  const [auditText, setAuditText] = useState<{ label: string; text: string } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ab-theme", theme);
  }, [theme]);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setErr("");
    Promise.all([api.overview(), api.evalsOverview()])
      .then(([ov, ev]) => {
        setOverview(ov);
        setEvals(ev);
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const refreshCatalog = () => {
    setRefreshing(true);
    api
      .refreshCatalog()
      .then((ov) => {
        setOverview(ov);
        return api.evalsOverview();
      })
      .then(setEvals)
      .catch((e) => setErr(e.message))
      .finally(() => setRefreshing(false));
  };

  const openReport = (path: string) => {
    setLibPath(path);
    setTab("library");
  };

  const filterCompany = (company: string) => {
    setLibGroup(company);
    setTab("library");
  };

  const sendToAudit = (path: string) => {
    setAuditText(null);
    setAuditPath(path);
    setTab("tools");
  };

  const sendOutputToAudit = (label: string, text: string) => {
    setAuditPath(null);
    setAuditText({ label, text });
    setTab("tools");
  };

  return (
    <Layout
      active={tab}
      onSelect={(next) => {
        if (next !== "tools") {
          setAuditPath(null);
          setAuditText(null);
        }
        setTab(next);
      }}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
      onRefresh={refreshCatalog}
      refreshing={refreshing}
    >
      {err && <div className="mb-4"><ErrorBanner message={err} /></div>}
      {tab === "overview" && (loading || !overview ? (
        <LoadingState label="正在加载投研目录与指标..." />
      ) : (
        <OverviewPage
          data={overview}
          onOpenReport={openReport}
          onFilterCompany={filterCompany}
          onNavigate={setTab}
        />
      ))}
      {tab === "library" && (
        <LibraryPage
          initialPath={libPath}
          initialGroup={libGroup}
          onClearInitial={() => {
            setLibPath(null);
            setLibGroup("");
          }}
          onSendToAudit={sendToAudit}
        />
      )}
      {tab === "skills" && (
        <SkillsPage onSendOutputToAudit={sendOutputToAudit} />
      )}
      {tab === "tools" && (
        <ToolsPage
          auditInitialPath={auditPath}
          auditInitialText={auditText}
        />
      )}
      {tab === "markets" && <MarketsPage />}
      {tab === "evals" && (loading || !evals ? (
        <LoadingState label="正在加载评测与预测回放..." />
      ) : (
        <EvalsPage data={evals} />
      ))}
    </Layout>
  );
}
