import { ArrowDown, ArrowRight, CheckCircle2, Compass, Play, RotateCcw } from "lucide-react";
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
      "Shows all 5 institutional workflow pillars and live status of every active or pending swap.",
      "Click Learn More on any stage for detailed rules, actor boundaries, and safeguards.",
    ],
  },
  blotter: {
    title: "Position & Valuation Blotter",
    bullets: [
      "Displays live share quantities, reference prices, unrealized MTM, and Actual/360 accruals.",
      "Front Office books new tickets (New Trade), edits/cancels pending tickets (Action), or proposes unwinds.",
    ],
  },
  affirmation: {
    title: "Middle Office Affirmation Inbox",
    bullets: [
      "Counterparty Operations verifies economics, checks highlighted Company Default deviations, and escalates price breaks.",
      "Clicking Affirm locks a single shared contract and emits identical CFTC/EMIR reports.",
    ],
  },
  cashflows: {
    title: "Layer 1 • Trade-Level Cashflows",
    bullets: [
      "Administers upfront fees, ex-date dividends, stock splits, partial early closes, and quarterly resets per trade.",
      "Kept separate from Layer 2 Portfolio Margin so corporate action cash never triggers margin calls.",
    ],
  },
  margin: {
    title: "Layer 2 • Portfolio CSA Margin",
    bullets: [
      "Aggregates whole-book unrealized MTM vs. $0 Threshold, $250,000 MTA, and $10,000 rounding.",
      "Enforces Split Disputes, collateral haircuts, overnight interest, and Wrong-Way Risk blocks.",
    ],
  },
  settlement: {
    title: "Atomic PvP Settlement & Ledger",
    bullets: [
      "Requires Dual Authorization from both Apex and Meridian before cash or collateral moves.",
      "Quarterly Resets pair net payout with simultaneous Layer 2 Variation Margin release on the SHA-256 ledger.",
    ],
  },
  clock: {
    title: "Lifecycle Day Control",
    bullets: [
      "Adjust the valuation day freely from Day 0 to Day 365 using the slider or 1-click Milestone Cards.",
      "Updates daily financing accruals and scenario spot marks cleanly across all views.",
    ],
  },
  defaults: {
    title: "Company Defaults & Private Limits",
    bullets: [
      "Configure Legal defaults (85% dividend, Actual/360, disruption fallbacks) and private credit limits.",
      "Private credit caps used in Step 1 remain strictly hidden from the counterparty.",
    ],
  },
  ledger: {
    title: "Shared Immutable Contract Ledger",
    bullets: [
      "Inspect the cryptographic SHA-256 hash-chained log of every trade action visible to your desk.",
      "Export CSV audit trails and verify hash-chain integrity anytime.",
    ],
  },
};

type StageState = "DONE" | "CURRENT" | "UPCOMING";

interface CycleNode {
  label: string;
  sub: string;
  state: StageState;
}

interface NextStepPlan {
  stageTitle: string;
  actorBadge: string;
  steps: string[];
  primaryAction: { label: string; onClick: () => void } | null;
}

export function GuidedTourCard({
  state,
  activeTab,
  onNavigate,
  onSelectPersona,
  onRunNextStep,
  onReset,
  busy = false,
}: {
  state: AppStateSnapshot;
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onSelectPersona: (p: PersonaId) => void;
  onRunNextStep?: () => void;
  onReset?: () => void;
  busy?: boolean;
}) {
  const pageInfo = PAGE_TOUR_INFO[activeTab];
  const primary =
    state.trades.find((t) => t.id === "EQS-2026-NVDA-001") ?? state.trades[0] ?? null;

  const pendingCount = state.trades.filter(
    (t) =>
      t.status === "Pending Affirmation" ||
      t.status === "Pending Credit Approval" ||
      t.status === "Draft"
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
      label: "0. Platform Overview (Day 0)",
      sub: !hasAffirmed && state.simulationDay === 0 ? "Start Here on Admin • Ready at Day 0" : "Day 0 Overview Reviewed",
      state: !hasAffirmed && state.simulationDay === 0 && activeTab === "admin" ? "CURRENT" : "DONE",
    },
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
      state: resetSettled
        ? "DONE"
        : hasReset || (hasPartial && state.simulationDay >= 60)
        ? "CURRENT"
        : "UPCOMING",
    },
  ];

  // Clear, actionable step-by-step instructions tailored to the exact trade stage & current view
  let plan: NextStepPlan;
  const pendingStl = state.settlements.find((s) => s.status === "Pending Dual Auth");

  if (!primary) {
    plan = {
      stageTitle: "Step 1–2: Book Your First Trade",
      actorBadge: "Actor: Apex Front Office Trading",
      steps: [
        "Switch to Apex Trading in the top bar.",
        "Click New Trade on the Blotter to run Step 1 Private Credit & ISDA detection.",
        "Submit the Equity Swap ticket to route it to Meridian Middle Office.",
      ],
      primaryAction:
        state.persona.id !== "apex_fo"
          ? { label: "Switch to Apex Trading", onClick: () => onSelectPersona("apex_fo") }
          : activeTab !== "blotter"
          ? { label: "Open Blotter", onClick: () => onNavigate("blotter") }
          : null,
    };
  } else if (primary.status === "Pending Credit Approval") {
    const ownerMo: PersonaId = primary.initiatorEntity === "APEX" ? "apex_mo" : "meridian_mo";
    plan = {
      stageTitle: "Step 1: Internal Credit Review Hold",
      actorBadge: `Actor: ${primary.initiatorEntity} Credit Officer`,
      steps: [
        `Switch to ${primary.initiatorEntity === "APEX" ? "Apex" : "Meridian"} Middle Office.`,
        "Open Affirmation Inbox to inspect the private limit utilization.",
        "Approve or reject the credit limit override (hidden from counterparty).",
      ],
      primaryAction:
        state.persona.id !== ownerMo
          ? {
              label: `Switch to ${primary.initiatorEntity === "APEX" ? "Apex" : "Meridian"} MO`,
              onClick: () => onSelectPersona(ownerMo),
            }
          : activeTab !== "affirmation"
          ? { label: "Open Affirmation Inbox", onClick: () => onNavigate("affirmation") }
          : null,
    };
  } else if (primary.status === "Pending Affirmation" || pendingCount > 0) {
    plan = {
      stageTitle:
        state.persona.id === "admin"
          ? "Step 0 → Step 3: Start on Admin, Then Affirm (Day 0)"
          : "Step 3: Counterparty Affirmation (Day 0)",
      actorBadge: "Actor: Meridian Middle Office",
      steps:
        state.persona.id === "meridian_mo"
          ? [
              "Review 200,000 NVDA @ $125.00 terms & guided ISDA clauses in Affirmation Inbox.",
              "Verify there are zero unapproved Company Default deviations.",
              "Click Affirm Trade to activate the swap and emit CFTC/EMIR reports.",
            ]
          : state.persona.id === "admin"
          ? [
              "Explore the 5 architecture stages & live cycle diagram here on Admin (Day 0).",
              "Optional: Switch to Apex Trading to inspect Terms & ISDA or Action (Edit / Cancel).",
              "Switch to Meridian Middle Office and click Affirm Trade to activate the $25M NVDA swap.",
            ]
          : [
              "Optional: Inspect Terms & ISDA or use Action (Edit / Cancel) on the pending swap.",
              "Switch to Meridian Middle Office to affirm the counterparty ticket.",
              "Click Affirm Trade to lock the single shared contract at Day 0.",
            ],
      primaryAction:
        state.persona.id !== "meridian_mo"
          ? { label: "Switch to Meridian MO", onClick: () => onSelectPersona("meridian_mo") }
          : activeTab !== "affirmation"
          ? { label: "Open Affirmation Inbox", onClick: () => onNavigate("affirmation") }
          : null,
    };
  } else if (pendingStl) {
    const needApex = !pendingStl.approvedByApex;
    const targetPersona: PersonaId = needApex ? "apex_mo" : "meridian_mo";
    const targetLabel = needApex ? "Apex Middle Office" : "Meridian Middle Office";
    plan = {
      stageTitle: `Dual-Auth Settlement (${pendingStl.cashAmount >= 0 ? `$${pendingStl.cashAmount.toLocaleString()}` : "Pending"})`,
      actorBadge: `Waiting on: ${targetLabel}`,
      steps: [
        `Switch to ${targetLabel} (both sides must sign PvP instructions).`,
        "Open Net Settlement & Clearing.",
        `Click Authorize PvP on ${pendingStl.id} to finalize payment.`,
      ],
      primaryAction:
        state.persona.id !== targetPersona
          ? { label: `Switch to ${targetLabel}`, onClick: () => onSelectPersona(targetPersona) }
          : activeTab !== "settlement"
          ? { label: "Open Settlement Queue", onClick: () => onNavigate("settlement") }
          : null,
    };
  } else if (!hasVm && state.simulationDay < 12) {
    plan = {
      stageTitle: "Step 4–5: Portfolio IM Check & Day 12 VM Call",
      actorBadge: "Actor: Apex or Meridian Middle Office",
      steps: [
        "Open Lifecycle Day Control and set the clock to Day 12 (NVDA rises to $131.50).",
        "Switch to Apex Middle Office → Layer 2 • Portfolio Margin.",
        "Click Evaluate Daily CSA Margin Call (+$1.255M MTM -> $1,260,000 VM).",
      ],
      primaryAction:
        activeTab !== "clock"
          ? { label: "Open Lifecycle Day Control", onClick: () => onNavigate("clock") }
          : state.persona.id !== "apex_mo"
          ? { label: "Switch to Apex MO", onClick: () => onSelectPersona("apex_mo") }
          : null,
    };
  } else if (!hasVm) {
    plan = {
      stageTitle: "Step 5: Generate Day 12 Portfolio VM Call",
      actorBadge: "Actor: Apex Middle Office",
      steps: [
        "Switch to Apex Middle Office and open Layer 2 • Portfolio Margin.",
        "Click Evaluate Daily CSA Margin Call to trigger the $1,260,000 VM instruction.",
        "Dual-authorize settlement so cash margin posts into Meridian's CSA pool.",
      ],
      primaryAction:
        state.persona.id !== "apex_mo"
          ? { label: "Switch to Apex MO", onClick: () => onSelectPersona("apex_mo") }
          : activeTab !== "margin"
          ? { label: "Open Layer 2 Margin", onClick: () => onNavigate("margin") }
          : null,
    };
  } else if (!hasDiv) {
    plan = {
      stageTitle: "Step 6a: Record Day 30 Ex-Dividend (+$17,000)",
      actorBadge: "Actor: Meridian or Apex Middle Office",
      steps: [
        "Jump to Day 30 in Lifecycle Day Control (if not already at Day 30).",
        "Open Layer 1 • Trade Cashflows (Middle Office role).",
        "Click Record Dividend ($0.10/sh) to create +$17,000 per-trade cashflow, then settle.",
      ],
      primaryAction:
        state.simulationDay < 30 && activeTab !== "clock"
          ? { label: "Jump to Day 30 (Day Control)", onClick: () => onNavigate("clock") }
          : state.persona.role !== "MIDDLE_OFFICE"
          ? { label: "Switch to Meridian MO", onClick: () => onSelectPersona("meridian_mo") }
          : activeTab !== "cashflows"
          ? { label: "Open Layer 1 Cashflows", onClick: () => onNavigate("cashflows") }
          : null,
    };
  } else if (!hasSplit) {
    plan = {
      stageTitle: "Step 6b: Apply Day 45 2-for-1 Stock Split",
      actorBadge: "Actor: Middle Office (Layer 1)",
      steps: [
        "Jump to Day 45 in Lifecycle Day Control.",
        "Open Layer 1 • Trade Cashflows as Middle Office.",
        "Click Execute 2:1 Split → scales cleanly to 400,000 sh @ $62.50 ($0 cash).",
      ],
      primaryAction:
        state.simulationDay < 45 && activeTab !== "clock"
          ? { label: "Jump to Day 45 (Day Control)", onClick: () => onNavigate("clock") }
          : state.persona.role !== "MIDDLE_OFFICE"
          ? { label: "Switch to Apex MO", onClick: () => onSelectPersona("apex_mo") }
          : activeTab !== "cashflows"
          ? { label: "Open Layer 1 Cashflows", onClick: () => onNavigate("cashflows") }
          : null,
    };
  } else if (primary.status === "Partial Close Proposed") {
    plan = {
      stageTitle: "Step 7b: Approve Day 60 Partial Unwind",
      actorBadge: "Actor: Apex Middle Office",
      steps: [
        "Meridian Trading proposed exiting 100,000 shares @ $66.00 (+$350,000 gain).",
        "Switch to Apex Middle Office → Layer 1 • Trade Cashflows.",
        "Click Approve Partial Close, then dual-authorize the +$350,000 cash settlement.",
      ],
      primaryAction:
        state.persona.id !== "apex_mo"
          ? { label: "Switch to Apex MO", onClick: () => onSelectPersona("apex_mo") }
          : activeTab !== "cashflows"
          ? { label: "Open Layer 1 Cashflows", onClick: () => onNavigate("cashflows") }
          : null,
    };
  } else if (!hasPartial) {
    plan = {
      stageTitle: "Step 7a: Propose Day 60 Partial Early Close",
      actorBadge: "Actor: Meridian Front Office Trading",
      steps: [
        "Jump to Day 60 ($66.00 NVDA spot) via Lifecycle Day Control.",
        "Switch to Meridian Trading → Position Blotter.",
        "Click Propose Exit (100,000 sh @ $66.00) to lock in +$350,000 and shrink open size.",
      ],
      primaryAction:
        state.simulationDay < 60 && activeTab !== "clock"
          ? { label: "Jump to Day 60 (Day Control)", onClick: () => onNavigate("clock") }
          : state.persona.id !== "meridian_fo"
          ? { label: "Switch to Meridian Trading", onClick: () => onSelectPersona("meridian_fo") }
          : activeTab !== "blotter"
          ? { label: "Open Blotter", onClick: () => onNavigate("blotter") }
          : null,
    };
  } else if (!resetSettled) {
    plan = {
      stageTitle: "Step 8: Day 90 Reset & Simultaneous Margin Release",
      actorBadge: "Actor: Middle Office (Dual-Auth PvP)",
      steps: [
        "Move to Day 90 ($68.00 spot) via Lifecycle Day Control.",
        "In Layer 1 • Trade Cashflows (Apex MO), run Quarterly Reset @ $68.00 (+$1,343,489.58).",
        "Authorize Dual-Auth Settlement to pay reset AND release $1,260,000 VM simultaneously.",
      ],
      primaryAction:
        state.simulationDay < 90 && activeTab !== "clock"
          ? { label: "Jump to Day 90 (Day Control)", onClick: () => onNavigate("clock") }
          : state.persona.role !== "MIDDLE_OFFICE"
          ? { label: "Switch to Apex MO", onClick: () => onSelectPersona("apex_mo") }
          : activeTab !== "cashflows"
          ? { label: "Open Layer 1 Cashflows", onClick: () => onNavigate("cashflows") }
          : null,
    };
  } else {
    plan = {
      stageTitle: "Cycle Complete (Q1 Settled & Synced)",
      actorBadge: "All 8 Workflow Steps Verified DONE",
      steps: [
        "Q1 Reset (+$1,343,489.58) settled & $1,260,000 held VM released simultaneously ($0 residual VM).",
        "Inspect the 22+ SHA-256 hash-chained blocks & CFTC/EMIR UTI reports in Settlement & Clearing.",
        "Click Reset to Day 0 below whenever you want to replay from the start.",
      ],
      primaryAction:
        activeTab !== "settlement"
          ? { label: "Inspect Settlement & Ledger", onClick: () => onNavigate("settlement") }
          : null,
    };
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

      {/* Prominent Next Steps Box Right at the Top */}
      <div className="rounded-lg t-alert-amber border p-3 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider">
            What To Do Next
          </span>
        </div>
        <div className="text-xs font-extrabold leading-snug">{plan.stageTitle}</div>
        <div className="inline-block px-2 py-0.5 rounded t-surface border text-[10px] font-bold t-heading">
          {plan.actorBadge}
        </div>
        <ol className="space-y-1.5 text-[11px] leading-snug">
          {plan.steps.map((step, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <span className="w-4 h-4 rounded-full bg-[#16243E] text-white text-[9px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <div className="pt-1 space-y-1.5">
          {plan.primaryAction && (
            <button
              type="button"
              onClick={plan.primaryAction.onClick}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded t-btn-primary text-[11px] font-bold cursor-pointer"
            >
              <span>{plan.primaryAction.label}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="flex gap-1.5">
            {onRunNextStep && !resetSettled && (
              <button
                type="button"
                disabled={busy}
                onClick={onRunNextStep}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded border t-btn-secondary text-[10.5px] font-semibold disabled:opacity-40 cursor-pointer"
                title="Automatically execute the next full milestone step in the scenario"
              >
                <Play className="w-3 h-3" />
                Auto-Step
              </button>
            )}
            {onReset && (
              <button
                type="button"
                disabled={busy}
                onClick={onReset}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded border t-btn-secondary text-[10.5px] font-semibold disabled:opacity-40 cursor-pointer"
                title="Reset trade lifecycle back to Day 0"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Day 0
              </button>
            )}
          </div>
        </div>
      </div>

      {/* What This Page Does */}
      <div className="space-y-1.5 pt-1 border-t t-border">
        <div className="text-[10px] font-bold uppercase tracking-wider t-muted">
          This View &bull; {pageInfo.title}
        </div>
        <ul className="space-y-1 text-[11px] t-text leading-snug">
          {pageInfo.bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <span className="t-heading font-bold shrink-0">&bull;</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Live Trade Cycle Progress (Steps 0 - 8) */}
      <div className="pt-2 border-t t-border space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider t-muted">
            Full Trade Cycle (Steps 0 &ndash; 8)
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
    </aside>
  );
}
