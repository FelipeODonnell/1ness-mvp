import { ArrowUpRight, CheckCircle2, FileText, Plus, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { calcSwapAccruedFinancing } from "../../shared/math.ts";
import type {
  AppStateSnapshot,
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  PersonaId,
  SwaptionTerms,
} from "../../shared/types.ts";
import { api, fmtUsd } from "../api.ts";
import { StatusBadge } from "./StatusBadge.tsx";

export function BlotterView({
  state,
  persona,
  activeTradeId,
  onSelectActiveTrade,
  onActionDone,
  onError,
  onOpenNewTrade,
  onInspectTrade,
  onActionTrade,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  activeTradeId: string | null;
  onSelectActiveTrade: (tradeId: string) => void;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onOpenNewTrade?: () => void;
  onInspectTrade: (tradeId: string) => void;
  onActionTrade: (tradeId: string) => void;
}) {
  const isFrontOffice = state.persona.role === "FRONT_OFFICE";
  const nvdaSwap = state.trades.find((t) => t.productType === "EQUITY_SWAP" && t.status === "Active");
  const nvdaTerms = nvdaSwap?.terms as EquitySwapTerms | undefined;

  const [closeShares, setCloseShares] = useState<string>("100000");
  const [exitPrice, setExitPrice] = useState<string>("66.00");
  const [confirmedPrices, setConfirmedPrices] = useState<Record<string, string>>({});

  const handleProposeClose = async (tradeId: string) => {
    try {
      await api.proposePartialClose(persona, tradeId, Number(closeShares), Number(exitPrice));
      await onActionDone(
        `Submitted Partial Early Close proposal (${Number(closeShares).toLocaleString()} shares @ $${Number(exitPrice).toFixed(2)}).`
      );
    } catch (e: any) {
      onError(e.message);
    }
  };

  const handleResolveEsc = async (escId: string) => {
    try {
      const val = Number(confirmedPrices[escId] ?? nvdaTerms?.currentSpotPrice ?? 131.5);
      await api.resolveEscalation(persona, escId, val);
      await onActionDone(`Confirmed escalated price $${val.toFixed(2)} and handed back to Middle Office.`);
    } catch (e: any) {
      onError(e.message);
    }
  };

  const openEscalations = state.escalations.filter((e) => e.status === "Open");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold t-heading">
            Live Position &amp; Valuation Blotter
          </h2>
          <p className="text-xs t-muted">
            Shared contract positions, unrealized MTM, piecewise financing, and full ISDA / Term Sheet inspection.
          </p>
        </div>

        {/* Contextual New Trade Button (Front Office Only) */}
        {isFrontOffice && onOpenNewTrade && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenNewTrade}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded t-btn-primary text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> New Trade
            </button>
          </div>
        )}
      </div>

      {/* Price-Break Escalation Bridge Alerts for Front Office */}
      {openEscalations.length > 0 && (
        <div className="t-alert-amber border rounded-lg p-3.5 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider">
            Middle Office Price-Break Escalations ({openEscalations.length})
          </div>
          {openEscalations.map((esc) => (
            <div
              key={esc.id}
              className="flex flex-wrap items-center justify-between gap-2 t-surface rounded border p-2.5 text-xs"
            >
              <div>
                <div className="font-bold t-text">
                  {esc.tradeId} &mdash; {esc.reason}
                </div>
                <div className="t-muted">
                  Suggested Price: {esc.suggestedPrice ? `$${esc.suggestedPrice.toFixed(2)}` : "Review needed"}
                </div>
              </div>
              {isFrontOffice ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Confirmed $"
                    value={confirmedPrices[esc.id] ?? String(esc.suggestedPrice ?? nvdaTerms?.currentSpotPrice ?? 131.5)}
                    onChange={(e) =>
                      setConfirmedPrices({ ...confirmedPrices, [esc.id]: e.target.value })
                    }
                    className="w-24 rounded border t-input px-2 py-1 num"
                  />
                  <button
                    type="button"
                    onClick={() => handleResolveEsc(esc.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded t-btn-primary font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Confirm Price &amp; Hand Back
                  </button>
                </div>
              ) : (
                <span className="text-[11px] font-semibold t-warning-text">
                  Awaiting Front Office Trading Confirmation
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Trades Table */}
      <div className="t-surface rounded-lg border shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="t-table-head">
              <th className="py-2.5 px-3 font-semibold">Trade ID &amp; Product</th>
              <th className="py-2.5 px-3 font-semibold">Counterparties &amp; Legal</th>
              <th className="py-2.5 px-3 font-semibold">Position &amp; Economics</th>
              <th className="py-2.5 px-3 font-semibold text-right">Unrealized MTM</th>
              <th className="py-2.5 px-3 font-semibold">Lifecycle Status &amp; Next Action</th>
              <th className="py-2.5 px-3 font-semibold">Actions &amp; Legal Docs</th>
            </tr>
          </thead>
          <tbody className="divide-y t-border">
            {state.trades.map((tr) => {
              const bd = state.portfolioSummary.tradeBreakdown.find((b) => b.tradeId === tr.id);
              const mtm = bd?.mtmToMeridian ?? 0;

              let positionSummary = "";
              let financingNote = "";
              if (tr.productType === "EQUITY_SWAP") {
                const s = tr.terms as EquitySwapTerms;
                const coveredDays = s.completedSegmentsInPeriod.reduce((a, seg) => a + seg.days, 0);
                const curDays = Math.max(0, state.simulationDay - s.currentResetStartDay - coveredDays);
                const segs = [
                  ...s.completedSegmentsInPeriod,
                  ...(curDays > 0 ? [{ fromDay: 0, toDay: state.simulationDay, days: curDays, notional: s.openNotional }] : []),
                ];
                const accFin = calcSwapAccruedFinancing(segs, s.allInFinancingRatePct);
                positionSummary = `${s.openShares.toLocaleString()} ${s.ticker} @ Ref $${s.referencePrice.toFixed(2)} (Spot $${s.currentSpotPrice.toFixed(2)}) • ${fmtUsd(s.openNotional)}`;
                financingNote = `Financing ${s.allInFinancingRatePct}% (${s.dayCount}) • Accrued: -${fmtUsd(accFin)} • Div ${s.netDividendPct}%`;
              } else if (tr.productType === "EQUITY_OPTION") {
                const o = tr.terms as EquityOptionTerms;
                positionSummary = `${o.shares.toLocaleString()} ${o.ticker} $${o.strikePrice} ${o.optionType} • Fee $${o.feePerShare}/sh (Spot $${o.currentSpotPrice.toFixed(2)})`;
                financingNote = `1-Way Seller Margin Only ($0 Buyer) • Expiry Day ${o.maturityDays}`;
              } else if (tr.productType === "IRS") {
                const ir = tr.terms as IrsTerms;
                positionSummary = `${fmtUsd(ir.notional)} ${ir.maturityYears}Y IRS • ${ir.fixedRatePct}% Fixed vs ${ir.floatingBenchmark}`;
                financingNote = `Shift: +${ir.currentRateShiftBps} bps • Status: ${ir.clearedStatus}`;
              } else {
                const sw = tr.terms as SwaptionTerms;
                positionSummary = `${fmtUsd(sw.notional)} ${sw.optionTenor}x${sw.swapTenor} ${sw.swaptionType} @ ${sw.strikeRatePct}%`;
                financingNote = `Fee ${sw.feeBps} bps • ${sw.settlementStyle}`;
              }

              const isActiveSelected = tr.id === activeTradeId;

              return (
                <tr
                  key={tr.id}
                  className={`t-row-hover align-top ${isActiveSelected ? "bg-sky-50/70" : ""}`}
                >
                  <td className="py-3 px-3 space-y-1">
                    <div className="font-bold t-text">{tr.id}</div>
                    <div className="text-[11px] font-semibold t-muted">{tr.productType.replace("_", " ")}</div>
                    {isActiveSelected ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold t-alert-emerald border">
                        <CheckCircle2 className="w-3 h-3" /> Active Trade
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectActiveTrade(tr.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border t-btn-secondary text-[10px] font-bold cursor-pointer"
                      >
                        Set Active
                      </button>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold t-text">
                      {tr.partyA} &harr; {tr.partyB}
                    </div>
                    <div className="text-[11px] t-muted">
                      {tr.legalMode}: {tr.legalReference}
                    </div>
                    {tr.initiatorEntity === state.persona.entity && (
                      <div className="text-[11px] t-positive font-medium mt-0.5">
                        Private Credit: {tr.creditStatus}
                      </div>
                    )}
                    {tr.initiatorEntity !== state.persona.entity && (
                      <div className="text-[11px] t-muted mt-0.5">
                        Counterparty Credit: {String(tr.counterpartyCreditReady)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold num t-text">{positionSummary}</div>
                    <div className="text-[11px] t-muted mt-0.5">{financingNote}</div>
                    {tr.deviations.length > 0 && (
                      <div className="text-[11px] t-warning-text font-semibold mt-0.5">
                        {tr.deviations.filter((d) => !d.approved).length > 0
                          ? `⚠ ${tr.deviations.length} Unapproved Deviation(s)`
                          : `✓ ${tr.deviations.length} Deviation(s) Approved`}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right num font-bold t-text">
                    {fmtUsd(mtm, true)}
                  </td>
                  <td className="py-3 px-3 max-w-[230px]">
                    <StatusBadge status={tr.status} showActionHint />
                  </td>
                  <td className="py-3 px-3 space-y-2">
                    <button
                      type="button"
                      onClick={() => onInspectTrade(tr.id)}
                      className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded border t-btn-secondary font-semibold cursor-pointer"
                    >
                      <FileText className="w-3 h-3" />
                      Terms &amp; ISDA
                    </button>

                    {isFrontOffice &&
                      tr.initiatorEntity === state.persona.entity &&
                      (tr.status === "Pending Affirmation" ||
                        tr.status === "Pending Credit Approval" ||
                        tr.status === "Draft") && (
                        <button
                          type="button"
                          onClick={() => onActionTrade(tr.id)}
                          className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded t-btn-primary font-bold cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          Action (Edit / Cancel)
                        </button>
                      )}

                    {tr.status === "Draft" && isFrontOffice && (
                      <button
                        type="button"
                        onClick={() => api.submitDraft(persona, tr.id).then(() => onActionDone(`Submitted draft ${tr.id}`)).catch((e) => onError(e.message))}
                        className="w-full px-2.5 py-1 rounded t-btn-primary font-semibold cursor-pointer"
                      >
                        Submit Draft
                      </button>
                    )}

                    {tr.productType === "EQUITY_SWAP" && tr.status === "Active" && isFrontOffice && (
                      <div className="space-y-1.5 t-subtle border rounded p-2">
                        <div className="text-[11px] font-bold t-heading">Request Partial Unwind</div>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            value={closeShares}
                            onChange={(e) => setCloseShares(e.target.value)}
                            className="w-20 rounded border t-input px-1.5 py-1 num"
                            title="Shares to exit"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={exitPrice}
                            onChange={(e) => setExitPrice(e.target.value)}
                            className="w-16 rounded border t-input px-1.5 py-1 num"
                            title="Exit price ($)"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleProposeClose(tr.id)}
                          className="w-full inline-flex items-center justify-center gap-1 px-2 py-1 rounded t-btn-primary font-semibold cursor-pointer"
                        >
                          <ArrowUpRight className="w-3 h-3" />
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
  );
}
