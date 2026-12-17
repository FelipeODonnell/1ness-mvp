import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FastForward,
  Info,
  Play,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { calcSwapAccruedFinancing } from "../../shared/math.ts";
import type { AppStateSnapshot, EquitySwapTerms } from "../../shared/types.ts";
import { fmtUsd } from "../api.ts";

interface MilestoneInfo {
  day: number;
  title: string;
  spotLabel: string;
  summary: string;
}

const LIFECYCLE_MILESTONES: MilestoneInfo[] = [
  {
    day: 0,
    title: "Trade Execution",
    spotLabel: "$125.00 Spot",
    summary: "Book & Affirm 200,000 NVDA Equity Swap ($25M Notional, $0 Day-0 Cash).",
  },
  {
    day: 1,
    title: "Portfolio IM Check",
    spotLabel: "$125.00 Spot",
    summary: "Risk-Based IM $6.25M (15% Std $3.75M) vs $40M Alert / $50M Cap -> $0 Posted.",
  },
  {
    day: 12,
    title: "Portfolio VM Call",
    spotLabel: "$131.50 Spot",
    summary: "+$1.3M Equity Gain minus -$44,583.33 Fin -> +$1,255,416.67 MTM -> $1.26M VM Call.",
  },
  {
    day: 30,
    title: "Ex-Dividend Date",
    spotLabel: "$131.50 Spot",
    summary: "Per-Trade Layer 1 Dividend ($0.10 x 200k x 85% = +$17,000.00 Net).",
  },
  {
    day: 45,
    title: "2-for-1 Stock Split",
    spotLabel: "$62.50 Ref Spot",
    summary: "400,000 Shares @ $62.50 Ref ($25M Notional Unchanged, $0 Cash).",
  },
  {
    day: 60,
    title: "Partial Early Close",
    spotLabel: "$66.00 Exit Spot",
    summary: "Exit 100k sh @ $66.00 -> +$350,000.00 Cash; 300k sh ($18.75M) Open.",
  },
  {
    day: 90,
    title: "Quarterly Reset & Sync",
    spotLabel: "$68.00 Reset Spot",
    summary: "+$1,650k Gain - $306,510.42 Piecewise Fin = +$1,343,489.58 + $1.26M VM Released.",
  },
];

export function LifecycleClockView({
  state,
  busy,
  onSetDay,
  onRunNextStep,
  onReset,
}: {
  state: AppStateSnapshot;
  busy: boolean;
  onSetDay: (day: number, syncMarketPrice: boolean) => Promise<void>;
  onRunNextStep: () => Promise<void>;
  onReset: (mode: "nvda_fresh" | "full_portfolio") => Promise<void>;
}) {
  const [selectedDay, setSelectedDay] = useState<number>(state.simulationDay);
  const [syncSpot, setSyncSpot] = useState<boolean>(true);

  useEffect(() => {
    setSelectedDay(state.simulationDay);
  }, [state.simulationDay]);

  const primarySwap = state.trades.find(
    (t) => t.productType === "EQUITY_SWAP" && t.status !== "Settled / Terminated"
  );
  const terms = primarySwap?.terms as EquitySwapTerms | undefined;

  let accruedFin = 0;
  let equityLegMtm = 0;
  let netSwapMtm = 0;
  if (terms) {
    const coveredDays = terms.completedSegmentsInPeriod.reduce((a, seg) => a + seg.days, 0);
    const curDays = Math.max(0, state.simulationDay - terms.currentResetStartDay - coveredDays);
    const segs = [
      ...terms.completedSegmentsInPeriod,
      ...(curDays > 0
        ? [{ fromDay: 0, toDay: state.simulationDay, days: curDays, notional: terms.openNotional }]
        : []),
    ];
    accruedFin = calcSwapAccruedFinancing(segs, terms.allInFinancingRatePct);
    equityLegMtm = (terms.currentSpotPrice - terms.referencePrice) * terms.openShares;
    netSwapMtm = equityLegMtm - accruedFin;
  }

  const activeMilestone = [...LIFECYCLE_MILESTONES]
    .reverse()
    .find((m) => state.simulationDay >= m.day);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="t-surface border p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold t-heading flex items-center gap-2">
              <CalendarClock className="w-5 h-5" />
              Lifecycle Day &amp; Valuation Clock Control
            </h2>
            <p className="text-xs t-muted mt-0.5">
              Adjust the active trade lifecycle day freely from Day 0 to Day 365 to test Actual/360 financing accrual, mark-to-market shifts, and milestone events.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onRunNextStep}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded t-btn-primary text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Execute Next Full Milestone Event
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onReset("nvda_fresh")}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded border t-btn-secondary text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Day 0
            </button>
          </div>
        </div>

        {/* How Simulation Days Work Explainer */}
        <div className="t-subtle border rounded-lg p-3 text-xs space-y-1">
          <div className="font-bold t-heading flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            How Simulation Days Work in 1ness
          </div>
          <ul className="space-y-1 text-[11px] t-muted pl-1">
            <li>
              <strong className="t-text">&bull; Day 0 is Trade Date:</strong> Every day increment calculates exact daily financing interest (<span className="num">Notional &times; 5.35% / 360</span>) and shifts unrealized MTM in real time.
            </li>
            <li>
              <strong className="t-text">&bull; Jump Forward or Back Anytime:</strong> Move freely with the slider or 1-click Milestone Cards below without losing existing contract state or resetting your trade.
            </li>
            <li>
              <strong className="t-text">&bull; Two Modes of Stepping:</strong> <em>Set Day</em> updates the valuation clock &amp; spot mark for inspection; <em>Execute Next Full Milestone Event</em> runs and settles the complete operational workflow step (e.g., Affirmation, VM Settlement, Dividend, Split, Close, Reset).
            </li>
          </ul>
        </div>
      </div>

      {/* Interactive Day Slider & Numeric Picker */}
      <div className="t-surface border p-4 shadow-xs space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-center">
          <div className="t-subtle border rounded-lg p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
              Active Valuation Date
            </div>
            <div className="text-2xl font-extrabold t-heading num mt-0.5 flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Day {state.simulationDay}
            </div>
            <div className="text-[11px] t-muted mt-1">
              Stage Window:{" "}
              <strong className="t-text">
                {activeMilestone ? `Day ${activeMilestone.day} (${activeMilestone.title})` : "Day 0 Start"}
              </strong>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-bold t-text">
                Select Target Lifecycle Day (0 &ndash; 365):
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {[-1, +1, +7, +30].map((delta) => {
                  const next = Math.max(0, Math.min(365, state.simulationDay + delta));
                  return (
                    <button
                      key={delta}
                      type="button"
                      disabled={busy}
                      onClick={() => onSetDay(next, syncSpot)}
                      className="px-2.5 py-1 rounded border t-btn-secondary font-bold num disabled:opacity-40 cursor-pointer"
                    >
                      {delta > 0 ? `+${delta}d` : `${delta}d`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="range"
                min={0}
                max={365}
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
                className="flex-1 min-w-[180px] accent-amber-500 cursor-pointer"
              />
              <input
                type="number"
                min={0}
                max={365}
                value={selectedDay}
                onChange={(e) =>
                  setSelectedDay(Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))))
                }
                className="w-20 rounded border t-input px-2.5 py-1.5 num font-bold text-center"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => onSetDay(selectedDay, syncSpot)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded t-btn-primary font-bold disabled:opacity-40 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Apply Day {selectedDay}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-[11px] t-muted cursor-pointer">
              <input
                type="checkbox"
                checked={syncSpot}
                onChange={(e) => setSyncSpot(e.target.checked)}
                className="rounded cursor-pointer"
              />
              <span>
                Auto-align NVDA scenario spot price when switching lifecycle day (Day 12: $131.50, Day 60: $66.00, Day 90: $68.00)
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* 7-Milestone Interactive Timeline */}
      <div className="t-surface border p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider t-heading">
            Equity Swap 90-Day Milestone Jump Controls
          </div>
          <span className="text-[11px] t-muted">
            Click any milestone below to move the valuation clock straight to that date.
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 items-stretch text-xs">
          {LIFECYCLE_MILESTONES.map((m, idx) => {
            const isCurrent = state.simulationDay === m.day;
            const isPast = state.simulationDay > m.day;
            return (
              <div key={m.day} className="flex items-stretch gap-1">
                <div
                  className={`flex-1 rounded-lg border p-3 flex flex-col justify-between space-y-2 transition ${
                    isCurrent
                      ? "border-2 border-[#FF9900] t-subtle shadow-sm"
                      : isPast
                      ? "border-emerald-500/60 t-surface"
                      : "t-subtle"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold t-heading num">Day {m.day}</span>
                      {isPast && <CheckCircle2 className="w-3.5 h-3.5 t-positive shrink-0" />}
                      {isCurrent && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold t-btn-primary">
                          CURRENT
                        </span>
                      )}
                    </div>
                    <div className="font-bold t-text">{m.title}</div>
                    <div className="text-[10px] font-semibold t-info-text num">{m.spotLabel}</div>
                    <p className="text-[10px] t-muted leading-snug">{m.summary}</p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSetDay(m.day, syncSpot)}
                    className={`w-full py-1.5 rounded text-[11px] font-bold transition cursor-pointer ${
                      isCurrent ? "t-btn-primary" : "border t-btn-secondary"
                    }`}
                  >
                    {isCurrent ? `At Day ${m.day}` : `Set Day ${m.day}`}
                  </button>
                </div>
                {idx < LIFECYCLE_MILESTONES.length - 1 && (
                  <div className="hidden xl:flex items-center t-muted shrink-0">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Contract Economic Snapshot at Current Day */}
      {primarySwap && terms && (
        <div className="t-surface border p-4 shadow-xs space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider t-heading">
            Live Contract Valuation Impact at Day {state.simulationDay} ({primarySwap.id})
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div className="t-subtle border rounded p-2.5">
              <div className="text-[10px] uppercase t-muted font-semibold">Open Shares</div>
              <div className="font-bold num t-text text-sm mt-0.5">{terms.openShares.toLocaleString()}</div>
            </div>
            <div className="t-subtle border rounded p-2.5">
              <div className="text-[10px] uppercase t-muted font-semibold">Reference / Spot</div>
              <div className="font-bold num t-text text-sm mt-0.5">
                ${terms.referencePrice.toFixed(2)} / ${terms.currentSpotPrice.toFixed(2)}
              </div>
            </div>
            <div className="t-subtle border rounded p-2.5">
              <div className="text-[10px] uppercase t-muted font-semibold">Open Notional</div>
              <div className="font-bold num t-text text-sm mt-0.5">{fmtUsd(terms.openNotional)}</div>
            </div>
            <div className="t-subtle border rounded p-2.5">
              <div className="text-[10px] uppercase t-muted font-semibold">Accrued Financing</div>
              <div className="font-bold num t-danger-text text-sm mt-0.5">-{fmtUsd(accruedFin)}</div>
            </div>
            <div className="t-subtle border rounded p-2.5">
              <div className="text-[10px] uppercase t-muted font-semibold">Net Swap Unrealized MTM</div>
              <div className={`font-bold num text-sm mt-0.5 ${netSwapMtm >= 0 ? "t-positive" : "t-danger-text"}`}>
                {fmtUsd(netSwapMtm, true)}
              </div>
            </div>
            <div className="t-subtle border rounded p-2.5">
              <div className="text-[10px] uppercase t-muted font-semibold">Held Portfolio VM</div>
              <div className="font-bold num t-text text-sm mt-0.5">
                {fmtUsd(state.portfolioSummary.postedVmNetToMeridian)}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
