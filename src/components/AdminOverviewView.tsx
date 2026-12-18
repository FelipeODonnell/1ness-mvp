import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Layers,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { PersonaId } from "../../shared/types.ts";

interface ProcessStepDetail {
  num: number;
  title: string;
  actor: string;
  summary: string;
  whoDoesIt: string;
  howItWorksBullets: string[];
  controlsBullets: string[];
  workedExample: string;
}

const PROCESS_STEPS: ProcessStepDetail[] = [
  {
    num: 1,
    title: "Pre-Trade Credit & Legal Check",
    actor: "Private Firm Gate",
    summary: "Checks private counterparty & stock limits (Pass/Review/Blocked) and auto-detects ISDA Short-Form vs. Long-Form.",
    whoDoesIt: "Initiating Institution's Private Credit Engine & Automated Legal Standing Check (invisible to counterparty); Credit Officer overrides any Review hold.",
    howItWorksBullets: [
      "Checks whether an active ISDA 2002 Master Agreement and VM CSA exist between both legal entities.",
      "Auto-links ISDA Short-Form Confirmation when live, or switches cleanly to a standardized Long-Form Confirmation when no master ISDA is recorded.",
      "Checks firm-private counterparty notional caps, single-stock caps (e.g., NVDA $40M), clearing broker headroom, and aggregate Initial Margin vs. $40M alert / $50M cap.",
    ],
    controlsBullets: [
      "Strict Privacy Isolation: Credit thresholds and utilization percentages never leave the owning institution.",
    ],
    workedExample: "Apex books 200,000 NVDA @ $125 ($25M): sits inside $75M Meridian limit and $40M NVDA cap -> Status: Pass + ISDA 2002 Short-Form.",
  },
  {
    num: 2,
    title: "Front Office Trade Capture",
    actor: "Trading Desk",
    summary: "Captures transaction economics using Legal Company Defaults, Guided Clauses, and pending Edit/Cancel actions.",
    whoDoesIt: "Initiating Front Office Trading Desk (with Legal-locked Company Defaults).",
    howItWorksBullets: [
      "Populates complete product term sheets across Equity Swaps, Vanilla Options, IRS, and Swaptions.",
      "Auto-fills approved Company Defaults (85% dividends, Actual/360 financing, disruption fallbacks) and flags any deviation.",
      "Allows Front Office to submit a trade edit or cancel prior to Middle Office affirmation.",
    ],
    controlsBullets: [
      "Maker-Checker Isolation: Front Office cannot affirm its own trade or view portfolio cash settlement wires.",
    ],
    workedExample: "Apex Trading enters 200k NVDA @ $125.00, 5.35% Actual/360 financing, 85% dividends -> routed to Pending Affirmation.",
  },
  {
    num: 3,
    title: "Middle Office Affirmation & Report",
    actor: "Counterparty Ops",
    summary: "Verifies economics & deviations, resolves price breaks, affirms one shared private record, and emits CFTC/EMIR reports.",
    whoDoesIt: "Counterparty Middle Office Operations (and Legal for policy deviations).",
    howItWorksBullets: [
      "Displays the full read-only mirror ticket alongside Fund/Sub-Account allocation and highlighted policy deviations.",
      "Routes any valuation discrepancy directly back to Front Office via 1-click Price Escalation.",
      "Clicking Affirm locks one canonical shared record and emits identical single-source CFTC Part 45 & EMIR Refit UTI reports.",
    ],
    controlsBullets: [
      "Hard Deviation Guard: Affirmation is blocked until Legal/Middle Office approves every Company Default deviation.",
    ],
    workedExample: "Meridian Middle Office affirms EQS-2026-NVDA-001 on Day 0 -> contract enters Active state ($0 cash).",
  },
  {
    num: 4,
    title: "Portfolio Initial Margin Check",
    actor: "Portfolio Risk Engine",
    summary: "Verifies whole-book risk-based Initial Margin against the $40M early warning alert and $50M regulatory cap.",
    whoDoesIt: "Middle Office Risk & Treasury across both bilateral counterparties.",
    howItWorksBullets: [
      "Computes aggregate bilateral portfolio Initial Margin across all open CSA positions on Day 1 and after every lifecycle resize.",
      "Compares risk-based IM and standardized 15% benchmark against the $40M warning threshold and $50M cap.",
    ],
    controlsBullets: [
      "Enforces strict One-Way Margin Asymmetry on paid-in-full Options & Swaptions ($0 posting burden on Buyer).",
    ],
    workedExample: "Day 1 NVDA Risk IM = $6.25M (15% Std $3.75M) -> comfortably below $40M alert & $50M cap -> $0.00 IM posted.",
  },
  {
    num: 5,
    title: "Portfolio CSA Variation Margin",
    actor: "Margin Operations",
    summary: "Aggregates whole-book unrealized MTM vs. $250k MTA & $10k rounding, Split Disputes, Haircuts, and WWR guards.",
    whoDoesIt: "Apex & Meridian Middle Office / Margin Operations.",
    howItWorksBullets: [
      "Nets unrealized exposure across all open CSA trades before checking the $0 Threshold, $250,000 MTA, and $10,000 rounding increment.",
      "Runs Split Dispute Resolution whenever counterparty marks diverge past tolerance: settles undisputed Safe Floor immediately while isolating variance.",
      "Applies standardized haircuts (USD Cash 0%, Foreign Cash 8%, UST 1%–4%) and blocks Wrong-Way Risk pledges.",
    ],
    controlsBullets: [
      "Wrong-Way Risk (WWR) Guard: Automatically rejects pledging NVDA, AAPL, APEX, or MERIDIAN equities as collateral.",
    ],
    workedExample: "Day 12 NVDA @ $131.50: +$1,300,000 stock gain - $44,583.33 financing = +$1,255,416.67 MTM -> $1,260,000.00 VM call settled.",
  },
  {
    num: 6,
    title: "Trade Cashflows & Corp Actions",
    actor: "Layer 1 Engine",
    summary: "Executes per-trade upfront fees, cash dividends, stock splits, partial early unwinds, and option/swaption expiries.",
    whoDoesIt: "Middle Office executes corporate actions & resets; Front Office Trading proposes Partial Early Unwinds.",
    howItWorksBullets: [
      "Applies ex-date cash dividends strictly at the contract level without triggering false Layer 2 margin calls.",
      "Scales share count and reference price automatically on Stock Splits ($0 cash realized) while preserving total notional.",
      "Supports bilateral Partial Early Unwinds and splits financing accruals piecewise across exact notional segments.",
    ],
    controlsBullets: [
      "Complete isolation from Layer 2 Portfolio Margin prevents duplicate cash wires and collateral over-posting.",
    ],
    workedExample: "Day 30 Div: +$17,000 | Day 45 2:1 Split: 400k @ $62.50 | Day 60 Close 100k @ $66.00: +$350,000 (300k sh left).",
  },
  {
    num: 7,
    title: "Reset & Simultaneous Settlement",
    actor: "Dual-Auth Atomic PvP",
    summary: "Settles quarterly resets net of piecewise financing while releasing excess CSA margin simultaneously on the hash ledger.",
    whoDoesIt: "Both Apex & Meridian Middle Office Dual-Authorization signatories + Clearing Router.",
    howItWorksBullets: [
      "Calculates Quarterly Reset payout (equity price return minus exact piecewise financing across open notional segments).",
      "Pairs reset cash settlement with simultaneous release of excess Layer 2 Variation Margin collateral in a single transaction.",
      "Supports Atomic CCP Novation (LCH SwapClear / CME / Eurex) on IRS and writes every block to a SHA-256 hash-chained ledger.",
    ],
    controlsBullets: [
      "Zero Daylight Herstatt Risk: Reset payout and collateral release move atomically with Dual-Authorization.",
    ],
    workedExample: "Day 90 @ $68.00: +$1,650,000 gain - $306,510.42 piecewise fin = +$1,343,489.58 Paid + $1,260,000 VM Released.",
  },
];

export function AdminOverviewView({
  initialLearnStep = null,
  onSelectPersona,
}: {
  initialLearnStep?: number | null;
  onSelectPersona: (p: PersonaId) => void;
}) {
  const [learnModalStep, setLearnModalStep] = useState<number | null>(initialLearnStep);

  useEffect(() => {
    if (learnModalStep === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLearnModalStep(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [learnModalStep]);

  const activeLearn = PROCESS_STEPS.find((s) => s.num === learnModalStep) ?? null;

  const userViews: Array<{
    personaId: PersonaId;
    title: string;
    firm: string;
    connectsTo: string;
    bullets: string[];
  }> = [
    {
      personaId: "apex_fo",
      title: "Apex Trading (Front Office)",
      firm: "Apex Bank N.A.",
      connectsTo: "Sends validated trade tickets → Meridian Middle Office",
      bullets: [
        "Books Equity Swaps, Options, IRS & Swaptions using Legal Company Defaults.",
        "Runs hidden Step 1 Pre-Trade Credit checks & ISDA Short-Form vs. Long-Form detection.",
        "Edits or cancels pending tickets prior to affirmation and confirms escalated price breaks.",
      ],
    },
    {
      personaId: "meridian_mo",
      title: "Meridian Middle Office",
      firm: "Meridian Multi-Strategy Fund",
      connectsTo: "Affirms contracts & signs Layer 1 / Layer 2 Dual-Auth PvP ↔ Apex MO",
      bullets: [
        "Reviews bilateral economics & Legal deviations (blind to Apex's internal credit caps).",
        "Clicks Affirm to lock one shared on-chain record and auto-emit CFTC/EMIR reports.",
        "Executes Layer 1 Dividends/Splits/Resets and co-authorizes Atomic PvP settlements.",
      ],
    },
    {
      personaId: "apex_mo",
      title: "Apex Middle Office",
      firm: "Apex Bank N.A.",
      connectsTo: "Runs Whole-Book CSA Margin & co-signs PvP settlements ↔ Meridian MO",
      bullets: [
        "Manages private Credit Limits, Company Defaults & internal limit override holds.",
        "Evaluates Layer 2 Portfolio CSA Margin ($250k MTA, Split Disputes, Haircuts, WWR guard).",
        "Approves Front Office Partial Early Unwinds and executes Dual-Auth settlement releases.",
      ],
    },
    {
      personaId: "meridian_fo",
      title: "Meridian Trading (Front Office)",
      firm: "Meridian Multi-Strategy Fund",
      connectsTo: "Proposes mid-life unwinds → Apex Middle Office for approval",
      bullets: [
        "Monitors live open share positions, unrealized MTM, and daily financing accruals.",
        "Proposes Partial Early Unwinds (e.g., Day 60 exit of 100,000 NVDA @ $66.00).",
        "Operates with strict maker-checker isolation from back-office cash wires & CSA pools.",
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {/* 1. EXECUTIVE SUMMARY & WHAT THE DEMO DOES */}
      <div className="t-surface border p-5 shadow-xs space-y-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
            Admin Executive Overview
          </div>
          <h2 className="text-xl font-bold t-heading">
            1ness &mdash; On-Chain Post-Trade Platform for OTC Derivatives
          </h2>
          <p className="text-xs t-text leading-relaxed max-w-4xl">
            1ness replaces fragmented dealer/fund post-trade spreadsheets and bilateral reconciliation breaks with a{" "}
            <strong>single private shared contract record</strong> across four core OTC asset classes:{" "}
            <strong>Equity Swaps</strong>, <strong>Vanilla Equity Options</strong>,{" "}
            <strong>Interest Rate Swaps (IRS)</strong>, and <strong>Interest Rate Swaptions</strong>. Every step—from
            pre-trade credit gating to quarterly reset settlement and simultaneous margin release—executes deterministically
            across separated Front Office and Middle Office roles.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="t-subtle border rounded-lg p-3 space-y-1">
            <div className="font-bold t-heading flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 t-positive shrink-0" />
              Private Credit &amp; ISDA Gate
            </div>
            <p className="text-[11px] t-muted leading-snug">
              Evaluates internal firm caps privately while auto-detecting ISDA 2002 Short-Form vs. Long-Form standing.
            </p>
          </div>
          <div className="t-subtle border rounded-lg p-3 space-y-1">
            <div className="font-bold t-heading flex items-center gap-1.5">
              <Users className="w-4 h-4 shrink-0" />
              Strict Role Separation
            </div>
            <p className="text-[11px] t-muted leading-snug">
              Clean maker-checker boundary between Front Office Trading Desks and Middle Office Operations/Treasury.
            </p>
          </div>
          <div className="t-subtle border rounded-lg p-3 space-y-1">
            <div className="font-bold t-heading flex items-center gap-1.5">
              <Layers className="w-4 h-4 shrink-0" />
              Two-Layer Separation
            </div>
            <p className="text-[11px] t-muted leading-snug">
              Layer 1 isolates per-trade cashflows (dividends, splits, unwinds); Layer 2 nets whole-book Portfolio CSA Margin.
            </p>
          </div>
          <div className="t-subtle border rounded-lg p-3 space-y-1">
            <div className="font-bold t-heading flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 t-positive shrink-0" />
              Atomic PvP &amp; Audit Trail
            </div>
            <p className="text-[11px] t-muted leading-snug">
              Dual-Auth reset payouts release excess VM collateral simultaneously and write SHA-256 hash-chained blocks.
            </p>
          </div>
        </div>
      </div>

      {/* 2. THE 7 EXPLICIT PROCESS STEPS */}
      <div className="t-surface border p-5 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider t-heading">
              The 7 End-to-End Post-Trade Process Steps
            </h3>
            <p className="text-xs t-muted mt-0.5">
              Each step is explicitly tracked and approved individually on the Active Trade in the left sidebar. Click{" "}
              <strong>Learn More</strong> on any step for full mechanics.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          {PROCESS_STEPS.map((s, idx) => (
            <div key={s.num}>
              <div className="t-subtle border rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#16243E] text-white font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {s.num}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold t-heading">
                        Step {s.num}: {s.title}
                      </span>
                      <span className="px-2 py-0.5 rounded t-surface border text-[10px] font-bold uppercase tracking-wider t-muted">
                        {s.actor}
                      </span>
                    </div>
                    <p className="text-xs t-text leading-relaxed mt-0.5">{s.summary}</p>
                    <p className="text-[11px] t-muted mt-1 num">
                      <strong>Example:</strong> {s.workedExample}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLearnModalStep(s.num)}
                  className="shrink-0 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded border t-btn-secondary text-xs font-bold cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Learn More
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {idx < PROCESS_STEPS.length - 1 && (
                <div className="flex justify-center py-1">
                  <ArrowDown className="w-4 h-4 t-muted" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 3. HOW THE USER VIEWS WORK & CONNECT TOGETHER */}
      <div className="t-surface border p-5 shadow-xs space-y-3.5">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider t-heading">
            What Each User View Does &amp; How They Connect
          </h3>
          <p className="text-xs t-muted mt-0.5">
            Switch between all 4 operational desks using the top bar or launch any desk directly below. Use the right{" "}
            <strong>Guided Tour</strong> panel anytime to jump straight to any workflow function.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {userViews.map((uv) => (
            <div key={uv.personaId} className="t-subtle border rounded-lg p-4 flex flex-col justify-between space-y-3 text-xs">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm t-heading">{uv.title}</div>
                    <div className="text-[11px] t-muted">{uv.firm}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPersona(uv.personaId)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded t-btn-primary text-[11px] font-bold cursor-pointer"
                  >
                    Open View
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="px-2.5 py-1.5 rounded t-surface border text-[11px] font-semibold t-info-text">
                  Flow Link: {uv.connectsTo}
                </div>

                <ul className="space-y-1 text-[11px] t-text leading-snug">
                  {uv.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="font-bold t-heading">&bull;</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* LEARN MORE MODAL FOR PROCESS STEPS */}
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
                  Step {activeLearn.num} of 7 &bull; {activeLearn.actor}
                </div>
                <div className="text-base font-bold t-heading">
                  Step {activeLearn.num}: {activeLearn.title}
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
                  Who Performs This Step
                </div>
                <p className="t-text leading-relaxed font-medium">{activeLearn.whoDoesIt}</p>
              </div>

              <div className="t-surface border rounded-lg p-3.5 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  How This Step Operates
                </div>
                <ul className="space-y-1.5 list-disc pl-4 t-text leading-relaxed">
                  {activeLearn.howItWorksBullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="t-surface border rounded-lg p-3.5 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  Automated Controls &amp; Safeguards
                </div>
                <ul className="space-y-1.5 list-disc pl-4 t-muted leading-relaxed">
                  {activeLearn.controlsBullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>

              <div className="t-alert-emerald border rounded-lg p-3 space-y-1">
                <div className="font-bold uppercase tracking-wider text-[11px]">
                  NVDA $25,000,000 Worked Example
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
                {PROCESS_STEPS.map((s) => (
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
                disabled={activeLearn.num >= PROCESS_STEPS.length}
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
