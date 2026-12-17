import { ArrowDown, ArrowRight, CheckCircle2, Compass } from "lucide-react";
import type { AppStateSnapshot, PersonaId } from "../../shared/types.ts";

export type NavTab =
  | "admin"
  | "blotter"
  | "affirmation"
  | "cashflows"
  | "margin"
  | "settlement"
  | "clock"
  | "defaults"
  | "ledger";

const PAGE_TOUR_INFO: Record<
  NavTab,
  {
    title: string;
    bullets: string[];
  }
> = {
  admin: {
    title: "Admin Platform & Live Cycles",
    bullets: [
      "Maps every stage from Step 1 Pre-Trade Credit & Legal Gate to cryptographic PvP finality.",
      "Live diagrams show the exact current stage of every active or pending contract in real time.",
      "Click Learn More on any architecture pillar for actor boundaries and controls.",
    ],
  },
  blotter: {
    title: "Position & Valuation Blotter",
    bullets: [
      "Live view of open shares, reference prices, unrealized MTM, and Actual/360 financing accruals.",
      "New Trade runs private Step 1 Credit Checks & ISDA auto-detection; Action edits or cancels pending tickets.",
      "Click Terms & ISDA on any row to inspect the complete Bilateral Confirmation & Legal Schedule.",
    ],
  },
  affirmation: {
    title: "Middle Office Affirmation Inbox",
    bullets: [
      "Counterparty Operations verifies economics and approves any highlighted Company Default deviations.",
      "Price breaks escalate directly back to Front Office without leaving the shared contract.",
      "Clicking Affirm locks one canonical on-chain record and mints identical CFTC/EMIR reports.",
    ],
  },
  cashflows: {
    title: "Layer 1 • Trade-Level Cashflows",
    bullets: [
      "Administers per-trade upfront fee gates, dividends, 2-for-1 stock splits, partial unwinds, and quarterly resets.",
      "Tracked strictly per trade so corporate action cash never triggers false margin calls.",
      "Same-day cashflows pool cleanly before moving to Dual-Authorization Settlement.",
    ],
  },
  margin: {
    title: "Layer 2 • Portfolio CSA Margin",
    bullets: [
      "Aggregates unrealized MTM across all open CSA contracts before applying the $0 threshold and $250,000 MTA.",
      "Handles Split Margin Disputes (Safe Floor vs. Disputed Variance), collateral haircuts, and Wrong-Way Risk blocks.",
      "Monitors portfolio Initial Margin against the $40M early warning and $50M regulatory cap.",
    ],
  },
  settlement: {
    title: "Atomic PvP Settlement & Ledger",
    bullets: [
      "Requires Dual Authorization from both Apex and Meridian before cash or collateral moves.",
      "Quarterly Resets pair net payout with simultaneous Layer 2 Variation Margin release.",
      "Every event appends to the tamper-evident SHA-256 hash-chained audit ledger.",
    ],
  },
  clock: {
    title: "Lifecycle Day & Time Control",
    bullets: [
      "Adjust the active valuation day anywhere between Day 0 and Day 365 with one click.",
      "Moving across days updates daily Actual/360 financing accruals and scenario spot marks automatically.",
      "Use 1-click Milestone Cards to test Day 12 VM, Day 30 Dividends, Day 45 Splits, Day 60 Close, and Day 90 Reset.",
    ],
  },
  defaults: {
    title: "Company Defaults & Private Limits",
    bullets: [
      "Configure Legal-approved standard defaults (85% dividend, Actual/360, disruption fallbacks) to prevent mis-booking.",
      "Adjust private counterparty, single-stock, and Initial Margin caps used in Step 1 Credit Checks.",
      "Private credit caps remain strictly isolated inside the owning institution.",
    ],
  },
  ledger: {
    title: "Shared Immutable Contract Ledger",
    bullets: [
      "Displays the cryptographic SHA-256 hash-chained log of every trade action visible to your desk.",
      "Export full timestamped CSV audit trails and verify hash-chain integrity at any time.",
    ],
  },
};

type StageState = "DONE" | "CURRENT" | "UPCOMING";

interface CycleNode {
  label: string;
  sub: string;
  state: StageState;
}

export function GuidedTourCard({
  state,
  activeTab,
  onNavigate,
  onSelectPersona,
}: {
  state: AppStateSnapshot;
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onSelectPersona: (p: PersonaId) => void;
}) {
  const pageInfo = PAGE_TOUR_INFO[activeTab];
  const primary =
    state.trades.find((t) => t.id === "EQS-2026-NVDA-001") ?? state.trades[0] ?? null;

  const pendingCount = state.trades.filter(
    (t) => t.status === "Pending Affirmation" || t.status === "Pending Credit Approval" || t.status === "Draft"
  ).length;
  const activeCount = state.trades.filter(
    (t) => t.status === "Active" || t.status === "Partial Close Proposed"
  ).length;
  const settledCount = state.trades.filter((t) => t.status === "Settled / Terminated").length;

  const hasAffirmed = primary ? primary.affirmedDay !== undefined : false;
  const hasImCheck =
    hasAffirmed &&
    (state.ledger.some((l) => l.action === "DAY1_PORTFOLIO_IM_CHECK") || state.simulationDay >= 1);
  const hasVm =
    state.portfolioSummary.postedVmNetToMeridian > 0 ||
    state.marginCalls.some((m) => primary && m.breakdown.some((b) => b.tradeId === primary.id));
  const hasDiv = primary
    ? state.cashflows.some((c) => c.tradeId === primary.id && c.eventType === "DIVIDEND")
    : false;
  const hasSplit = primary
    ? state.ledger.some((l) => l.tradeId === primary.id && l.action === "STOCK_SPLIT_APPLIED")
    : false;
  const hasPartial = primary
    ? state.cashflows.some((c) => c.tradeId === primary.id && c.eventType === "PARTIAL_CLOSE") ||
      primary.status === "Partial Close Proposed"
    : false;
  const hasReset = primary
    ? state.cashflows.some((c) => c.tradeId === primary.id && c.eventType === "QUARTERLY_RESET")
    : false;
  const resetSettled = state.settlements.some(
    (s) => s.layer === "SIMULTANEOUS_RESET_SYNC" && s.status === "Settled (Atomic PvP)"
  );

  const stageNodes: CycleNode[] = [
    {
      label: "1. Pre-Trade Credit & Legal",
      sub: !primary
        ? "Checks Private Caps & ISDA Standing"
        : primary.status === "Pending Credit Approval"
        ? "Review Required • Credit Officer Hold"
        : primary.initiatorEntity === state.persona.entity || state.persona.role === "ADMIN"
        ? `Credit: ${primary.creditStatus} (Private) • ${primary.legalMode}`
        : `Counterparty Ready • ${primary.legalMode} Linked`,
      state: !primary
        ? "CURRENT"
        : primary.status === "Draft"
        ? "UPCOMING"
        : primary.status === "Pending Credit Approval"
        ? "CURRENT"
        : "DONE",
    },
    {
      label: "2. Front Office Capture",
      sub: primary ? `${primary.id} • Day ${primary.createdDay}` : "Enter Terms & Guided Clauses",
      state: !primary || primary.status === "Draft" ? "CURRENT" : "DONE",
    },
    {
      label: "3. Middle Office Affirm & Report",
      sub: hasAffirmed ? `Affirmed Day ${primary?.affirmedDay} • CFTC/EMIR Sent` : "Pending Confirmation",
      state:
        !primary || primary.status === "Draft" || primary.status === "Pending Credit Approval"
          ? "UPCOMING"
          : !hasAffirmed
          ? "CURRENT"
          : "DONE",
    },
    {
      label: "4. Day 1 Portfolio IM Check",
      sub: hasImCheck ? "$6.25M Risk IM < $50M Cap • $0 Posted" : "Day 1 Whole-Book IM Check",
      state: !hasAffirmed ? "UPCOMING" : hasImCheck ? "DONE" : "CURRENT",
    },
    {
      label: "5. Day 12 Portfolio CSA Margin",
      sub: hasVm
        ? state.portfolioSummary.postedVmNetToMeridian > 0
          ? `$${(state.portfolioSummary.postedVmNetToMeridian / 1e6).toFixed(2)}M VM Held`
          : "VM Settled & Released"
        : "NVDA $131.50 -> $1.26M VM Call",
      state: !hasImCheck ? "UPCOMING" : hasVm ? "DONE" : !hasDiv && !hasReset ? "CURRENT" : "DONE",
    },
    {
      label: "6. Day 30 Div & Day 45 Split",
      sub:
        hasDiv && hasSplit
          ? "+$17k Div • 400k @ $62.50 (2:1)"
          : hasDiv
          ? "+$17k Div • Split Pending"
          : "Layer 1 Corp Actions",
      state: !hasAffirmed
        ? "UPCOMING"
        : hasDiv && hasSplit
        ? "DONE"
        : hasVm || state.simulationDay >= 30
        ? "CURRENT"
        : "UPCOMING",
    },
    {
      label: "7. Day 60 Partial Early Unwind",
      sub: hasPartial
        ? primary?.status === "Partial Close Proposed"
          ? "100k @ $66 Proposed (Meridian FO)"
          : "100k @ $66 Settled (+$350k)"
        : "Trading Unwind Proposal",
      state: !hasAffirmed
        ? "UPCOMING"
        : hasReset || (hasPartial && primary?.status === "Active")
        ? "DONE"
        : hasPartial || (hasSplit && state.simulationDay >= 45)
        ? "CURRENT"
        : "UPCOMING",
    },
    {
      label: "8. Day 90 Reset & Margin Sync",
      sub: resetSettled ? "+$1.34M PvP + $1.26M VM Released" : "Simultaneous Reset + VM Release",
      state: resetSettled ? "DONE" : hasReset || (hasPartial && state.simulationDay >= 60) ? "CURRENT" : "UPCOMING",
    },
  ];

  // Dynamic role-aware recommendation with quick jump
  let nextHint = "";
  let quickAction: { label: string; onClick: () => void } | null = null;

  if (!primary || pendingCount > 0) {
    if (state.persona.id === "apex_fo") {
      nextHint =
        "Review EQS-2026-NVDA-001 or click Action (Edit / Cancel), then switch to Meridian MO to Affirm.";
      quickAction = {
        label: "Switch to Meridian MO",
        onClick: () => onSelectPersona("meridian_mo"),
      };
    } else if (state.persona.id === "meridian_mo") {
      nextHint = "Open Affirmation Inbox and click Affirm Trade to lock the bilateral Day 0 swap.";
      if (activeTab !== "affirmation") {
        quickAction = { label: "Open Affirmation Inbox", onClick: () => onNavigate("affirmation") };
      }
    } else {
      nextHint = "EQS-2026-NVDA-001 is Pending Affirmation at Day 0. Switch to Meridian MO to affirm or Apex FO to edit.";
      quickAction = { label: "Switch to Meridian MO", onClick: () => onSelectPersona("meridian_mo") };
    }
  } else if (state.settlements.some((s) => s.status === "Pending Dual Auth")) {
    nextHint = "Pending Dual-Authorization PvP instruction ready on Settlement & Ledger.";
    if (activeTab !== "settlement") {
      quickAction = { label: "Go to Settlement", onClick: () => onNavigate("settlement") };
    }
  } else if (!hasVm && state.simulationDay < 12) {
    nextHint = "Trade is Active. Use Lifecycle Day Control to jump to Day 12 ($131.50) and run Portfolio CSA Margin.";
    if (activeTab !== "clock") {
      quickAction = { label: "Open Day Control", onClick: () => onNavigate("clock") };
    }
  } else if (!hasDiv) {
    nextHint = "Adjust to Day 30 and record the $0.10/sh Ex-Dividend in Layer 1 • Trade Cashflows.";
    if (activeTab !== "cashflows") {
      quickAction = { label: "Open Layer 1 Cashflows", onClick: () => onNavigate("cashflows") };
    }
  } else if (!resetSettled) {
    nextHint = "Step through Day 45 Split, Day 60 Partial Close, and Day 90 Reset + Simultaneous VM Release.";
    if (activeTab !== "clock") {
      quickAction = { label: "Open Day Control", onClick: () => onNavigate("clock") };
    }
  } else {
    nextHint =
      "Q1 Day 90 Reset & Simultaneous Margin Release settled ($0 residual VM). Inspect Settlement & Ledger or Reset Demo.";
    if (activeTab !== "settlement") {
      quickAction = { label: "Inspect Settlement Proof", onClick: () => onNavigate("settlement") };
    }
  }

  return (
    <aside className="t-surface border shadow-xs p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2 pb-2 border-b t-border">
        <div className="flex items-center gap-1.5 font-bold t-heading">
          <Compass className="w-4 h-4 shrink-0" />
          <span>Guided Tour</span>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold t-subtle border num">
          Day {state.simulationDay}
        </span>
      </div>

      {/* What This Page Does */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider t-muted">
          What This Page Does &bull; {pageInfo.title}
        </div>
        <ul className="space-y-1.5 text-[11px] t-text leading-snug">
          {pageInfo.bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <span className="t-heading font-bold shrink-0">&bull;</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Live Trade Cycle Stage Diagram */}
      <div className="pt-2 border-t t-border space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider t-muted">
            Current Trade Stage
          </span>
          <span className="text-[10px] font-semibold t-muted num">
            {pendingCount}P &bull; {activeCount}A &bull; {settledCount}S
          </span>
        </div>

        <div className="space-y-0.5">
          {stageNodes.map((node, idx) => (
            <div key={node.label}>
              <div
                className={`rounded border px-2 py-1 transition ${
                  node.state === "CURRENT"
                    ? "t-alert-amber font-semibold"
                    : node.state === "DONE"
                    ? "t-alert-emerald"
                    : "t-subtle opacity-80"
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold">
                  <span className="truncate flex items-center gap-1">
                    {node.state === "DONE" ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : node.state === "CURRENT" ? (
                      <ArrowRight className="w-3 h-3 shrink-0" />
                    ) : null}
                    <span className="truncate">{node.label}</span>
                  </span>
                  <span className="text-[9px] uppercase tracking-wider shrink-0">
                    {node.state === "DONE" ? "DONE" : node.state === "CURRENT" ? "NOW" : "NEXT"}
                  </span>
                </div>
                <div className="text-[9.5px] opacity-85 truncate pl-4">{node.sub}</div>
              </div>
              {idx < stageNodes.length - 1 && (
                <div className="flex justify-center py-0">
                  <ArrowDown className="w-2.5 h-2.5 t-muted opacity-70" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recommended Next Action */}
      <div className="pt-2 border-t t-border space-y-2">
        <div className="text-[10px] font-bold uppercase tracking-wider t-muted">
          Next Guided Action
        </div>
        <div className="flex items-start gap-1.5 text-[11px] t-text leading-snug">
          <ArrowRight className="w-3.5 h-3.5 t-heading shrink-0 mt-0.5" />
          <span>{nextHint}</span>
        </div>
        {quickAction && (
          <button
            type="button"
            onClick={quickAction.onClick}
            className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border t-btn-secondary text-[11px] font-bold cursor-pointer"
          >
            <span>{quickAction.label}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>
    </aside>
  );
}
