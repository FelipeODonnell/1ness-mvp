import { ArrowUpRight, CheckCircle2, FileText, Plus, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { calcSwapAccruedFinancing } from "../../../shared/math.ts";
import type {
  AppStateSnapshot,
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  ParticipantEntityId,
  PersonaId,
  SwaptionTerms,
} from "../../../shared/types.ts";
import { api, fmtUsd } from "../../api.ts";
import { StatusBadge } from "../StatusBadge.tsx";
import { MinimalTradeModal } from "./MinimalTradeModal.tsx";

export function MinimalTradingPage({
  state,
  entity,
  onActionDone,
  onError,
  onInspectTrade,
  onActionTrade,
}: {
  state: AppStateSnapshot;
  entity: ParticipantEntityId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onInspectTrade: (tradeId: string) => void;
  onActionTrade: (tradeId: string) => void;
}) {
  const persona: PersonaId = entity === "APEX" ? "apex_fo" : "meridian_fo";
  const [newTradeOpen, setNewTradeOpen] = useState(false);
  const [unwindTradeId, setUnwindTradeId] = useState<string | null>(null);
  const [closeShares, setCloseShares] = useState("100000");
  const [exitPrice, setExitPrice] = useState("66.00");
  const [confirmedPrices, setConfirmedPrices] = useState<Record<string, string>>({});

  const openEscalations = state.escalations.filter((e) => e.status === "Open");

  const totalNotional = state.trades.reduce((acc, tr) => {
    if (tr.status === "Settled / Terminated") return acc;
    if (tr.productType === "EQUITY_SWAP") return acc + (tr.terms as EquitySwapTerms).openNotional;
    if (tr.productType === "EQUITY_OPTION") return acc + (tr.terms as EquityOptionTerms).strikeNotional;
    return acc + (tr.terms as IrsTerms | SwaptionTerms).notional;
  }, 0);

  const pendingCount = state.trades.filter(
    (t) =>
      t.status === "Pending Affirmation" ||
      t.status === "Pending Credit Approval" ||
      t.status === "Draft"
  ).length;

  const handleProposeClose = async (tradeId: string) => {
    try {
      await api.proposePartialClose(persona, tradeId, Number(closeShares), Number(exitPrice));
      setUnwindTradeId(null);
      await onActionDone(
        `Proposed partial close (${Number(closeShares).toLocaleString()} sh @ $${Number(exitPrice).toFixed(2)}).`
      );
    } catch (e: any) {
      onError(e.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {entity === "APEX" ? "Apex Bank" : "Meridian Fund"} &mdash; Trading Desk
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Live positions, unrealized MTM, and pre-trade credit &amp; ISDA execution.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewTradeOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Trade
        </button>
      </div>

      {/* 3 Minimal KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-400">Open Gross Notional</div>
          <div className="text-2xl font-bold text-slate-900 num mt-1">{fmtUsd(totalNotional)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-400">Net Unrealized MTM</div>
          <div
            className={`text-2xl font-bold num mt-1 ${
              state.portfolioSummary.netPortfolioMtm >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {fmtUsd(state.portfolioSummary.netPortfolioMtm, true)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-medium text-slate-400">Pending Confirmation</div>
          <div className="text-2xl font-bold text-slate-900 num mt-1">{pendingCount}</div>
        </div>
      </div>

      {/* Escalated Price Breaks (Only shown when active) */}
      {openEscalations.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="font-bold text-amber-900">
            Middle Office Price Escalation ({openEscalations.length})
          </div>
          {openEscalations.map((esc) => (
            <div
              key={esc.id}
              className="bg-white border border-amber-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-slate-900">
                  {esc.tradeId} &mdash; {esc.reason}
                </div>
                <div className="text-slate-500">
                  Suggested: {esc.suggestedPrice ? `$${esc.suggestedPrice.toFixed(2)}` : "Review requested"}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={confirmedPrices[esc.id] ?? String(esc.suggestedPrice ?? 131.5)}
                  onChange={(e) => setConfirmedPrices({ ...confirmedPrices, [esc.id]: e.target.value })}
                  className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 num font-semibold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const p = Number(confirmedPrices[esc.id] ?? esc.suggestedPrice ?? 131.5);
                    api
                      .resolveEscalation(persona, esc.id, p)
                      .then(() => onActionDone(`Confirmed $${p.toFixed(2)} and routed back to Middle Office.`))
                      .catch((e) => onError(e.message));
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirm Price
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Clean Positions Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Contract</th>
                <th className="py-3 px-4">Counterparty</th>
                <th className="py-3 px-4">Economics &amp; Financing</th>
                <th className="py-3 px-4 text-right">Unrealized MTM</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.trades.map((tr) => {
                const bd = state.portfolioSummary.tradeBreakdown.find((b) => b.tradeId === tr.id);
                const mtm = bd?.mtmToMeridian ?? 0;

                let summary = "";
                let subline = "";
                if (tr.productType === "EQUITY_SWAP") {
                  const s = tr.terms as EquitySwapTerms;
                  const coveredDays = s.completedSegmentsInPeriod.reduce((a, seg) => a + seg.days, 0);
                  const curDays = Math.max(0, state.simulationDay - s.currentResetStartDay - coveredDays);
                  const segs = [
                    ...s.completedSegmentsInPeriod,
                    ...(curDays > 0 ? [{ fromDay: 0, toDay: state.simulationDay, days: curDays, notional: s.openNotional }] : []),
                  ];
                  const accFin = calcSwapAccruedFinancing(segs, s.allInFinancingRatePct);
                  summary = `${s.openShares.toLocaleString()} ${s.ticker} @ $${s.referencePrice.toFixed(2)} (Spot $${s.currentSpotPrice.toFixed(2)}) • ${fmtUsd(s.openNotional)}`;
                  subline = `${s.allInFinancingRatePct}% (${s.dayCount}) • Accrued: -${fmtUsd(accFin)} • ${s.netDividendPct}% Div`;
                } else if (tr.productType === "EQUITY_OPTION") {
                  const o = tr.terms as EquityOptionTerms;
                  summary = `${o.shares.toLocaleString()} ${o.ticker} $${o.strikePrice} ${o.optionType} (Spot $${o.currentSpotPrice.toFixed(2)})`;
                  subline = `Upfront Fee ${fmtUsd(o.totalUpfrontFee)} • 1-Way Margin`;
                } else if (tr.productType === "IRS") {
                  const ir = tr.terms as IrsTerms;
                  summary = `${fmtUsd(ir.notional)} ${ir.maturityYears}Y IRS @ ${ir.fixedRatePct}%`;
                  subline = `${ir.floatingBenchmark} • Shift +${ir.currentRateShiftBps} bps`;
                } else {
                  const sw = tr.terms as SwaptionTerms;
                  summary = `${fmtUsd(sw.notional)} ${sw.optionTenor}x${sw.swapTenor} ${sw.swaptionType} @ ${sw.strikeRatePct}%`;
                  subline = `Fee ${sw.feeBps} bps • ${sw.settlementStyle}`;
                }

                const canEditPending =
                  tr.initiatorEntity === entity &&
                  (tr.status === "Pending Affirmation" ||
                    tr.status === "Pending Credit Approval" ||
                    tr.status === "Draft");

                return (
                  <tr key={tr.id} className="hover:bg-slate-50/60 transition align-top">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{tr.id}</div>
                      <div className="text-[11px] text-slate-400">{tr.productType.replace("_", " ")}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-800">
                        {tr.partyA} &harr; {tr.partyB}
                      </div>
                      <div className="text-[11px] text-slate-400">{tr.legalMode}</div>
                      {tr.initiatorEntity === entity && (
                        <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                          Credit: {tr.creditStatus}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium num text-slate-900">{summary}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{subline}</div>
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right num font-bold ${
                        mtm > 0 ? "text-emerald-700" : mtm < 0 ? "text-rose-700" : "text-slate-700"
                      }`}
                    >
                      {fmtUsd(mtm, true)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={tr.status} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectTrade(tr.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          Terms
                        </button>

                        {tr.status === "Draft" && tr.initiatorEntity === entity && (
                          <button
                            type="button"
                            onClick={() =>
                              api
                                .submitDraft(persona, tr.id)
                                .then(() => onActionDone(`Submitted draft ${tr.id}.`))
                                .catch((e) => onError(e.message))
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                          >
                            Submit
                          </button>
                        )}

                        {canEditPending && (
                          <button
                            type="button"
                            onClick={() => onActionTrade(tr.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            Edit / Cancel
                          </button>
                        )}

                        {tr.productType === "EQUITY_SWAP" && tr.status === "Active" && (
                          <button
                            type="button"
                            onClick={() =>
                              setUnwindTradeId(unwindTradeId === tr.id ? null : tr.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                          >
                            <ArrowUpRight className="w-3 h-3" />
                            Unwind
                          </button>
                        )}
                      </div>

                      {unwindTradeId === tr.id && (
                        <div className="mt-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-left">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800 text-[11px]">
                              Partial Early Close
                            </span>
                            <button
                              type="button"
                              onClick={() => setUnwindTradeId(null)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="number"
                              value={closeShares}
                              onChange={(e) => setCloseShares(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 num"
                              title="Shares"
                            />
                            <input
                              type="number"
                              step="0.01"
                              value={exitPrice}
                              onChange={(e) => setExitPrice(e.target.value)}
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 num"
                              title="Exit Price"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleProposeClose(tr.id)}
                            className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                          >
                            Propose Exit
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <MinimalTradeModal
        open={newTradeOpen}
        onClose={() => setNewTradeOpen(false)}
        entity={entity}
        state={state}
        onActionDone={onActionDone}
        onError={onError}
      />
    </div>
  );
}
