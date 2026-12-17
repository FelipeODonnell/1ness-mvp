import {
  Activity,
  ArrowDown,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import type {
  AppStateSnapshot,
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  SwaptionTerms,
  TradeRecord,
} from "../../shared/types.ts";
import { fmtUsd } from "../api.ts";
import { StatusBadge } from "./StatusBadge.tsx";

type StepStatus = "DONE" | "NOW" | "NEXT";

interface ExplicitWorkflowStep {
  num: number;
  title: string;
  detail: string;
  state: StepStatus;
}

function buildExplicitTradeSteps(trade: TradeRecord, state: AppStateSnapshot): ExplicitWorkflowStep[] {
  const tradeCfs = state.cashflows.filter((c) => c.tradeId === trade.id);
  const tradeLedger = state.ledger.filter((l) => l.tradeId === trade.id);
  const isDraft = trade.status === "Draft";
  const isCreditHold = trade.status === "Pending Credit Approval";
  const isCancelled =
    trade.status === "Settled / Terminated" && trade.affirmedDay === undefined;
  const hasAffirmed = trade.affirmedDay !== undefined;

  const step1State: StepStatus = isDraft
    ? "NEXT"
    : isCreditHold
    ? "NOW"
    : "DONE";
  const step1Detail = isCreditHold
    ? "Pending Credit Officer Approval"
    : trade.initiatorEntity === state.persona.entity || state.persona.role === "ADMIN"
    ? `${trade.creditStatus} (Private) • ${trade.legalMode}`
    : `Counterparty Ready • ${trade.legalMode}`;

  const step2State: StepStatus = isDraft ? "NOW" : "DONE";
  const step2Detail = isDraft
    ? "Draft Saved (Not Yet Submitted)"
    : isCancelled
    ? "Cancelled Prior to Affirmation"
    : `Submitted Day ${trade.createdDay}`;

  const step3State: StepStatus =
    isDraft || isCreditHold || isCancelled
      ? "NEXT"
      : !hasAffirmed
      ? "NOW"
      : "DONE";
  const regCount = state.regulatoryReports.filter((r) => r.tradeId === trade.id).length;
  const step3Detail = hasAffirmed
    ? `Affirmed Day ${trade.affirmedDay}${regCount > 0 ? ` • ${regCount} Reg Report(s)` : ""}`
    : "Awaiting Middle Office Affirmation";

  if (trade.productType === "EQUITY_SWAP") {
    const hasImCheck =
      hasAffirmed &&
      (state.ledger.some((l) => l.action === "DAY1_PORTFOLIO_IM_CHECK") || state.simulationDay >= 1);
    const hasVm =
      state.portfolioSummary.postedVmNetToMeridian > 0 ||
      state.marginCalls.some((m) => m.breakdown.some((b) => b.tradeId === trade.id));
    const divCf = tradeCfs.find((c) => c.eventType === "DIVIDEND");
    const splitLog = tradeLedger.find((l) => l.action === "STOCK_SPLIT_APPLIED");
    const pcCf = tradeCfs.find((c) => c.eventType === "PARTIAL_CLOSE");
    const isPartialProp = trade.status === "Partial Close Proposed";
    const resetCf = tradeCfs.find((c) => c.eventType === "QUARTERLY_RESET");
    const resetSyncStl = state.settlements.find((s) => s.layer === "SIMULTANEOUS_RESET_SYNC");
    const resetSettled = resetSyncStl?.status === "Settled (Atomic PvP)";

    const actionEvents: string[] = [];
    if (divCf) actionEvents.push(`Div ${fmtUsd(divCf.grossAmount)}`);
    if (splitLog) actionEvents.push("2:1 Split");
    if (pcCf) actionEvents.push(`Unwind ${fmtUsd(pcCf.grossAmount)}`);
    else if (isPartialProp) actionEvents.push("Unwind Proposed");

    const step4State: StepStatus = !hasAffirmed ? "NEXT" : hasImCheck ? "DONE" : "NOW";
    const step5State: StepStatus = !hasImCheck
      ? "NEXT"
      : hasVm
      ? "DONE"
      : !divCf && !resetCf
      ? "NOW"
      : "DONE";
    const step6State: StepStatus = !hasAffirmed
      ? "NEXT"
      : resetCf || (pcCf && !isPartialProp)
      ? "DONE"
      : isPartialProp || splitLog || divCf || hasVm
      ? "NOW"
      : "NEXT";
    const step7State: StepStatus = resetSettled
      ? "DONE"
      : resetCf || (pcCf && state.simulationDay >= 60)
      ? "NOW"
      : "NEXT";

    return [
      { num: 1, title: "Pre-Trade Credit & Legal", detail: step1Detail, state: step1State },
      { num: 2, title: "Front Office Capture", detail: step2Detail, state: step2State },
      { num: 3, title: "Middle Office Affirmation", detail: step3Detail, state: step3State },
      {
        num: 4,
        title: "Portfolio IM Check",
        detail: hasImCheck ? "$6.25M Risk IM < $50M Cap ($0 IM)" : "Day 1 Whole-Book IM Check",
        state: step4State,
      },
      {
        num: 5,
        title: "Portfolio CSA Margin",
        detail: hasVm
          ? state.portfolioSummary.postedVmNetToMeridian > 0
            ? `${fmtUsd(state.portfolioSummary.postedVmNetToMeridian)} VM Held`
            : "VM Settled & Released"
          : "Pending Day 12 Valuation",
        state: step5State,
      },
      {
        num: 6,
        title: "Trade Cashflows & Actions",
        detail: actionEvents.length > 0 ? actionEvents.join(" • ") : "Dividends / Split / Unwind",
        state: step6State,
      },
      {
        num: 7,
        title: "Reset & Atomic Settlement",
        detail: resetSettled
          ? `+${fmtUsd(resetSyncStl!.cashAmount)} Paid + VM Released`
          : resetCf
          ? "Pending Dual-Auth PvP Signature"
          : "Day 90 Reset + VM Release",
        state: step7State,
      },
    ];
  }

  if (trade.productType === "IRS") {
    const ir = trade.terms as IrsTerms;
    const novated = ir.clearedStatus === "Cleared (Atomic Novation)" || ir.clearedStatus === "Compressed / Torn Up";
    return [
      { num: 1, title: "Pre-Trade Credit & Legal", detail: step1Detail, state: step1State },
      { num: 2, title: "Front Office Capture", detail: step2Detail, state: step2State },
      { num: 3, title: "Middle Office Affirmation", detail: step3Detail, state: step3State },
      {
        num: 4,
        title: "Portfolio IM Check",
        detail: hasAffirmed ? "Included in Whole-Book IM Cap" : "Awaiting Affirmation",
        state: hasAffirmed ? "DONE" : "NEXT",
      },
      {
        num: 5,
        title: "Portfolio CSA Margin",
        detail: hasAffirmed ? "2-Way Portfolio Netting Active" : "Awaiting Affirmation",
        state: hasAffirmed ? "DONE" : "NEXT",
      },
      {
        num: 6,
        title: "CCP Clearing Novation",
        detail: novated ? ir.clearedStatus : "Bilateral (Ready for LCH/CME)",
        state: !hasAffirmed ? "NEXT" : novated ? "DONE" : "NOW",
      },
      {
        num: 7,
        title: "Coupons & Compression",
        detail: ir.clearedStatus === "Compressed / Torn Up" ? "Compressed Within $1k" : "Semi-Annual SOFR Coupons",
        state: ir.clearedStatus === "Compressed / Torn Up" ? "DONE" : "NEXT",
      },
    ];
  }

  // Option or Swaption
  const feePaid = trade.upfrontFeePaidDay !== undefined;
  const settled = trade.status === "Settled / Terminated" && hasAffirmed;
  return [
    { num: 1, title: "Pre-Trade Credit & Legal", detail: step1Detail, state: step1State },
    { num: 2, title: "Front Office Capture", detail: step2Detail, state: step2State },
    { num: 3, title: "Middle Office Affirmation", detail: step3Detail, state: step3State },
    {
      num: 4,
      title: "Day-2 Upfront Fee Gate",
      detail: feePaid ? `Fee Settled Day ${trade.upfrontFeePaidDay}` : "Pending Mandatory Fee Receipt",
      state: !hasAffirmed ? "NEXT" : feePaid ? "DONE" : "NOW",
    },
    {
      num: 5,
      title: "One-Way Portfolio Margin",
      detail: feePaid ? "Seller Margin Only ($0 Buyer)" : "Activates After Fee Receipt",
      state: !feePaid ? "NEXT" : "DONE",
    },
    {
      num: 6,
      title: "Lifecycle & Valuation",
      detail: trade.status === "Active" ? "Live Until Expiration Clock" : trade.status,
      state: !feePaid ? "NEXT" : settled ? "DONE" : "NOW",
    },
    {
      num: 7,
      title: "Expiry Exercise & Settlement",
      detail: settled ? "Exercised / Settled on Ledger" : "Pending Maturity Decision",
      state: settled ? "DONE" : "NEXT",
    },
  ];
}

function summarizeTradeNotional(trade: TradeRecord): string {
  if (trade.productType === "EQUITY_SWAP") {
    const s = trade.terms as EquitySwapTerms;
    return `${s.openShares.toLocaleString()} ${s.ticker} • ${fmtUsd(s.openNotional)}`;
  }
  if (trade.productType === "EQUITY_OPTION") {
    const o = trade.terms as EquityOptionTerms;
    return `${o.shares.toLocaleString()} ${o.ticker} $${o.strikePrice} ${o.optionType}`;
  }
  if (trade.productType === "IRS") {
    const ir = trade.terms as IrsTerms;
    return `${fmtUsd(ir.notional)} ${ir.maturityYears}Y IRS`;
  }
  const sw = trade.terms as SwaptionTerms;
  return `${fmtUsd(sw.notional)} ${sw.optionTenor}x${sw.swapTenor}`;
}

export function ActiveTradeSidebarCard({
  trade,
  allTradesCount,
  state,
  onOpenClock,
  onOpenBlotter,
  onInspectTrade,
}: {
  trade: TradeRecord | null;
  allTradesCount: number;
  state: AppStateSnapshot;
  onOpenClock: () => void;
  onOpenBlotter: () => void;
  onInspectTrade: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  if (!trade) {
    return (
      <div className="t-surface border shadow-xs p-3 text-xs space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider t-muted">
            Active Trade
          </span>
          <span className="px-2 py-0.5 rounded t-subtle border text-[10px] font-bold num">
            Day {state.simulationDay}
          </span>
        </div>
        <p className="text-[11px] t-muted">
          No trade currently selected or booked. Open the Blotter to enter a new trade.
        </p>
        <button
          type="button"
          onClick={onOpenBlotter}
          className="w-full px-2.5 py-1.5 rounded t-btn-primary text-[11px] font-bold cursor-pointer"
        >
          Open Blotter
        </button>
      </div>
    );
  }

  const steps = buildExplicitTradeSteps(trade, state);
  const currentStep =
    steps.find((s) => s.state === "NOW") ??
    steps[steps.length - 1];

  return (
    <div className="t-surface border shadow-xs p-3 space-y-2.5 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-1 pb-2 border-b t-border">
        <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] t-heading">
          <Activity className="w-3.5 h-3.5 shrink-0" />
          <span>Active Trade</span>
        </div>
        {allTradesCount > 1 && (
          <button
            type="button"
            onClick={onOpenBlotter}
            className="inline-flex items-center gap-1 text-[10px] font-bold t-info-text hover:underline cursor-pointer"
            title="Switch active trade from Live Position Blotter"
          >
            <RefreshCw className="w-2.5 h-2.5" />
            Switch ({allTradesCount})
          </button>
        )}
      </div>

      {/* Trade Identity & Economics */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="font-extrabold t-text truncate">{trade.id}</span>
          <span className="px-1.5 py-0.5 rounded t-subtle border text-[10px] font-semibold shrink-0">
            {trade.productType.replace("_", " ")}
          </span>
        </div>
        <div className="text-[11px] t-muted">
          {trade.partyA} &harr; {trade.partyB} &bull;{" "}
          <span className="font-semibold t-text num">{summarizeTradeNotional(trade)}</span>
        </div>
        <StatusBadge status={trade.status} />
      </div>

      {/* Trade Day + Terms Quick Controls */}
      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={onOpenClock}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded border t-btn-secondary text-[11px] font-bold cursor-pointer"
          title="Adjust Trade Lifecycle Day"
        >
          <CalendarClock className="w-3 h-3 t-heading" />
          <span className="num">Day {state.simulationDay}</span>
        </button>
        <button
          type="button"
          onClick={() => onInspectTrade(trade.id)}
          className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded border t-btn-secondary text-[11px] font-bold cursor-pointer"
        >
          <FileText className="w-3 h-3" />
          <span>Terms &amp; ISDA</span>
        </button>
      </div>

      {/* Collapsible Explicit 7-Step Workflow Tracker */}
      <div className="pt-2 border-t t-border space-y-1.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center justify-between text-left cursor-pointer group"
        >
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider t-muted">
              Workflow Stage
            </div>
            <div className="text-[11px] font-bold t-heading">
              Step {currentStep.num} of 7: {currentStep.title}
            </div>
          </div>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 t-muted shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 t-muted shrink-0" />
          )}
        </button>

        {expanded && (
          <div className="space-y-0.5 pt-1">
            {steps.map((s, idx) => (
              <div key={s.num}>
                <div
                  className={`rounded border px-2 py-1 transition ${
                    s.state === "NOW"
                      ? "t-alert-amber font-semibold"
                      : s.state === "DONE"
                      ? "t-alert-emerald"
                      : "t-subtle opacity-80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-bold">
                    <span className="truncate flex items-center gap-1">
                      {s.state === "DONE" ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : s.state === "NOW" ? (
                        <ArrowRight className="w-3 h-3 shrink-0" />
                      ) : null}
                      <span className="truncate">
                        {s.num}. {s.title}
                      </span>
                    </span>
                    <span className="text-[9px] uppercase tracking-wider shrink-0">
                      {s.state}
                    </span>
                  </div>
                  <div className="text-[9.5px] opacity-85 truncate pl-4">{s.detail}</div>
                </div>
                {idx < steps.length - 1 && (
                  <div className="flex justify-center py-0">
                    <ArrowDown className="w-2.5 h-2.5 t-muted opacity-70" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
