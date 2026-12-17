import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  CircleDot,
  Eye,
  FileText,
  GitCommitHorizontal,
  Layers,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type {
  AppStateSnapshot,
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  PersonaId,
  SwaptionTerms,
  TradeRecord,
} from "../../shared/types.ts";
import { fmtUsd } from "../api.ts";
import { StatusBadge } from "./StatusBadge.tsx";

interface ArchStepDetail {
  num: number;
  title: string;
  sub: string;
  desc: string;
  whoDoesIt: string;
  howItWorksBullets: string[];
  controlsBullets: string[];
  workedExample: string;
}

const ARCH_STEPS: ArchStepDetail[] = [
  {
    num: 1,
    title: "Pre-Trade Credit & Legal Gate",
    sub: "Strict Private Check",
    desc: "Checks firm-private counterparty & single-stock caps (Pass / Review / Blocked) and auto-detects ISDA Short-Form vs Long-Form.",
    whoDoesIt: "Initiating Institution's Private Credit Engine & Automated Legal Standing Check (Invisible to Counterparty); Internal Credit Officer reviews any 'Review Required' hold.",
    howItWorksBullets: [
      "Verifies whether an active ISDA 2002 Master Agreement and VM CSA exist between both legal entities on the ledger.",
      "If active, displays 'ISDA 2002 + CSA LIVE' and prepares a streamlined Short-Form Confirmation containing only transaction economics.",
      "If no master agreement is recorded (e.g., Vanguard Institutional), switches automatically to a standardized Long-Form Confirmation embedding full ISDA legal and collateral clauses.",
      "Evaluates internal counterparty notional caps, single-stock concentration limits (e.g., NVDA $40M limit), clearing broker intraday headroom, and aggregate Initial Margin vs. $40M alert / $50M cap.",
      "Outputs strict objective status: Pass (auto-proceeds), Review Required (paused in 'Pending Credit Approval' for internal Credit Officer override), or Blocked.",
    ],
    controlsBullets: [
      "Privacy Isolation: Internal credit limits, 80% warning utilization ratios, and Credit Officer rejection notes never leave the owning institution's environment.",
      "For Interest Rate Swaps & Swaptions, simultaneously checks bilateral limits AND pre-verifies clearing broker headroom for LCH SwapClear / CME Clearing.",
    ],
    workedExample: "Apex Bank books 200,000 NVDA @ $125 ($25M): sits cleanly inside $75M Meridian limit, $40M NVDA stock cap, and $50M IM cap -> Status: Pass + ISDA 2002 Short-Form Linked.",
  },
  {
    num: 2,
    title: "Role-Split Capture & Affirmation",
    sub: "FO Trading <-> MO Ops",
    desc: "Front Office books with pre-filled Company Defaults; Middle Office checks highlighted deviations, escalates price breaks, and affirms one record.",
    whoDoesIt: "Front Office Trading Desk (captures & edits economics); Legal / Compliance (locks Company Defaults); Counterparty Middle Office Operations (reviews deviations & clicks Affirm).",
    howItWorksBullets: [
      "Front Office opens the focused New Trade Term Sheet where Company Defaults auto-populate governing law, 2002 Equity / 2021 IR Definitions, Calculation Agent, dividend pass-through (85%), day-count (Actual/360), and disruption fallbacks.",
      "Any manual edit away from Legal-approved Company Defaults is visibly flagged as a Policy Deviation requiring explicit Legal / Middle Office sign-off before affirmation is unlocked.",
      "Inline Guided Legal Clauses display standard market wording and reference examples beside Calculation Agent, Merger Event, Tender/Delisting, and Disruption rules to prevent mis-booking.",
      "Middle Office reviews the read-only mirror ticket and fund/sub-account sleeve allocation (100%). If a price break appears, 1-click 'Escalate Price to Trader' routes back to Front Office without leaving the contract.",
      "Clicking Affirm locks a single shared private on-chain contract record (replacing two error-prone off-chain internal trade books) and sets Options/Swaptions into 'Pending Upfront Fee' until Day-2 cash settles.",
    ],
    controlsBullets: [
      "Strict Maker-Checker Role Boundary: Front Office cannot affirm their own ticket; Middle Office cannot originate new trading positions.",
      "Deviation Guard: Hard-blocks Affirmation on HTTP 400 whenever any policy deviation remains unsigned by Legal/Middle Office.",
    ],
    workedExample: "Apex Trading submits 200k NVDA @ $125.00; Meridian Middle Office verifies 5.35% Actual/360 financing & 85% dividends, clicks Affirm on Day 0 -> contract enters Active state ($0 cash).",
  },
  {
    num: 3,
    title: "Layer 1 • Trade Cashflows",
    sub: "Per-Contract Admin",
    desc: "Administers upfront fee gates, cash dividends, stock splits, partial early unwinds, quarterly resets, expiries, and same-day netting.",
    whoDoesIt: "Middle Office & Treasury (executes corporate actions, Day-2 upfront fee gates, resets, and same-day netting); Front Office Trading (proposes Partial Early Unwind quantities & prices).",
    howItWorksBullets: [
      "Enforces Day-2 Upfront Fee Activation Gate: Vanilla Options ($1,140,000) and Swaptions ($1,680,000) remain non-exercisable in 'Pending Upfront Fee' until fee cash settles on T+2.",
      "Calculates contractual dividend obligations cleanly per trade on ex-dividend date (e.g., 200,000 shares x $0.10 x 85% = +$17,000.00).",
      "Automatically scales open share quantity and reference price proportionally on Stock Splits ($0 cash realized), keeping notional unchanged across both Layer 1 and Layer 2.",
      "Supports Partial Early Unwinds proposed by Trading and approved bilaterally: immediately realizes exited cash gain and splits accrued financing piecewise across pre-close and post-close notionals.",
      "Executes Quarterly Resets (total equity return minus piecewise accrued financing), Option Auto-Exercise (> $0.01 ITM), Swaption 3-Way Expiry (Physical 5Y Swap Spawn, Cash Payout, or OTM Expiry), and Same-Day Cashflow Netting.",
    ],
    controlsBullets: [
      "Complete Isolation from Portfolio Margin: Trade-level cashflows never trigger duplicate CSA margin wires or mix with portfolio collateral haircuts.",
      "Piecewise Accrual Integrity: Prevents financing miscalculations whenever notional changes mid-quarter due to partial unwinds.",
    ],
    workedExample: "Day 30 Div: +$17,000 | Day 45 2:1 Split: 400k @ $62.50 | Day 60 Close 100k @ $66: +$350,000 (300k / $18.75M open) | Day 90 Reset @ $68: +$1,650,000 - $306,510.42 = +$1,343,489.58.",
  },
  {
    num: 4,
    title: "Layer 2 • Portfolio CSA Margin",
    sub: "Whole-Book Netting Pool",
    desc: "Rolls all open trades into one bilateral CSA VM call ($0 / $250k MTA / $10k rounding), Split Disputes, $40M/$50M IM cap, Haircuts & WWR checks.",
    whoDoesIt: "Middle Office / Margin Ops & Treasury (evaluates daily CSA mark-to-market, pledges collateral, collects overnight interest, resolves Morning Disputes); Front Office Trading confirms contested prices.",
    howItWorksBullets: [
      "Aggregates unrealized MTM across ALL open bilateral CSA contracts (Equity Swaps, One-Way Option/Swaption seller liabilities, and Two-Way IRS) so offsetting exposures net before requesting cash.",
      "Applies Credit Support Annex parameters once at portfolio level: $0 Threshold, $250,000 Minimum Transfer Amount (MTA), and $10,000 rounding.",
      "Implements Split Dispute Resolution: if counterparty marks diverge by more than $50,000 tolerance, the undisputed Safe Floor transfers immediately on schedule while only the contested variance enters the Morning Dispute Queue.",
      "Respects Strict One-Way Margin Asymmetry for fully paid Options & Swaptions (paid-in-full Buyer ALWAYS contributes $0 posting obligation).",
      "Monitors Whole-Book Initial Margin vs. $40M early warning alert and $50M regulatory cap, applies standardized asset haircuts (USD Cash 0%, Foreign Cash 8%, UST 1%–4%), accrues daily overnight cash interest (SOFR 4.70%), and blocks Wrong-Way Risk pledges.",
    ],
    controlsBullets: [
      "Hard Wrong-Way Risk (WWR) Guard: Automatically rejects pledging underlying referenced stocks (NVDA, AAPL) or either counterparty's own equity (APEX, MERIDIAN).",
      "Zero Over-Collateralization: Buyer premium payers on Options & Swaptions are structurally immune to false variation margin calls.",
    ],
    workedExample: "Day 12 NVDA @ $131.50: +$1,300,000 equity gain minus -$44,583.33 12d financing = +$1,255,416.67 unrealized CSA exposure -> exceeds $250k MTA -> $1,260,000.00 VM call paid Apex -> Meridian.",
  },
  {
    num: 5,
    title: "Atomic PvP & Hash Ledger",
    sub: "Finality + Single Report",
    desc: "Dual-auth settlement pairs reset payouts with simultaneous Layer 2 margin releases, atomic CCP novation, and single-source CFTC/EMIR reporting.",
    whoDoesIt: "Counterparty Middle Office & Treasury (Dual Authorization signatories from both Apex and Meridian); Automated Clearing Router & Regulatory Reporting Engine.",
    howItWorksBullets: [
      "Requires Dual Authorization from both institutions before executing final movement on 24/7 Tokenized Cash (PvP) or Fedwire settlement instructions.",
      "Executes Simultaneous Reset Settlement & Margin Release: on Quarterly Reset Day 90, paying $1,343,489.58 net reset cash simultaneously releases the $1,260,000.00 held Variation Margin back to Apex as unrealized swap value resets to $0.00.",
      "Executes Zero-Gap Atomic Clearing Novation on Interest Rate Swaps: extinguishes the direct bilateral contract and creates the two cleared LCH SwapClear / CME / Eurex contracts in a single atomic transaction.",
      "Supports Multilateral IRS Portfolio Compression within $1,000 residual risk tolerance and mints identical single-source CFTC Part 45 & EMIR Refit UTI reports.",
      "Appends every action to a SHA-256 hash-chained immutable ledger with CSV audit export and live chain verification.",
    ],
    controlsBullets: [
      "Zero Daylight Herstatt Risk: Reset payout and excess collateral release move together atomically so collateral is never held twice or trapped overnight.",
      "Cryptographic Tamper Evidence: Each block links `prevHash + canonicalJson` via SHA-256 for continuous audit verification.",
    ],
    workedExample: "Day 90 Settlement executes Dual-Auth PvP transferring +$1,343,489.58 (Apex -> Meridian) AND releasing $1,260,000.00 held VM collateral back to Apex in one verified ledger block.",
  },
];

interface CycleStep {
  num: number;
  title: string;
  actor: string;
  detail: string;
  liveMetric?: string;
  status: "DONE" | "CURRENT" | "UPCOMING";
}

function buildLiveCycleSteps(trade: TradeRecord, state: AppStateSnapshot): CycleStep[] {
  const tradeCfs = state.cashflows.filter((c) => c.tradeId === trade.id);
  const tradeLedger = state.ledger.filter((l) => l.tradeId === trade.id);
  const tradeRegs = state.regulatoryReports.filter((r) => r.tradeId === trade.id);

  const isDraft = trade.status === "Draft";
  const isCreditHold = trade.status === "Pending Credit Approval";
  const isPendingAffirm = trade.status === "Pending Affirmation";
  const isPendingFee = trade.status === "Pending Upfront Fee";
  const isSettled = trade.status === "Settled / Terminated";
  const isPartialProp = trade.status === "Partial Close Proposed";

  const step1Status: CycleStep["status"] = isDraft ? "UPCOMING" : isCreditHold ? "CURRENT" : "DONE";
  const step2Status: CycleStep["status"] = isDraft ? "CURRENT" : "DONE";
  const step3Status: CycleStep["status"] = isDraft || isCreditHold ? "UPCOMING" : isPendingAffirm ? "CURRENT" : "DONE";

  if (trade.productType === "EQUITY_SWAP") {
    const s = trade.terms as EquitySwapTerms;
    const divCf = tradeCfs.find((c) => c.eventType === "DIVIDEND");
    const splitLog = tradeLedger.find((l) => l.action === "STOCK_SPLIT_APPLIED");
    const pcCf = tradeCfs.find((c) => c.eventType === "PARTIAL_CLOSE");
    const resetCf = tradeCfs.find((c) => c.eventType === "QUARTERLY_RESET");
    const resetSyncStl = state.settlements.find((st) => st.layer === "SIMULTANEOUS_RESET_SYNC");
    const hasVm =
      state.marginCalls.some((m) => m.breakdown.some((b) => b.tradeId === trade.id)) ||
      state.portfolioSummary.postedVmNetToMeridian > 0;

    let step4Status: CycleStep["status"] = "UPCOMING";
    let step5Status: CycleStep["status"] = "UPCOMING";
    let step6Status: CycleStep["status"] = "UPCOMING";
    let step7Status: CycleStep["status"] = "UPCOMING";

    if (trade.affirmedDay !== undefined) {
      if (resetSyncStl?.status === "Settled (Atomic PvP)") {
        step4Status = "DONE";
        step5Status = "DONE";
        step6Status = "DONE";
        step7Status = "DONE";
      } else if (resetCf || isSettled) {
        step4Status = "DONE";
        step5Status = "DONE";
        step6Status = "DONE";
        step7Status = "CURRENT";
      } else if (isPartialProp || pcCf || splitLog || divCf) {
        step4Status = "DONE";
        step5Status = pcCf ? "DONE" : "CURRENT";
        step6Status = pcCf ? "CURRENT" : "UPCOMING";
      } else if (hasVm || state.simulationDay >= 1) {
        step4Status = hasVm ? "DONE" : "CURRENT";
        step5Status = hasVm ? "CURRENT" : "UPCOMING";
      } else {
        step4Status = "CURRENT";
      }
    }

    return [
      {
        num: 1,
        title: "Pre-Trade Credit & Legal Gate",
        actor: `${trade.initiatorEntity} Internal Check`,
        detail: `Credit: ${trade.creditStatus} • Legal: ${trade.legalMode} (${trade.legalReference})`,
        liveMetric: isCreditHold ? "Awaiting Credit Officer Override" : `Checked Day ${trade.createdDay}`,
        status: step1Status,
      },
      {
        num: 2,
        title: "Front Office Capture",
        actor: `${trade.initiatorEntity} Trading Desk`,
        detail: `${s.initialShares.toLocaleString()} ${s.ticker} @ $${s.initialPrice.toFixed(2)} (${fmtUsd(s.initialNotional)}), ${s.allInFinancingRatePct}% financing, ${s.netDividendPct}% div`,
        liveMetric: `${trade.deviations.length} deviation(s)`,
        status: step2Status,
      },
      {
        num: 3,
        title: "Middle Office Affirmation",
        actor: `${trade.partyB} Middle Office`,
        detail: `Verifies economics, Company Defaults & legal clauses -> locks shared record + ${tradeRegs.length} CFTC/EMIR report(s)`,
        liveMetric: trade.affirmedDay !== undefined ? `Affirmed Day ${trade.affirmedDay}` : "Action Due: Click Affirm",
        status: step3Status,
      },
      {
        num: 4,
        title: "Layer 2: Portfolio CSA Margin & IM",
        actor: "Portfolio Margin Engine",
        detail: "Aggregates whole-book MTM vs $250k MTA & $10k rounding; monitors $40M/$50M IM cap & WWR",
        liveMetric: `Book VM Held: ${fmtUsd(state.portfolioSummary.postedVmNetToMeridian)}`,
        status: step4Status,
      },
      {
        num: 5,
        title: "Layer 1: Dividends & Stock Split",
        actor: "Trade Cashflow Engine",
        detail: "Applies per-trade dividend payouts and proportional share/price split adjustments ($0 cash on splits)",
        liveMetric: divCf
          ? `Div Settled: ${fmtUsd(divCf.grossAmount)}${splitLog ? " + Split Done" : ""}`
          : "Pending Corp Action Events",
        status: step5Status,
      },
      {
        num: 6,
        title: "Partial Early Unwind & Piecewise Basis",
        actor: "Trading Proposes -> Ops Approves",
        detail: "Realizes exited shares gain in Layer 1 and splits accrued financing period piecewise on remaining notional",
        liveMetric: pcCf
          ? `Closed Gain: ${fmtUsd(pcCf.grossAmount)} (${s.openShares.toLocaleString()} sh left)`
          : `${s.openShares.toLocaleString()} shares currently open`,
        status: step6Status,
      },
      {
        num: 7,
        title: "Quarterly Reset + Simultaneous VM Sync",
        actor: "Dual-Auth Atomic Settlement",
        detail: "Settles equity return minus piecewise financing in Layer 1 AND releases excess Layer 2 VM in one atomic step",
        liveMetric: resetCf
          ? `Reset Net: ${fmtUsd(resetCf.grossAmount)} • ${resetSyncStl?.status ?? "Staged"}`
          : "Next Reset Target: Day 90",
        status: step7Status,
      },
    ];
  }

  if (trade.productType === "EQUITY_OPTION") {
    const o = trade.terms as EquityOptionTerms;
    const feeCf = tradeCfs.find((c) => c.eventType === "UPFRONT_FEE");
    const expCf = tradeCfs.find((c) => c.eventType === "OPTION_EXPIRY");
    const activeAfterFee = trade.status === "Active" || isSettled;
    return [
      { num: 1, title: "Pre-Trade Seller Credit & Legal", actor: `${o.sellerEntity} Credit Check`, detail: `${trade.legalMode} • Option writer line checked privately`, liveMetric: trade.creditStatus, status: step1Status },
      { num: 2, title: "Option Capture", actor: `${trade.initiatorEntity} Trading Desk`, detail: `${o.shares.toLocaleString()} ${o.ticker} $${o.strikePrice} ${o.optionType} (${fmtUsd(o.strikeNotional)}), Fee $${o.feePerShare}/sh`, liveMetric: `Fee: ${fmtUsd(o.totalUpfrontFee)}`, status: step2Status },
      { num: 3, title: "Middle Office Affirmation", actor: `${o.buyerEntity} Middle Office`, detail: "Locks terms into Pending Upfront Fee state until Day-2 fee settles", liveMetric: trade.affirmedDay !== undefined ? `Affirmed Day ${trade.affirmedDay}` : "Pending Affirm", status: step3Status },
      { num: 4, title: "Day-2 Upfront Fee Gate", actor: `${o.buyerEntity} -> ${o.sellerEntity}`, detail: "Option rights activate ONLY upon receipt of full upfront cash premium", liveMetric: activeAfterFee ? `Fee Settled (${fmtUsd(feeCf?.grossAmount ?? o.totalUpfrontFee)})` : "Pending Day-2 Cash", status: isPendingFee ? "CURRENT" : activeAfterFee ? "DONE" : "UPCOMING" },
      { num: 5, title: "One-Way Portfolio Margin (Seller Only)", actor: "Layer 2 CSA Engine", detail: "Strict asymmetry: Seller liability enters CSA pool; paid-in-full Buyer posts $0", liveMetric: "Buyer Requirement: $0.00", status: isSettled ? "DONE" : activeAfterFee ? "CURRENT" : "UPCOMING" },
      { num: 6, title: "16:00 ET Expiry & Auto-Exercise", actor: "Market Close Feed", detail: `Auto-exercises when spot exceeds strike + $${o.autoExerciseThreshold.toFixed(2)}`, liveMetric: o.realizedExpiryClose ? `Closed @ $${o.realizedExpiryClose.toFixed(2)}` : `Day ${o.maturityDays}`, status: isSettled ? "DONE" : "UPCOMING" },
      { num: 7, title: "Terminal Cash Payout", actor: "Dual-Auth Settlement", detail: "Settles max(Close - Strike, 0) x Shares in Layer 1 and frees seller margin", liveMetric: expCf ? `Payout: ${fmtUsd(expCf.grossAmount)}` : "At Expiry + T+2", status: expCf ? "DONE" : "UPCOMING" },
    ];
  }

  if (trade.productType === "IRS") {
    const ir = trade.terms as IrsTerms;
    const isCleared = ir.clearedStatus === "Cleared (Atomic Novation)" || ir.clearedStatus === "Compressed / Torn Up";
    const cpnCf = tradeCfs.find((c) => c.eventType === "IRS_COUPON");
    return [
      { num: 1, title: "Credit & Clearing Broker Limit", actor: `${trade.initiatorEntity} Check`, detail: "Checks both private bilateral line & CCP intraday clearing limit", liveMetric: trade.creditStatus, status: step1Status },
      { num: 2, title: "Par Swap Capture ($0 Day 0)", actor: "Trading Desk", detail: `${fmtUsd(ir.notional)} ${ir.maturityYears}Y • ${ir.fixedRatePct}% Fixed vs ${ir.floatingBenchmark}`, liveMetric: "No Principal Exchange", status: step2Status },
      { num: 3, title: "Middle Office Affirmation", actor: "Middle Office", detail: "Confirms fixed/floating conventions & mints CFTC/EMIR UTI report", liveMetric: trade.affirmedDay !== undefined ? `Affirmed Day ${trade.affirmedDay}` : "Pending Affirm", status: step3Status },
      { num: 4, title: "Direct CSA OR Atomic CCP Novation", actor: "Clearing Router", detail: `Status: ${ir.clearedStatus} (${ir.clearingDestination})`, liveMetric: isCleared ? `Novated (${trade.clearedAt ?? ir.clearingDestination})` : "Bilateral CSA Active", status: isCleared ? "DONE" : trade.status === "Active" ? "CURRENT" : "UPCOMING" },
      { num: 5, title: "Two-Way Portfolio VM & Overnight Interest", actor: "Layer 2 CSA Engine", detail: "Rates curve shifts update portfolio VM daily; cash collateral accrues 4.70% overnight interest", liveMetric: `Shift: +${ir.currentRateShiftBps} bps`, status: isSettled ? "DONE" : trade.status === "Active" ? "CURRENT" : "UPCOMING" },
      { num: 6, title: "Multilateral Compression Eligibility", actor: "Optimisation Engine", detail: "Offsetting IRS pairs tear up cleanly within $1,000 residual DV01 tolerance", liveMetric: ir.clearedStatus === "Compressed / Torn Up" ? "Compressed" : ir.compressionEligible ? "Eligible" : "Excluded", status: ir.clearedStatus === "Compressed / Torn Up" ? "DONE" : "UPCOMING" },
      { num: 7, title: "Annual Net Coupon Settlement", actor: "Layer 1 Settlement", detail: "Nets fixed vs daily compounded SOFR into one single annual wire", liveMetric: cpnCf ? `Net Settled: ${fmtUsd(cpnCf.grossAmount)}` : "Annual Schedule", status: cpnCf ? "DONE" : "UPCOMING" },
    ];
  }

  const sw = trade.terms as SwaptionTerms;
  const activePreExpiry = trade.status === "Active";
  return [
    { num: 1, title: "Credit & Future 5Y Clearing Check", actor: `${sw.sellerEntity} Credit Gate`, detail: "Checks writer risk AND pre-verifies clearing eligibility for future 5Y swap", liveMetric: trade.creditStatus, status: step1Status },
    { num: 2, title: "Swaption Capture (Pre-Locked 5Y Swap)", actor: "Trading Desk", detail: `${fmtUsd(sw.notional)} ${sw.optionTenor}x${sw.swapTenor} ${sw.swaptionType} @ ${sw.strikeRatePct}%`, liveMetric: `Fee ${sw.feeBps} bps (${fmtUsd(sw.totalUpfrontFee)})`, status: step2Status },
    { num: 3, title: "Middle Office Affirmation", actor: "Middle Office", detail: "Locks swaption + pre-agreed 5-Year underlying swap conventions", liveMetric: trade.affirmedDay !== undefined ? `Affirmed Day ${trade.affirmedDay}` : "Pending Affirm", status: step3Status },
    { num: 4, title: "Day-2 Upfront Fee Activation Gate", actor: `${sw.buyerEntity} -> ${sw.sellerEntity}`, detail: "Holds in Pending Upfront Fee until T+2 fee cash confirms", liveMetric: activePreExpiry || isSettled ? "Fee Settled" : "Awaiting Fee", status: isPendingFee ? "CURRENT" : activePreExpiry || isSettled ? "DONE" : "UPCOMING" },
    { num: 5, title: "Pre-Expiry One-Way Seller Margin", actor: "Layer 2 CSA Engine", detail: "Only seller posts margin prior to expiry; paid-in-full buyer posts $0", liveMetric: `Forward Rate: ${sw.currentForwardSwapRatePct.toFixed(2)}%`, status: isSettled ? "DONE" : activePreExpiry ? "CURRENT" : "UPCOMING" },
    { num: 6, title: "11:00 AM NY Expiry Cutoff", actor: "Expiry Fixing Oracle", detail: `Compares market swap rate vs ${sw.strikeRatePct}% strike (${sw.settlementStyle})`, liveMetric: sw.expiryOutcome ?? "1Y Expiry", status: isSettled ? "DONE" : "UPCOMING" },
    { num: 7, title: "Physical 5Y Swap Spawn OR Cash / OTM", actor: "Atomic State Transition", detail: "If Physical: archives swaption, spawns Active 5Y Swap & flips margin to Two-Way", liveMetric: sw.spawnedSwapId ? `Spawned ${sw.spawnedSwapId}` : sw.expiryOutcome ?? "At Expiry", status: isSettled ? "DONE" : "UPCOMING" },
  ];
}

export function AdminOverviewView({
  state,
  initialLearnStep = null,
  onSelectPersona,
  onOpenNewTrade,
  onInspectTrade,
  onRunNextStep,
  onReset,
  onOpenClock,
  busy,
}: {
  state: AppStateSnapshot;
  initialLearnStep?: number | null;
  onSelectPersona: (p: PersonaId) => void;
  onOpenNewTrade: () => void;
  onInspectTrade: (tradeId: string) => void;
  onRunNextStep: () => void;
  onReset: (mode: "nvda_fresh" | "full_portfolio") => void;
  onOpenClock: () => void;
  busy: boolean;
}) {
  const [selectedTradeId, setSelectedTradeId] = useState<string>(
    state.trades[0]?.id ?? "EQS-2026-NVDA-001"
  );
  const [learnModalStep, setLearnModalStep] = useState<number | null>(initialLearnStep);

  useEffect(() => {
    if (!state.trades.some((t) => t.id === selectedTradeId) && state.trades[0]) {
      setSelectedTradeId(state.trades[0].id);
    }
  }, [state.trades, selectedTradeId]);

  useEffect(() => {
    if (learnModalStep === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLearnModalStep(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [learnModalStep]);

  const selectedTrade = state.trades.find((t) => t.id === selectedTradeId) ?? state.trades[0];
  const cycleSteps = selectedTrade ? buildLiveCycleSteps(selectedTrade, state) : [];
  const selectedLedger = selectedTrade
    ? state.ledger.filter((l) => l.tradeId === selectedTrade.id)
    : [];

  const activeLearn = ARCH_STEPS.find((s) => s.num === learnModalStep) ?? null;

  const nvda = state.trades.find((t) => t.id === "EQS-2026-NVDA-001");
  const curDay = state.simulationDay;
  const nvdaAffirmed = nvda && nvda.status !== "Pending Affirmation";
  const milestones = [
    { day: 0, label: "Day 0: Affirm" },
    { day: 1, label: "Day 1: IM Check" },
    { day: 12, label: "Day 12: $1.26M VM" },
    { day: 30, label: "Day 30: +$17k Div" },
    { day: 45, label: "Day 45: 2:1 Split" },
    { day: 60, label: "Day 60: +$350k Close" },
    { day: 90, label: "Day 90: Reset & Sync" },
  ];

  const apexLimits = state.privateCreditLimits.filter((l) => l.ownerEntity === "APEX");
  const meridianLimits = state.privateCreditLimits.filter((l) => l.ownerEntity === "MERIDIAN");

  return (
    <div className="space-y-6">
      {/* Header & Admin Quick Actions + Demo Lifecycle Orchestrator */}
      <div className="t-surface border p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded t-alert-amber border mb-1">
              <Eye className="w-3 h-3" /> Platform Control Tower &bull; Omniscient Demo View
            </div>
            <h2 className="text-xl font-bold t-heading">
              1ness Architecture Overview &amp; Live Transaction Cycle Monitor
            </h2>
            <p className="text-xs t-muted mt-0.5">
              Inspect how Front Office, Middle Office, Layer 1 Trade Cashflows, Layer 2 Portfolio Margin, and Privacy Isolation operate on one shared ledger.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenNewTrade}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded t-btn-primary text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Trade
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onRunNextStep}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Step NVDA Cycle
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onReset("full_portfolio")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" /> Load 4-Product Portfolio
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onReset("nvda_fresh")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border t-btn-secondary text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset Day 0
            </button>
          </div>
        </div>

        {/* Contextual Simulation Clock, Chain Integrity & NVDA Lifecycle Stepper */}
        <div className="t-subtle border rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold uppercase tracking-wider t-heading mr-1">
              NVDA $25M Lifecycle:
            </span>
            {milestones.map((m, i) => {
              const done =
                i === 0 ? Boolean(nvdaAffirmed) : curDay >= m.day && Boolean(nvdaAffirmed);
              return (
                <span
                  key={m.label}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium ${
                    done ? "t-btn-primary border-transparent font-bold" : "t-surface t-muted"
                  }`}
                >
                  {done && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                  {m.label}
                </span>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${state.ledgerIntegrity.valid ? "t-positive" : "t-danger-text"}`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              Chain: {state.ledgerIntegrity.valid ? "Verified" : "Broken"} ({state.ledgerIntegrity.totalEntries})
            </span>
            <button
              type="button"
              onClick={onOpenClock}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded t-btn-secondary border font-semibold cursor-pointer"
              title="Open Lifecycle Day Control"
            >
              <Clock className="w-3.5 h-3.5 t-heading" />
              <span className="num">Day {curDay}</span>
              <span className="text-[10px] t-muted">&bull; Adjust</span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 1: HOW 1NESS WORKS + LEARN MORE PER STEP */}
      <div className="t-surface border p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
            <Scale className="w-4 h-4" />
            How the 1ness On-Chain Post-Trade Platform Works (End-to-End Flow)
          </div>
          <span className="text-[11px] t-muted">
            Click <strong>Learn More</strong> on any stage for full institutional rules, role ownership, and safeguards.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-stretch">
          {ARCH_STEPS.map((a, idx) => (
            <div key={a.num} className="flex items-stretch gap-1.5">
              <div className="flex-1 t-subtle border rounded-lg p-3 flex flex-col justify-between space-y-2.5">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider t-muted">{a.sub}</div>
                  <div className="text-xs font-bold t-heading mt-0.5">
                    {a.num}. {a.title}
                  </div>
                  <p className="text-[11px] t-muted mt-1 leading-relaxed">{a.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setLearnModalStep(a.num)}
                  className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded border t-btn-secondary text-[11px] font-bold cursor-pointer"
                >
                  <BookOpen className="w-3 h-3" />
                  Learn More
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              {idx < ARCH_STEPS.length - 1 && (
                <div className="hidden md:flex items-center justify-center shrink-0 t-muted">
                  <ArrowRight className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: LIVE PER-TRADE STEP-BY-STEP CYCLE DIAGRAM */}
      <div className="t-surface border p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b t-border pb-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
              <CircleDot className="w-4 h-4 text-emerald-500" />
              Live Transaction Cycle Diagram ({state.trades.length} Contract{state.trades.length === 1 ? "" : "s"} in Ledger)
            </div>
            <p className="text-[11px] t-muted mt-0.5">
              Select any active, pending, or settled contract to see where it stands across the 7 lifecycle stages.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {state.trades.map((tr) => {
              const active = selectedTrade?.id === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setSelectedTradeId(tr.id)}
                  className={`px-3 py-1.5 rounded border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                    active ? "t-btn-primary border-transparent shadow-xs font-bold" : "t-btn-secondary"
                  }`}
                >
                  <span>{tr.id}</span>
                  <span className="text-[10px] opacity-80">({tr.status})</span>
                </button>
              );
            })}
          </div>
        </div>

        {selectedTrade && (
          <>
            <div className="t-subtle border rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm t-text">{selectedTrade.id}</span>
                  <span className="px-2 py-0.5 rounded t-surface border font-semibold text-[11px]">
                    {selectedTrade.productType.replace("_", " ")}
                  </span>
                  <StatusBadge status={selectedTrade.status} />
                </div>
                <div className="t-muted">
                  Counterparties: <strong className="t-text">{selectedTrade.partyA} &harr; {selectedTrade.partyB}</strong> &bull; Legal:{" "}
                  <strong className="t-text">{selectedTrade.legalMode}</strong> ({selectedTrade.legalReference})
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onInspectTrade(selectedTrade.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> Terms &amp; ISDA
                </button>
                {selectedTrade.status === "Pending Affirmation" && (
                  <button
                    type="button"
                    onClick={() => onSelectPersona("meridian_mo")}
                    className="px-3 py-1.5 rounded t-btn-primary text-xs font-bold cursor-pointer"
                  >
                    Switch to Meridian MO to Affirm &rarr;
                  </button>
                )}
                {selectedTrade.status === "Pending Credit Approval" && (
                  <button
                    type="button"
                    onClick={() => onSelectPersona(selectedTrade.initiatorEntity === "APEX" ? "apex_mo" : "meridian_mo")}
                    className="px-3 py-1.5 rounded t-alert-amber border text-xs font-bold cursor-pointer"
                  >
                    Switch to Credit Officer View &rarr;
                  </button>
                )}
                {selectedTrade.status === "Active" && (
                  <button
                    type="button"
                    onClick={() => onSelectPersona("apex_mo")}
                    className="px-3 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
                  >
                    Open in Apex Middle Office &rarr;
                  </button>
                )}
              </div>
            </div>

            {/* 7-Stage Visual Diagram with Arrows */}
            <div className="grid grid-cols-1 md:grid-cols-4 xl:grid-cols-7 gap-2 items-stretch">
              {cycleSteps.map((cs, i) => {
                const isDone = cs.status === "DONE";
                const isCurrent = cs.status === "CURRENT";
                return (
                  <div key={cs.num} className="flex items-stretch gap-1">
                    <div
                      className={`flex-1 rounded-lg border p-2.5 flex flex-col justify-between transition ${
                        isCurrent
                          ? "border-2 border-[#FF9900] t-subtle shadow-sm"
                          : isDone
                          ? "border-emerald-500/70 t-surface"
                          : "t-border t-surface opacity-70"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider t-muted">
                            Step {cs.num}
                          </span>
                          {isDone && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded t-alert-emerald border">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Done
                            </span>
                          )}
                          {isCurrent && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FF9900] text-black">
                              <Clock className="w-2.5 h-2.5" /> Current
                            </span>
                          )}
                          {!isDone && !isCurrent && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded t-subtle border t-muted">
                              Next
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold t-text leading-snug">{cs.title}</div>
                        <div className="text-[10px] font-semibold t-info-text">{cs.actor}</div>
                        <p className="text-[11px] t-muted leading-snug">{cs.detail}</p>
                      </div>
                      {cs.liveMetric && (
                        <div className="mt-2 pt-1.5 border-t t-border text-[10px] font-bold t-heading num">
                          {cs.liveMetric}
                        </div>
                      )}
                    </div>
                    {i < cycleSteps.length - 1 && (
                      <div className="hidden xl:flex items-center justify-center shrink-0 t-muted">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Selected Trade Audit Trail */}
            <div className="t-subtle border rounded-lg p-3 space-y-2 text-xs">
              <div className="font-bold uppercase tracking-wider t-heading flex items-center gap-1.5 text-[11px]">
                <GitCommitHorizontal className="w-3.5 h-3.5" />
                Live Ledger History for {selectedTrade.id} ({selectedLedger.length} hash-chained block{selectedLedger.length === 1 ? "" : "s"})
              </div>
              {selectedLedger.length === 0 ? (
                <div className="t-muted">No trade-scoped events recorded yet for this contract.</div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {selectedLedger.map((le) => (
                    <div key={le.seq} className="t-surface border rounded px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold mr-1.5 t-heading">#{le.seq}</span>
                        <span className="font-semibold mr-1.5">[Day {le.day}]</span>
                        <span className="font-bold mr-1.5">{le.action}:</span>
                        <span className="t-muted">{le.summary}</span>
                      </div>
                      <span className="font-mono text-[10px] t-muted">{le.entryHash.slice(0, 14)}...</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* SECTION 3: BILATERAL PRIVACY COMPARISON & DESK WORKLOADS */}
      <div className="grid lg:grid-cols-2 gap-4 text-xs">
        <div className="t-surface border p-4 shadow-xs space-y-3">
          <div className="font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
            <Lock className="w-4 h-4" />
            Private Credit Ceilings (Admin Audit Comparison Only)
          </div>
          <p className="text-[11px] t-muted">
            Admin inspects both institutions simultaneously. Switching to Apex or Meridian personas strictly isolates the opposing firm's thresholds.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="t-subtle border rounded p-3 space-y-1">
              <div className="font-bold t-text">Apex Bank Private Limits</div>
              {apexLimits.map((l) => (
                <div key={l.id} className="num text-[11px] t-muted">
                  vs <strong className="t-text">{l.counterpartyEntity}</strong>: CP {fmtUsd(l.counterpartyLimit)} &bull; Stock {fmtUsd(l.singleStockLimit)}
                </div>
              ))}
            </div>
            <div className="t-subtle border rounded p-3 space-y-1">
              <div className="font-bold t-text">Meridian Fund Private Limits</div>
              {meridianLimits.map((l) => (
                <div key={l.id} className="num text-[11px] t-muted">
                  vs <strong className="t-text">{l.counterpartyEntity}</strong>: CP {fmtUsd(l.counterpartyLimit)} &bull; Stock {fmtUsd(l.singleStockLimit)}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="t-surface border p-4 shadow-xs space-y-3">
          <div className="font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Active Desk Queue &amp; Quick Persona Switch
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            {(
              [
                ["apex_fo", "Apex Trading", `${state.escalations.filter((e) => e.status === "Open").length} Price Escalation(s)`],
                ["apex_mo", "Apex Middle Office", `${state.settlements.filter((s) => s.status === "Pending Dual Auth" && !s.approvedByApex).length} Pending Auth`],
                ["meridian_fo", "Meridian Trading", `${state.trades.filter((t) => t.status === "Active").length} Live Position(s)`],
                ["meridian_mo", "Meridian Middle Office", `${state.trades.filter((t) => t.status === "Pending Affirmation").length} Pending Affirm`],
              ] as Array<[PersonaId, string, string]>
            ).map(([pid, label, metric]) => (
              <button
                key={pid}
                type="button"
                onClick={() => onSelectPersona(pid)}
                className="t-subtle border rounded p-2.5 text-left hover:opacity-90 flex items-center justify-between cursor-pointer"
              >
                <div>
                  <div className="font-bold t-text">{label}</div>
                  <div className="text-[11px] t-muted">{metric}</div>
                </div>
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* LEARN MORE MODAL FOR ARCHITECTURE STEPS */}
      {activeLearn && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLearnModalStep(null);
          }}
        >
          <div className="t-canvas border t-border-strong rounded-xl shadow-2xl w-[95vw] max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="t-header px-5 py-3 flex items-center justify-between border-b t-border shrink-0">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                  Stage {activeLearn.num} of 5 &bull; {activeLearn.sub}
                </div>
                <div className="text-base font-bold t-heading">
                  {activeLearn.num}. {activeLearn.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLearnModalStep(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
              >
                <X className="w-4 h-4" /> Close
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="t-subtle border rounded-lg p-3 space-y-1">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  Who Performs This Step (Role Ownership &amp; Visibility)
                </div>
                <p className="t-text leading-relaxed font-medium">{activeLearn.whoDoesIt}</p>
              </div>

              <div className="t-surface border rounded-lg p-3.5 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  How This Stage Operates
                </div>
                <ul className="space-y-1.5 list-disc pl-4 t-text leading-relaxed">
                  {activeLearn.howItWorksBullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="t-surface border rounded-lg p-3.5 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  Automated Controls &amp; Institutional Safeguards
                </div>
                <ul className="space-y-1.5 list-disc pl-4 t-muted leading-relaxed">
                  {activeLearn.controlsBullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="t-alert-emerald border rounded-lg p-3 space-y-1">
                <div className="font-bold uppercase tracking-wider text-[11px]">
                  NVDA $25,000,000 Worked Example Calculation
                </div>
                <p className="leading-relaxed font-medium num">{activeLearn.workedExample}</p>
              </div>
            </div>

            <div className="t-subtle px-5 py-3 border-t t-border flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
              <button
                type="button"
                disabled={activeLearn.num <= 1}
                onClick={() => setLearnModalStep(activeLearn.num - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded border t-btn-secondary font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Previous Step
              </button>
              <div className="flex items-center gap-1">
                {ARCH_STEPS.map((s) => (
                  <button
                    key={s.num}
                    type="button"
                    onClick={() => setLearnModalStep(s.num)}
                    className={`w-6 h-6 rounded font-bold text-[11px] cursor-pointer ${
                      s.num === activeLearn.num ? "t-btn-primary" : "t-btn-secondary border"
                    }`}
                  >
                    {s.num}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={activeLearn.num >= ARCH_STEPS.length}
                onClick={() => setLearnModalStep(activeLearn.num + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded t-btn-primary font-bold disabled:opacity-40 cursor-pointer"
              >
                Next Step <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
