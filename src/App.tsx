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
import type { AppStateSnapshot, ParticipantEntityId, PersonaId, ProductType } from "../shared/types.ts";
import { api, clearStoredAccessCode, getStoredAccessCode } from "./api.ts";
import { AccessGate } from "./components/AccessGate.tsx";
import { ActiveTradeSidebarCard } from "./components/ActiveTradeSidebarCard.tsx";
import { AdminOverviewView } from "./components/AdminOverviewView.tsx";
import { AffirmationInboxView } from "./components/AffirmationInboxView.tsx";
import { BlotterView } from "./components/BlotterView.tsx";
import { DefaultsAndLimitsView } from "./components/DefaultsAndLimitsView.tsx";
import { GuidedTourCard, type NavTab, type WorkflowFunctionId } from "./components/GuidedTourCard.tsx";
import { LifecycleClockView } from "./components/LifecycleClockView.tsx";
import { NewTradeModal } from "./components/NewTradeModal.tsx";
import { PendingTradeActionModal } from "./components/PendingTradeActionModal.tsx";
import { PortfolioMarginView } from "./components/PortfolioMarginView.tsx";
import { MinimalMiddleOfficePage, type MoSection } from "./components/product/MinimalMiddleOfficePage.tsx";
import { MinimalTradingPage } from "./components/product/MinimalTradingPage.tsx";
import { ProductLauncherPage } from "./components/product/ProductLauncherPage.tsx";
import { ProductShell, type ProductRoute } from "./components/product/ProductShell.tsx";
import { SettlementAndLedgerView } from "./components/SettlementAndLedgerView.tsx";
import { TopBar } from "./components/TopBar.tsx";
import { TradeAgreementModal } from "./components/TradeAgreementModal.tsx";
import { TradeCashflowView } from "./components/TradeCashflowView.tsx";
import { WelcomeGuideModal } from "./components/WelcomeGuideModal.tsx";

const WELCOME_SEEN_KEY = "1ness_welcome_seen";

function normalizeAppRoute(pathname: string): "/" | ProductRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/product") return "/product";
  if (clean === "/product/trading") return "/product/trading";
  if (clean === "/product/middle-office") return "/product/middle-office";
  return "/";
}

function readInitialQuery(): {
  persona: PersonaId;
  hasPersonaParam: boolean;
  tab?: NavTab;
  modalOpen: boolean;
  inspectTradeId: string | null;
  actionTradeId: string | null;
  learnStep: number | null;
  initialProduct?: ProductType;
  initialEntity?: ParticipantEntityId;
  moTab?: MoSection;
} {
  const sp = new URLSearchParams(window.location.search);
  const qp = sp.get("persona") as PersonaId | null;
  const qtab = sp.get("tab") as NavTab | null;
  const qm = sp.get("modal");
  const qins = sp.get("inspect");
  const qact = sp.get("actionTrade");
  const ql = sp.get("learn");
  const qprod = sp.get("product") as ProductType | null;
  const qent = sp.get("entity");
  const qmo = sp.get("moTab") as MoSection | null;
  const hasPersonaParam = Boolean(qp && ["apex_fo", "apex_mo", "meridian_fo", "meridian_mo", "admin"].includes(qp));
  return {
    persona: hasPersonaParam ? (qp as PersonaId) : "admin",
    hasPersonaParam,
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
    initialEntity:
      qent === "APEX" || qent === "MERIDIAN" ? (qent as ParticipantEntityId) : undefined,
    moTab:
      qmo && ["affirmations", "cashflows", "margin", "settlement", "limits"].includes(qmo)
        ? qmo
        : undefined,
  };
}

export default function App() {
  const init = readInitialQuery();
  const [routePath, setRoutePath] = useState<"/" | ProductRoute>(() =>
    normalizeAppRoute(window.location.pathname)
  );
  const [productEntity, setProductEntity] = useState<ParticipantEntityId>(() => {
    if (init.initialEntity) return init.initialEntity;
    return normalizeAppRoute(window.location.pathname) === "/product/middle-office"
      ? "MERIDIAN"
      : "APEX";
  });
  const [persona, setPersona] = useState<PersonaId>(() => {
    const initialPath = normalizeAppRoute(window.location.pathname);
    const initialEnt =
      init.initialEntity ?? (initialPath === "/product/middle-office" ? "MERIDIAN" : "APEX");
    if (initialPath === "/product/trading") return initialEnt === "APEX" ? "apex_fo" : "meridian_fo";
    if (initialPath === "/product/middle-office") return initialEnt === "APEX" ? "apex_mo" : "meridian_mo";
    return init.persona;
  });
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
  const [selectedActiveTradeId, setSelectedActiveTradeId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [unlocked, setUnlocked] = useState<boolean>(() => Boolean(getStoredAccessCode()));
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.checkAccessStatus().then((ok) => {
      if (cancelled) return;
      if (!ok) {
        clearStoredAccessCode();
        setUnlocked(false);
      } else {
        setUnlocked(true);
        if (
          normalizeAppRoute(window.location.pathname) === "/" &&
          !sessionStorage.getItem(WELCOME_SEEN_KEY)
        ) {
          setWelcomeOpen(true);
        }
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
    const onPopState = () => {
      const next = normalizeAppRoute(window.location.pathname);
      setRoutePath(next);
      if (next === "/product/trading") {
        setPersona(productEntity === "APEX" ? "apex_fo" : "meridian_fo");
      } else if (next === "/product/middle-office") {
        setPersona(productEntity === "APEX" ? "apex_mo" : "meridian_mo");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [productEntity]);

  const navigatePath = useCallback(
    (nextPath: "/" | ProductRoute, overrideEntity?: ParticipantEntityId) => {
      const targetEntity = overrideEntity ?? productEntity;
      if (overrideEntity) {
        setProductEntity(overrideEntity);
      }
      if (nextPath === "/product/trading") {
        setPersona(targetEntity === "APEX" ? "apex_fo" : "meridian_fo");
      } else if (nextPath === "/product/middle-office") {
        setPersona(targetEntity === "APEX" ? "apex_mo" : "meridian_mo");
      }
      if (window.location.pathname !== nextPath) {
        window.history.pushState({}, "", nextPath);
      }
      setRoutePath(nextPath);
      setNotice(null);
    },
    [productEntity]
  );

  const handleSelectProductEntity = (nextEnt: ParticipantEntityId) => {
    setProductEntity(nextEnt);
    if (routePath === "/product/trading") {
      setPersona(nextEnt === "APEX" ? "apex_fo" : "meridian_fo");
    } else if (routePath === "/product/middle-office") {
      setPersona(nextEnt === "APEX" ? "apex_mo" : "meridian_mo");
    }
  };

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
          const targetPersona =
            routePath === "/product/trading"
              ? productEntity === "APEX"
                ? "apex_fo"
                : "meridian_fo"
              : routePath === "/product/middle-office"
              ? productEntity === "APEX"
                ? "apex_mo"
                : "meridian_mo"
              : init.hasPersonaParam
              ? init.persona
              : "admin";
          const targetTab =
            init.tab ??
            (targetPersona === "admin"
              ? "admin"
              : targetPersona.endsWith("_mo")
              ? "affirmation"
              : "blotter");
          setPersona(targetPersona);
          setActiveTab(targetTab);
          setUnlocked(true);
          if (
            routePath === "/" &&
            !init.tab &&
            !init.modalOpen &&
            !init.inspectTradeId &&
            !init.actionTradeId
          ) {
            setWelcomeOpen(true);
          }
          loadState(targetPersona);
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

  const activeTrade =
    (selectedActiveTradeId
      ? state.trades.find((t) => t.id === selectedActiveTradeId)
      : undefined) ??
    state.trades.find((t) => t.id === "EQS-2026-NVDA-001") ??
    state.trades[0] ??
    null;

  const inspectTrade = inspectTradeId
    ? state.trades.find((t) => t.id === inspectTradeId) ?? null
    : null;
  const actionTrade = actionTradeId
    ? state.trades.find((t) => t.id === actionTradeId) ?? null
    : null;

  const handleLaunchFunction = (fnId: WorkflowFunctionId) => {
    if (fnId === "enter_trade") {
      setPersona("apex_fo");
      setActiveTab("blotter");
      setNewTradeOpen(true);
    } else if (fnId === "edit_cancel_pending") {
      setPersona("apex_fo");
      setActiveTab("blotter");
      const pending = state.trades.find(
        (t) =>
          t.initiatorEntity === "APEX" &&
          (t.status === "Pending Affirmation" ||
            t.status === "Pending Credit Approval" ||
            t.status === "Draft")
      );
      if (pending) {
        setActionTradeId(pending.id);
      } else {
        setNotice({
          type: "ok",
          text: "No pending Apex trade currently awaiting affirmation. Enter a New Trade or switch active trades on the Blotter.",
        });
      }
    } else if (fnId === "affirm_trade") {
      setPersona("meridian_mo");
      setActiveTab("affirmation");
    } else if (fnId === "portfolio_margin") {
      setPersona("apex_mo");
      setActiveTab("margin");
    } else if (fnId === "trade_cashflows") {
      setPersona("meridian_mo");
      setActiveTab("cashflows");
    } else if (fnId === "partial_unwind") {
      setPersona("meridian_fo");
      setActiveTab("blotter");
    } else if (fnId === "dual_auth_settlement") {
      setPersona("apex_mo");
      setActiveTab("settlement");
    } else if (fnId === "adjust_day") {
      setActiveTab("clock");
    } else if (fnId === "defaults_limits") {
      setPersona("apex_mo");
      setActiveTab("defaults");
    }
  };

  const tourGuideNode = (
    <GuidedTourCard
      state={state}
      activeTab={activeTab}
      onLaunchFunction={handleLaunchFunction}
      onSelectPersona={handleSelectPersona}
    />
  );

  const mainContent = (
    <main className="min-w-0">
      {activeTab === "admin" && (
        <AdminOverviewView
          initialLearnStep={init.learnStep}
          onSelectPersona={handleSelectPersona}
        />
      )}
      {activeTab === "blotter" && (
        <BlotterView
          state={state}
          persona={persona}
          activeTradeId={activeTrade?.id ?? null}
          onSelectActiveTrade={(id) => {
            setSelectedActiveTradeId(id);
            setNotice({ type: "ok", text: `Active Trade in sidebar switched to ${id}.` });
          }}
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

  if (routePath !== "/") {
    return (
      <>
        <ProductShell
          route={routePath}
          entity={productEntity}
          state={state}
          notice={notice}
          onDismissNotice={() => setNotice(null)}
          onNavigateProduct={(nextRoute) =>
            navigatePath(
              nextRoute,
              nextRoute === "/product/middle-office" && routePath === "/product"
                ? "MERIDIAN"
                : nextRoute === "/product/trading" && routePath === "/product"
                ? "APEX"
                : undefined
            )
          }
          onSelectEntity={handleSelectProductEntity}
          onSetDay={(day, sync) => handleSetDay(day, sync)}
          onResetDay0={() => handleReset("nvda_fresh")}
          onExitToDemo={() => navigatePath("/")}
        >
          {routePath === "/product" && (
            <ProductLauncherPage
              state={state}
              onLaunchDesk={(r, ent) => navigatePath(r, ent)}
            />
          )}
          {routePath === "/product/trading" && (
            <MinimalTradingPage
              state={state}
              entity={productEntity}
              initialModalOpen={init.modalOpen}
              onActionDone={handleActionDone}
              onError={handleError}
              onInspectTrade={(id) => setInspectTradeId(id)}
              onActionTrade={(id) => setActionTradeId(id)}
            />
          )}
          {routePath === "/product/middle-office" && (
            <MinimalMiddleOfficePage
              state={state}
              entity={productEntity}
              initialSection={init.moTab}
              onActionDone={handleActionDone}
              onError={handleError}
              onInspectTrade={(id) => setInspectTradeId(id)}
            />
          )}
        </ProductShell>

        <TradeAgreementModal
          trade={inspectTrade}
          state={state}
          onClose={() => setInspectTradeId(null)}
        />

        <PendingTradeActionModal
          trade={actionTrade}
          persona={persona}
          onClose={() => setActionTradeId(null)}
          onActionDone={handleActionDone}
          onError={handleError}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col t-canvas">
      <TopBar
        persona={persona}
        onSelectPersona={handleSelectPersona}
        onOpenProductView={() => navigatePath("/product")}
      />

      {/* Global Notification Banner */}
      {notice && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between max-w-[1620px] w-full mx-auto mt-3 rounded-md border ${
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

      {/* CLASSIC 3-COLUMN LAYOUT: Left Navigation + Active Trade | Main Workspace | Right Guided Tour */}
      <div className="flex-1 max-w-[1620px] w-full mx-auto px-4 py-4 grid xl:grid-cols-[260px_minmax(0,1fr)_316px] lg:grid-cols-[248px_minmax(0,1fr)] gap-5 items-start">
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
                  ? "Admin view shows the executive overview, all 7 post-trade steps, and how every user view connects."
                  : isFo
                  ? "Front Office sees credit readiness, defaults, live risk, and unwinds—isolated from cash settlement wires and margin pooling."
                  : "Middle Office controls affirmations, legal deviations, Layer 1 cashflows, Layer 2 CSA margin, and dual-auth settlement."}
              </p>
            </div>
          </aside>

          <ActiveTradeSidebarCard
            trade={activeTrade}
            allTradesCount={state.trades.length}
            state={state}
            onOpenClock={() => setActiveTab("clock")}
            onOpenBlotter={() => setActiveTab("blotter")}
            onInspectTrade={(id) => setInspectTradeId(id)}
          />
        </div>

        {mainContent}

        <div className="xl:sticky xl:top-4">{tourGuideNode}</div>
      </div>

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

      {/* Welcome Walkthrough Pop-Up Shown Immediately on Login */}
      <WelcomeGuideModal
        open={welcomeOpen}
        onClose={() => {
          sessionStorage.setItem(WELCOME_SEEN_KEY, "1");
          setWelcomeOpen(false);
        }}
        onSelectStart={(nextPersona, nextTab) => {
          sessionStorage.setItem(WELCOME_SEEN_KEY, "1");
          setWelcomeOpen(false);
          setPersona(nextPersona);
          setActiveTab(nextTab);
        }}
        onSelectProductRoute={(r) => {
          sessionStorage.setItem(WELCOME_SEEN_KEY, "1");
          setWelcomeOpen(false);
          navigatePath(r, r === "/product/middle-office" ? "MERIDIAN" : "APEX");
        }}
      />
    </div>
  );
}
