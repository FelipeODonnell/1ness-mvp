import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileCheck2,
  GitCommitHorizontal,
  Layers,
  Scale,
  Settings,
  Shield,
  Table2,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { AppStateSnapshot, PersonaId, ProductType, ThemeId } from "../shared/types.ts";
import { api, clearStoredAccessCode, fmtUsd, getStoredAccessCode } from "./api.ts";
import { AccessGate } from "./components/AccessGate.tsx";
import { AdminOverviewView } from "./components/AdminOverviewView.tsx";
import { AffirmationInboxView } from "./components/AffirmationInboxView.tsx";
import { BlotterView } from "./components/BlotterView.tsx";
import { DefaultsAndLimitsView } from "./components/DefaultsAndLimitsView.tsx";
import { GuidedTourCard, type NavTab } from "./components/GuidedTourCard.tsx";
import { LifecycleClockView } from "./components/LifecycleClockView.tsx";
import { NewTradeModal } from "./components/NewTradeModal.tsx";
import { PendingTradeActionModal } from "./components/PendingTradeActionModal.tsx";
import { PortfolioMarginView } from "./components/PortfolioMarginView.tsx";
import { SettlementAndLedgerView } from "./components/SettlementAndLedgerView.tsx";
import { TopBar } from "./components/TopBar.tsx";
import { TradeAgreementModal } from "./components/TradeAgreementModal.tsx";
import { TradeCashflowView } from "./components/TradeCashflowView.tsx";

function readInitialQuery(): {
  persona: PersonaId;
  theme: ThemeId;
  tab?: NavTab;
  modalOpen: boolean;
  inspectTradeId: string | null;
  actionTradeId: string | null;
  learnStep: number | null;
  initialProduct?: ProductType;
} {
  const sp = new URLSearchParams(window.location.search);
  const qp = sp.get("persona") as PersonaId | null;
  const qt = sp.get("theme") as ThemeId | null;
  const qtab = sp.get("tab") as NavTab | null;
  const qm = sp.get("modal");
  const qins = sp.get("inspect");
  const qact = sp.get("actionTrade");
  const ql = sp.get("learn");
  const qprod = sp.get("product") as ProductType | null;
  const savedTheme = (localStorage.getItem("1ness_theme") as ThemeId | null) ?? "classic";
  return {
    persona: qp && ["apex_fo", "apex_mo", "meridian_fo", "meridian_mo", "admin"].includes(qp) ? qp : "apex_fo",
    theme: qt && ["classic", "terminal", "nordic"].includes(qt) ? qt : savedTheme,
    tab:
      qtab && ["admin", "blotter", "affirmation", "cashflows", "margin", "settlement", "clock", "defaults", "ledger"].includes(qtab)
        ? qtab
        : undefined,
    modalOpen: qm === "new-trade",
    inspectTradeId: qins || null,
    actionTradeId: qact || null,
    learnStep: ql && ["1", "2", "3", "4", "5"].includes(ql) ? Number(ql) : null,
    initialProduct:
      qprod && ["EQUITY_SWAP", "EQUITY_OPTION", "IRS", "SWAPTION"].includes(qprod)
        ? qprod
        : undefined,
  };
}

export default function App() {
  const init = readInitialQuery();
  const [persona, setPersona] = useState<PersonaId>(init.persona);
  const [theme, setTheme] = useState<ThemeId>(init.theme);
  const [state, setState] = useState<AppStateSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>(
    init.tab ??
      (init.persona === "admin"
        ? "admin"
        : init.persona.endsWith("_mo")
        ? "affirmation"
        : "blotter")
  );
  const [newTradeOpen, setNewTradeOpen] = useState(init.modalOpen);
  const [inspectTradeId, setInspectTradeId] = useState<string | null>(init.inspectTradeId);
  const [actionTradeId, setActionTradeId] = useState<string | null>(init.actionTradeId);
  const [authChecked, setAuthChecked] = useState(false);
  const [unlocked, setUnlocked] = useState<boolean>(() => Boolean(getStoredAccessCode()));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("1ness_theme", theme);
  }, [theme]);

  useEffect(() => {
    let cancelled = false;
    api.checkAccessStatus().then((ok) => {
      if (cancelled) return;
      if (!ok) {
        clearStoredAccessCode();
        setUnlocked(false);
      } else {
        setUnlocked(true);
      }
      setAuthChecked(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadState = useCallback(async (p: PersonaId) => {
    try {
      const snap = await api.getState(p);
      setState(snap);
    } catch (e: any) {
      if (e?.status === 401) {
        clearStoredAccessCode();
        setUnlocked(false);
        setState(null);
        return;
      }
      setNotice({ type: "err", text: e.message ?? "Failed to load platform state" });
    }
  }, []);

  useEffect(() => {
    if (unlocked) {
      loadState(persona);
    }
  }, [unlocked, persona, loadState]);

  const handleSelectPersona = (next: PersonaId) => {
    setPersona(next);
    if (next === "admin") {
      setActiveTab("admin");
      return;
    }
    const isMo = next.endsWith("_mo");
    if (isMo && (activeTab === "admin" || activeTab === "ledger")) {
      setActiveTab("affirmation");
    } else if (
      !isMo &&
      (activeTab === "admin" ||
        activeTab === "affirmation" ||
        activeTab === "margin" ||
        activeTab === "defaults" ||
        activeTab === "cashflows" ||
        activeTab === "settlement")
    ) {
      setActiveTab("blotter");
    }
  };

  const handleActionDone = async (msg: string) => {
    setNotice({ type: "ok", text: msg });
    await loadState(persona);
  };

  const handleError = (msg: string) => {
    setNotice({ type: "err", text: msg });
  };

  const handleWalkthrough = async () => {
    try {
      setBusy(true);
      const res = await api.walkthroughStep(persona);
      await loadState(persona);
      setNotice({ type: "ok", text: res.executedStep });
    } catch (e: any) {
      handleError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (mode: "nvda_fresh" | "full_portfolio") => {
    try {
      setBusy(true);
      const snap = await api.resetDemo(persona, mode);
      setState(snap);
      setNotice({
        type: "ok",
        text:
          mode === "full_portfolio"
            ? "Loaded Full 4-Product Institutional Portfolio at Day 12."
            : "Reset workspace to Day 0 NVDA Equity Swap (Pending Meridian Affirmation).",
      });
    } catch (e: any) {
      handleError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSetDay = async (day: number, syncMarketPrice = true) => {
    try {
      setBusy(true);
      await api.advanceClock(persona, day, syncMarketPrice);
      await loadState(persona);
      setNotice({
        type: "ok",
        text: `Lifecycle valuation clock set to Day ${day}${syncMarketPrice ? " (scenario market spot synced)" : ""}.`,
      });
    } catch (e: any) {
      handleError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center t-canvas t-text text-sm font-semibold">
        Checking Session...
      </div>
    );
  }

  if (!unlocked) {
    return (
      <AccessGate
        onUnlocked={() => {
          setUnlocked(true);
          loadState(persona);
        }}
      />
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center t-canvas t-text text-sm font-semibold">
        Loading 1ness Platform...
      </div>
    );
  }

  const isFo = state.persona.role === "FRONT_OFFICE";
  const isAdmin = state.persona.role === "ADMIN";
  const pendingAffirmCount = state.trades.filter((t) => t.status === "Pending Affirmation").length;
  const openEscCount = state.escalations.filter((e) => e.status === "Open").length;
  const pendingStlCount = state.settlements.filter((s) => s.status === "Pending Dual Auth").length;
  const openDisputeCount = state.disputes.filter((d) => d.status !== "Resolved").length;

  const navItems: Array<{ id: NavTab; label: string; icon: any; badge?: number }> = isAdmin
    ? [
        { id: "admin", label: "Admin Platform & Live Cycles", icon: Eye },
        { id: "blotter", label: "All Trades Blotter", icon: Table2, badge: openEscCount || undefined },
        { id: "affirmation", label: "Affirmation Inbox View", icon: FileCheck2, badge: pendingAffirmCount || undefined },
        { id: "cashflows", label: "Layer 1 • Trade Cashflows", icon: Layers },
        { id: "margin", label: "Layer 2 • Portfolio Margin", icon: Scale, badge: openDisputeCount || undefined },
        { id: "settlement", label: "Net Settlement & Ledger", icon: Zap, badge: pendingStlCount || undefined },
        { id: "clock", label: "Lifecycle Day Control", icon: CalendarClock },
        { id: "defaults", label: "Defaults & Private Limits", icon: Settings },
      ]
    : isFo
    ? [
        { id: "blotter", label: "Live Position & P&L Blotter", icon: Table2, badge: openEscCount || undefined },
        { id: "clock", label: "Lifecycle Day Control", icon: CalendarClock },
        { id: "ledger", label: "Shared Contract Ledger", icon: GitCommitHorizontal },
      ]
    : [
        { id: "affirmation", label: "Affirmation & Deviation Inbox", icon: FileCheck2, badge: pendingAffirmCount || undefined },
        { id: "cashflows", label: "Layer 1 • Trade Cashflows", icon: Layers },
        { id: "margin", label: "Layer 2 • Portfolio Margin", icon: Scale, badge: openDisputeCount || undefined },
        { id: "settlement", label: "Net Settlement & Clearing", icon: Zap, badge: pendingStlCount || undefined },
        { id: "clock", label: "Lifecycle Day Control", icon: CalendarClock },
        { id: "defaults", label: "Company Defaults & Limits", icon: Settings },
        { id: "blotter", label: "Position Blotter (Read-Only)", icon: Table2 },
      ];

  const inspectTrade = inspectTradeId
    ? state.trades.find((t) => t.id === inspectTradeId) ?? null
    : null;
  const actionTrade = actionTradeId
    ? state.trades.find((t) => t.id === actionTradeId) ?? null
    : null;

  const tourGuideNode = (
    <GuidedTourCard
      state={state}
      activeTab={activeTab}
      onNavigate={setActiveTab}
      onSelectPersona={handleSelectPersona}
    />
  );

  const mainContent = (
    <main className="min-w-0">
      {activeTab === "admin" && (
        <AdminOverviewView
          state={state}
          initialLearnStep={init.learnStep}
          onSelectPersona={handleSelectPersona}
          onOpenNewTrade={() => setNewTradeOpen(true)}
          onInspectTrade={(id) => setInspectTradeId(id)}
          onRunNextStep={handleWalkthrough}
          onReset={handleReset}
          onOpenClock={() => setActiveTab("clock")}
          busy={busy}
        />
      )}
      {activeTab === "blotter" && (
        <BlotterView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
          onOpenNewTrade={() => setNewTradeOpen(true)}
          onInspectTrade={(id) => setInspectTradeId(id)}
          onActionTrade={(id) => setActionTradeId(id)}
        />
      )}
      {activeTab === "affirmation" && (
        <AffirmationInboxView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
          onInspectTrade={(id) => setInspectTradeId(id)}
        />
      )}
      {activeTab === "cashflows" && (
        <TradeCashflowView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
          onOpenClock={() => setActiveTab("clock")}
          onInspectTrade={(id) => setInspectTradeId(id)}
        />
      )}
      {activeTab === "margin" && (
        <PortfolioMarginView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
          onOpenClock={() => setActiveTab("clock")}
        />
      )}
      {activeTab === "settlement" && (
        <SettlementAndLedgerView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
          onInspectTrade={(id) => setInspectTradeId(id)}
        />
      )}
      {activeTab === "clock" && (
        <LifecycleClockView
          state={state}
          busy={busy}
          onSetDay={handleSetDay}
          onRunNextStep={handleWalkthrough}
          onReset={handleReset}
        />
      )}
      {activeTab === "defaults" && (
        <DefaultsAndLimitsView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
        />
      )}
      {activeTab === "ledger" && (
        <SettlementAndLedgerView
          state={state}
          persona={persona}
          onActionDone={handleActionDone}
          onError={handleError}
          onInspectTrade={(id) => setInspectTradeId(id)}
          ledgerOnly
        />
      )}
    </main>
  );

  return (
    <div className="min-h-screen flex flex-col t-canvas">
      <TopBar
        persona={persona}
        theme={theme}
        onSelectPersona={handleSelectPersona}
        onSelectTheme={setTheme}
        onLock={() => {
          clearStoredAccessCode();
          setUnlocked(false);
          setState(null);
        }}
      />

      {/* Global Notification Banner */}
      {notice && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between max-w-[1460px] w-full mx-auto mt-3 rounded-md border ${
            notice.type === "ok" ? "t-alert-emerald" : "t-alert-rose"
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-bold underline ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* THEME UX 2: BLOOMBERG TERMINAL (Compact KPI Bar + Clean Numbered Function-Key Navigation) */}
      {theme === "terminal" && (
        <div className="flex-1 max-w-[1460px] w-full mx-auto px-4 py-3 space-y-3">
          <div className="t-surface border px-4 py-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
            <div>
              <span className="text-[10px] uppercase tracking-wider t-heading font-bold block">ACTIVE DESK</span>
              <span className="font-bold t-text">{state.persona.shortLabel.toUpperCase()} ({state.persona.role})</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider t-heading font-bold block">CONTRACTS</span>
              <span className="font-bold num t-text">{state.trades.length} VISIBLE / {state.trades.filter((t) => t.status === "Active").length} ACTIVE</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider t-heading font-bold block">PORTFOLIO MTM</span>
              <span className="font-bold num t-text">{fmtUsd(state.portfolioSummary.netPortfolioMtm, true)}</span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider t-heading font-bold block">HELD VM POOL</span>
              <span className="font-bold num t-positive">{fmtUsd(state.portfolioSummary.postedVmNetToMeridian)}</span>
            </div>
          </div>

          <div className="t-surface border p-1.5 flex flex-wrap gap-1">
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono font-bold transition cursor-pointer ${
                    active ? "t-btn-primary" : "t-text t-row-hover"
                  }`}
                >
                  <span className="opacity-70">{idx + 1}:</span>
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold t-alert-amber border">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid lg:grid-cols-[276px_1fr] gap-4 items-start">
            {tourGuideNode}
            {mainContent}
          </div>
        </div>
      )}

      {/* THEME UX 3: NORDIC PRIVATE BANK (Clean Contextual Pill Bar + Left Guided Tour Rail) */}
      {theme === "nordic" && (
        <div className="flex-1 max-w-[1440px] w-full mx-auto px-5 py-5 space-y-5">
          <div className="t-surface border shadow-xs px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest t-muted">Private Bank Desk</div>
              <div className="text-sm font-bold t-heading">
                {state.persona.entityName} &mdash; {state.persona.roleLabel}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
                      active ? "t-btn-primary border-transparent shadow-xs" : "t-btn-secondary"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold t-alert-amber border">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid lg:grid-cols-[276px_1fr] gap-5 items-start">
            {tourGuideNode}
            {mainContent}
          </div>
        </div>
      )}

      {/* THEME UX 1: INSTITUTIONAL CLASSIC (Active Workspace Role Box + Left Guided Tour Box Below) */}
      {theme === "classic" && (
        <div className="flex-1 max-w-[1460px] w-full mx-auto px-4 py-4 grid lg:grid-cols-[276px_1fr] gap-5 items-start">
          <div className="space-y-4">
            <aside className="t-surface border shadow-xs p-3 space-y-3">
              <div className="pb-2.5 border-b t-border">
                <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
                  Active Workspace Role
                </div>
                <div className="text-xs font-bold t-text mt-0.5">{state.persona.entityName}</div>
                <div className="text-[11px] t-muted">{state.persona.roleLabel}</div>
              </div>

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded text-xs font-semibold transition text-left cursor-pointer ${
                        active ? "t-btn-primary" : "t-text t-row-hover"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold t-alert-amber border">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="pt-2 border-t t-border text-[11px] t-muted space-y-1">
                <div className="flex items-center gap-1 font-semibold t-text">
                  <Shield className="w-3.5 h-3.5" /> Role &amp; Privacy Isolation
                </div>
                <p className="leading-snug">
                  {isAdmin
                    ? "Admin view shows full platform mechanics, live transaction stage diagrams across all trades, and side-by-side private limits."
                    : isFo
                    ? "Front Office sees credit readiness, defaults, live risk, and unwinds—isolated from cash settlement wires and margin pooling."
                    : "Middle Office controls affirmations, legal deviations, Layer 1 cashflows, Layer 2 CSA margin, and dual-auth settlement."}
                </p>
              </div>
            </aside>

            {tourGuideNode}
          </div>

          {mainContent}
        </div>
      )}

      {/* Dynamic Focused New Trade Modal */}
      <NewTradeModal
        open={newTradeOpen}
        onClose={() => setNewTradeOpen(false)}
        state={state}
        persona={persona}
        initialProduct={init.initialProduct}
        onActionDone={handleActionDone}
        onError={handleError}
        onSwitchPersona={handleSelectPersona}
      />

      {/* Full ISDA & Trade Term Sheet Agreement Pop-Up */}
      <TradeAgreementModal
        trade={inspectTrade}
        state={state}
        onClose={() => setInspectTradeId(null)}
      />

      {/* Front Office Pending Trade Action (Edit / Cancel) Pop-Up */}
      <PendingTradeActionModal
        trade={actionTrade}
        persona={persona}
        onClose={() => setActionTradeId(null)}
        onActionDone={handleActionDone}
        onError={handleError}
      />
    </div>
  );
}
