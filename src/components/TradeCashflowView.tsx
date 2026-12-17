import { Banknote, CalendarClock, Clock, FileText, Layers, Scissors, Split } from "lucide-react";
import { useState } from "react";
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

export function TradeCashflowView({
  state,
  persona,
  onActionDone,
  onError,
  onOpenClock,
  onInspectTrade,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onOpenClock: () => void;
  onInspectTrade: (tradeId: string) => void;
}) {
  const isMiddleOffice = state.persona.role === "MIDDLE_OFFICE";

  const [divPerShare, setDivPerShare] = useState("0.10");
  const [splitRatio, setSplitRatio] = useState("2");
  const [resetClosePrice, setResetClosePrice] = useState("68.00");
  const [expiryClose, setExpiryClose] = useState<Record<string, string>>({});
  const [swaptionMode, setSwaptionMode] = useState<"Physical" | "Cash">("Physical");

  const pendingPartialCloses = state.partialCloseProposals.filter(
    (p) => p.status === "Pending Approval"
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold t-heading">
            Layer 1 &mdash; Trade-Level Lifecycle &amp; Cashflow Schedule
          </h2>
          <p className="text-xs t-muted">
            Per-trade upfront fees, dividends, stock splits, partial early closes, resets, and expiries tracked independently of Layer 2 portfolio collateral.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenClock}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
            title="Adjust lifecycle valuation day"
          >
            <Clock className="w-3.5 h-3.5 t-heading" />
            <span className="num">Day {state.simulationDay}</span>
            <span className="text-[10px] t-muted">&bull; Adjust</span>
          </button>
          <button
            type="button"
            disabled={!isMiddleOffice}
            onClick={() =>
              api
                .netCashflows(persona)
                .then((r: any) =>
                  onActionDone(
                    r.netted
                      ? `Same-day Layer 1 cashflows netted into ${r.netted.id}.`
                      : "Need at least 2 un-netted Layer 1 cashflows on the current Day to pool."
                  )
                )
                .catch((e) => onError(e.message))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded t-btn-primary text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            Net Same-Day Layer 1 Cashflows
          </button>
        </div>
      </div>

      {/* Pending Upfront Fee Activation Gate (Options / Swaptions) */}
      {state.trades.some((t) => t.status === "Pending Upfront Fee") && (
        <div className="t-alert-indigo rounded-lg border p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider">
            Mandatory Day-2 Upfront Fee Activation Gate
          </div>
          {state.trades
            .filter((t) => t.status === "Pending Upfront Fee")
            .map((t) => {
              const fee =
                t.productType === "EQUITY_OPTION"
                  ? (t.terms as EquityOptionTerms).totalUpfrontFee
                  : (t.terms as SwaptionTerms).totalUpfrontFee;
              return (
                <div key={t.id} className="t-surface rounded border p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <strong>{t.id}</strong> ({t.productType}) — Waiting on Day-2 Fee Cash Receipt:{" "}
                    <strong className="num">{fmtUsd(fee)}</strong> before contract activates.
                  </div>
                  <button
                    type="button"
                    disabled={!isMiddleOffice}
                    onClick={() =>
                      api.settleUpfrontFee(persona, t.id).then(() => onActionDone(`Day-2 Fee settled; ${t.id} is now Active.`)).catch((e) => onError(e.message))
                    }
                    className="px-3 py-1.5 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Confirm Day-2 Fee Receipt &amp; Activate
                  </button>
                </div>
              );
            })}
        </div>
      )}

      {/* Pending Partial Close Approvals */}
      {pendingPartialCloses.length > 0 && (
        <div className="t-alert-cyan rounded-lg border p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider">
            Partial Early Close Approval Queue ({pendingPartialCloses.length})
          </div>
          {pendingPartialCloses.map((p) => (
            <div key={p.id} className="t-surface rounded border p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <strong>{p.tradeId}</strong> — Close{" "}
                <strong className="num">{p.closeShares.toLocaleString()}</strong> shares @{" "}
                <strong className="num">${p.exitPrice.toFixed(2)}</strong> &rarr; Realized Layer 1 Cash:{" "}
                <strong className="num">{fmtUsd(p.realizedCash)}</strong> ({p.payerEntity} &rarr; {p.receiverEntity})
              </div>
              <button
                type="button"
                onClick={() =>
                  api.approvePartialClose(persona, p.id).then(() => onActionDone(`Approved Partial Close ${p.id} -> Layer 1 settlement staged.`)).catch((e) => onError(e.message))
                }
                className="px-3 py-1.5 rounded t-btn-primary font-semibold cursor-pointer"
              >
                Approve Partial Exit &amp; Resize Financing Basis
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Per-Trade Lifecycle Action Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {state.trades
          .filter((t) => t.status === "Active")
          .map((t) => (
            <div key={t.id} className="t-surface rounded-lg border p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b t-border pb-2 gap-2">
                <div>
                  <span className="font-bold text-sm t-text">{t.id}</span>
                  <span className="ml-2 t-muted font-semibold">{t.productType}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectTrade(t.id)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border t-btn-secondary text-[11px] font-semibold cursor-pointer"
                  >
                    <FileText className="w-3 h-3" /> Terms &amp; ISDA
                  </button>
                  <StatusBadge status={t.status} />
                </div>
              </div>

              {t.productType === "EQUITY_SWAP" && (() => {
                const s = t.terms as EquitySwapTerms;
                return (
                  <div className="space-y-2.5">
                    <div className="t-muted">
                      Open: <strong className="num t-text">{s.openShares.toLocaleString()} {s.ticker}</strong> @ Ref{" "}
                      <strong className="num t-text">${s.referencePrice.toFixed(2)}</strong> ({fmtUsd(s.openNotional)}) &bull; Financing Start Day {s.currentResetStartDay}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2">
                      {/* Dividend */}
                      <div className="t-subtle p-2 rounded border space-y-1.5">
                        <div className="font-semibold flex items-center gap-1 t-heading">
                          <Banknote className="w-3.5 h-3.5" /> Ex-Dividend ($/sh)
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          value={divPerShare}
                          onChange={(e) => setDivPerShare(e.target.value)}
                          className="w-full rounded border t-input px-2 py-1 num"
                        />
                        <button
                          type="button"
                          disabled={!isMiddleOffice}
                          onClick={() => api.recordDividend(persona, t.id, Number(divPerShare)).then(() => onActionDone(`Recorded Layer 1 cash dividend on ${t.id}.`)).catch((e) => onError(e.message))}
                          className="w-full px-2 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Process Dividend
                        </button>
                      </div>

                      {/* Stock Split */}
                      <div className="t-subtle p-2 rounded border space-y-1.5">
                        <div className="font-semibold flex items-center gap-1 t-heading">
                          <Split className="w-3.5 h-3.5" /> Stock Split Ratio
                        </div>
                        <input
                          type="number"
                          step="1"
                          value={splitRatio}
                          onChange={(e) => setSplitRatio(e.target.value)}
                          className="w-full rounded border t-input px-2 py-1 num"
                        />
                        <button
                          type="button"
                          disabled={!isMiddleOffice}
                          onClick={() => api.executeSplit(persona, t.id, Number(splitRatio)).then(() => onActionDone(`Applied ${splitRatio}:1 Stock Split cleanly on ${t.id}.`)).catch((e) => onError(e.message))}
                          className="w-full px-2 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Apply Split ($0 Cash)
                        </button>
                      </div>

                      {/* Quarterly Reset */}
                      <div className="t-subtle p-2 rounded border space-y-1.5">
                        <div className="font-semibold flex items-center gap-1 t-heading">
                          <CalendarClock className="w-3.5 h-3.5" /> Reset Close ($)
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          value={resetClosePrice}
                          onChange={(e) => setResetClosePrice(e.target.value)}
                          className="w-full rounded border t-input px-2 py-1 num"
                        />
                        <button
                          type="button"
                          disabled={!isMiddleOffice}
                          onClick={() => api.executeReset(persona, t.id, Number(resetClosePrice)).then(() => onActionDone(`Executed Quarterly Reset + Simultaneous Margin Release on ${t.id}. Check Settlement Queue.`)).catch((e) => onError(e.message))}
                          className="w-full px-2 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Reset &amp; Sync Margin
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {t.productType === "EQUITY_OPTION" && (() => {
                const o = t.terms as EquityOptionTerms;
                return (
                  <div className="space-y-2">
                    <div className="t-muted">
                      {o.shares.toLocaleString()} {o.ticker} ${o.strikePrice} {o.optionType} &bull; Auto-Exercise &gt; ${(o.strikePrice + o.autoExerciseThreshold).toFixed(2)}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={expiryClose[t.id] ?? "248.50"}
                        onChange={(e) => setExpiryClose({ ...expiryClose, [t.id]: e.target.value })}
                        className="w-28 rounded border t-input px-2 py-1 num"
                      />
                      <button
                        type="button"
                        disabled={!isMiddleOffice}
                        onClick={() => api.executeExpiry(persona, t.id, Number(expiryClose[t.id] ?? 248.5)).then(() => onActionDone(`Processed Option Expiry for ${t.id}.`)).catch((e) => onError(e.message))}
                        className="px-3 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Execute Expiry Close
                      </button>
                    </div>
                  </div>
                );
              })()}

              {t.productType === "IRS" && (() => {
                const ir = t.terms as IrsTerms;
                return (
                  <div className="space-y-2">
                    <div className="t-muted">
                      {fmtUsd(ir.notional)} {ir.maturityYears}Y IRS &bull; Fixed {ir.fixedRatePct}% vs Daily SOFR ({ir.clearedStatus})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="number"
                        step="0.05"
                        value={expiryClose[t.id] ?? "4.45"}
                        onChange={(e) => setExpiryClose({ ...expiryClose, [t.id]: e.target.value })}
                        className="w-24 rounded border t-input px-2 py-1 num"
                        title="Compounded SOFR %"
                      />
                      <button
                        type="button"
                        disabled={!isMiddleOffice}
                        onClick={() => api.executeExpiry(persona, t.id, Number(expiryClose[t.id] ?? 4.45)).then(() => onActionDone(`Computed Annual Net Coupon for ${t.id}.`)).catch((e) => onError(e.message))}
                        className="px-3 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Settle Annual Net Coupon
                      </button>
                    </div>
                  </div>
                );
              })()}

              {t.productType === "SWAPTION" && (() => {
                const sw = t.terms as SwaptionTerms;
                return (
                  <div className="space-y-2">
                    <div className="t-muted">
                      {fmtUsd(sw.notional)} {sw.optionTenor}x{sw.swapTenor} {sw.swaptionType} @ {sw.strikeRatePct}% Strike &bull; 11:00 AM NY Expiry
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="number"
                        step="0.05"
                        value={expiryClose[t.id] ?? "4.70"}
                        onChange={(e) => setExpiryClose({ ...expiryClose, [t.id]: e.target.value })}
                        className="w-20 rounded border t-input px-2 py-1 num"
                      />
                      <select
                        value={swaptionMode}
                        onChange={(e) => setSwaptionMode(e.target.value as any)}
                        className="rounded border t-input px-2 py-1"
                      >
                        <option value="Physical">Physical Spawn (5Y Swap)</option>
                        <option value="Cash">Cash Settlement</option>
                      </select>
                      <button
                        type="button"
                        disabled={!isMiddleOffice}
                        onClick={() => api.executeExpiry(persona, t.id, Number(expiryClose[t.id] ?? 4.7), swaptionMode).then(() => onActionDone(`Executed 11:00 AM NY Swaption Expiry (${swaptionMode}).`)).catch((e) => onError(e.message))}
                        className="px-3 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Execute 11 AM Expiry
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          ))}
      </div>

      {/* Layer 1 Cashflow Ledger Table */}
      <div className="t-surface rounded-lg border overflow-x-auto">
        <div className="px-4 py-2.5 border-b t-subhead font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
          <Scissors className="w-3.5 h-3.5" />
          Per-Trade Cashflow Ledger ({state.cashflows.length})
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="t-table-head">
              <th className="py-2 px-3">Day</th>
              <th className="py-2 px-3">Trade</th>
              <th className="py-2 px-3">Event Type</th>
              <th className="py-2 px-3">Description</th>
              <th className="py-2 px-3">Direction</th>
              <th className="py-2 px-3 text-right">Amount</th>
              <th className="py-2 px-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y t-border">
            {state.cashflows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-4 text-center t-muted">
                  No Layer 1 trade cashflows recorded yet.
                </td>
              </tr>
            ) : (
              state.cashflows.map((cf) => (
                <tr key={cf.id} className="t-row-hover">
                  <td className="py-2 px-3 num font-semibold t-text">Day {cf.day}</td>
                  <td className="py-2 px-3 font-medium t-text">{cf.tradeId}</td>
                  <td className="py-2 px-3 font-semibold t-heading">{cf.eventType}</td>
                  <td className="py-2 px-3 t-muted">{cf.description}</td>
                  <td className="py-2 px-3 font-medium t-text">
                    {cf.payerEntity} &rarr; {cf.receiverEntity}
                  </td>
                  <td className="py-2 px-3 text-right num font-bold t-text">
                    {fmtUsd(cf.grossAmount)}
                  </td>
                  <td className="py-2 px-3">
                    <span className="px-2 py-0.5 rounded t-subtle border font-semibold">
                      {cf.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
