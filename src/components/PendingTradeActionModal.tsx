import { AlertTriangle, CheckCircle2, Edit3, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  PersonaId,
  SwaptionTerms,
  TradeRecord,
} from "../../shared/types.ts";
import { api, fmtUsd } from "../api.ts";

export function PendingTradeActionModal({
  trade,
  persona,
  onClose,
  onActionDone,
  onError,
}: {
  trade: TradeRecord | null;
  persona: PersonaId;
  onClose: () => void;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [mode, setMode] = useState<"edit" | "cancel">("edit");
  const [busy, setBusy] = useState(false);

  // Equity Swap fields
  const [ticker, setTicker] = useState("NVDA");
  const [initialShares, setInitialShares] = useState("200000");
  const [initialPrice, setInitialPrice] = useState("125");
  const [financingSpreadBps, setFinancingSpreadBps] = useState("65");
  const [netDividendPct, setNetDividendPct] = useState("85");
  const [resetSchedule, setResetSchedule] = useState<"Monthly" | "Quarterly" | "Semi-Annual" | "Bullet">("Quarterly");

  // Option / IRS / Swaption fields
  const [notional, setNotional] = useState("100000000");
  const [rateOrStrike, setRateOrStrike] = useState("4.50");
  const [feeValue, setFeeValue] = useState("168");
  const [optionShares, setOptionShares] = useState("120000");
  const [optionType, setOptionType] = useState<"Call" | "Put">("Call");

  const [editNote, setEditNote] = useState("Amended economics requested prior to Middle Office affirmation");
  const [cancelReason, setCancelReason] = useState("Order withdrawn bilaterally prior to Middle Office affirmation");

  useEffect(() => {
    if (!trade) return;
    setMode("edit");
    if (trade.productType === "EQUITY_SWAP") {
      const s = trade.terms as EquitySwapTerms;
      setTicker(s.ticker);
      setInitialShares(String(s.initialShares));
      setInitialPrice(String(s.initialPrice));
      setFinancingSpreadBps(String(s.financingSpreadBps));
      setNetDividendPct(String(s.netDividendPct));
      setResetSchedule(s.resetSchedule);
    } else if (trade.productType === "EQUITY_OPTION") {
      const o = trade.terms as EquityOptionTerms;
      setOptionShares(String(o.shares));
      setRateOrStrike(String(o.strikePrice));
      setFeeValue(String(o.feePerShare));
      setOptionType(o.optionType);
    } else if (trade.productType === "IRS") {
      const ir = trade.terms as IrsTerms;
      setNotional(String(ir.notional));
      setRateOrStrike(String(ir.fixedRatePct));
    } else {
      const sw = trade.terms as SwaptionTerms;
      setNotional(String(sw.notional));
      setRateOrStrike(String(sw.strikeRatePct));
      setFeeValue(String(sw.feeBps));
    }
  }, [trade]);

  useEffect(() => {
    if (!trade) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trade, onClose]);

  if (!trade) return null;

  const handleRequestEdit = async () => {
    try {
      setBusy(true);
      let payload: Record<string, unknown> = { editNote };
      if (trade.productType === "EQUITY_SWAP") {
        payload = {
          ...payload,
          ticker,
          initialShares: Number(initialShares),
          initialPrice: Number(initialPrice),
          financingSpreadBps: Number(financingSpreadBps),
          netDividendPct: Number(netDividendPct),
          resetSchedule,
        };
      } else if (trade.productType === "EQUITY_OPTION") {
        payload = {
          ...payload,
          shares: Number(optionShares),
          strikePrice: Number(rateOrStrike),
          feePerShare: Number(feeValue),
          optionType,
        };
      } else if (trade.productType === "IRS") {
        payload = {
          ...payload,
          notional: Number(notional),
          fixedRatePct: Number(rateOrStrike),
        };
      } else {
        payload = {
          ...payload,
          notional: Number(notional),
          strikeRatePct: Number(rateOrStrike),
          feeBps: Number(feeValue),
        };
      }

      const updated = (await api.requestTradeEdit(persona, trade.id, payload)) as TradeRecord;
      await onActionDone(
        `Trade edit submitted on ${trade.id} — routed cleanly to Middle Office (${updated.status}).`
      );
      onClose();
    } catch (e: any) {
      onError(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelTrade = async () => {
    try {
      setBusy(true);
      await api.cancelPendingTrade(persona, trade.id, cancelReason);
      await onActionDone(
        `Cancelled pending trade ${trade.id} prior to affirmation and recorded TRADE_CANCELLED on ledger.`
      );
      onClose();
    } catch (e: any) {
      onError(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  const previewSwapNotional = (Number(initialShares) || 0) * (Number(initialPrice) || 0);
  const benchmarkBase =
    trade.productType === "EQUITY_SWAP" ? (trade.terms as EquitySwapTerms).benchmarkBasePct : 4.7;
  const previewAllIn = benchmarkBase + (Number(financingSpreadBps) || 0) / 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t-canvas border t-border-strong rounded-xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="t-header px-5 py-3 flex items-center justify-between border-b t-border shrink-0">
          <div>
            <div className="text-sm font-bold t-heading">
              Pending Trade Action &mdash; {trade.id}
            </div>
            <div className="text-[11px] opacity-80">
              {trade.partyA} &harr; {trade.partyB} &bull; Current Status: {trade.status}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Action Mode Switcher */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border font-bold transition cursor-pointer ${
                mode === "edit" ? "t-btn-primary border-transparent" : "t-btn-secondary"
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Request Edit to Trade Details
            </button>
            <button
              type="button"
              onClick={() => setMode("cancel")}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border font-bold transition cursor-pointer ${
                mode === "cancel" ? "t-alert-rose font-bold border-rose-500" : "t-btn-secondary"
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Cancel Pending Trade
            </button>
          </div>

          {mode === "edit" ? (
            <div className="t-surface border rounded-lg p-4 space-y-3.5">
              <div className="font-bold t-heading uppercase tracking-wider text-[11px]">
                Amend Unaffirmed Economic Terms (Re-Runs Credit &amp; Deviation Checks)
              </div>

              {trade.productType === "EQUITY_SWAP" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold t-text mb-1">Underlying Ticker</label>
                      <select
                        value={ticker}
                        onChange={(e) => setTicker(e.target.value)}
                        className="w-full rounded border t-input px-2.5 py-1.5"
                      >
                        <option value="NVDA">NVDA</option>
                        <option value="MSFT">MSFT</option>
                        <option value="AAPL">AAPL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold t-text mb-1">Share Quantity</label>
                      <input
                        type="number"
                        value={initialShares}
                        onChange={(e) => setInitialShares(e.target.value)}
                        className="w-full rounded border t-input px-2.5 py-1.5 num font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold t-text mb-1">Initial Reference Price ($/sh)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={initialPrice}
                        onChange={(e) => setInitialPrice(e.target.value)}
                        className="w-full rounded border t-input px-2.5 py-1.5 num font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold t-text mb-1">Financing Spread (bps over SOFR)</label>
                      <input
                        type="number"
                        value={financingSpreadBps}
                        onChange={(e) => setFinancingSpreadBps(e.target.value)}
                        className="w-full rounded border t-input px-2.5 py-1.5 num font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold t-text mb-1">Net Dividend Pass-Through (%)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={netDividendPct}
                        onChange={(e) => setNetDividendPct(e.target.value)}
                        className="w-full rounded border t-input px-2.5 py-1.5 num font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold t-text mb-1">Reset Schedule</label>
                      <select
                        value={resetSchedule}
                        onChange={(e) => setResetSchedule(e.target.value as any)}
                        className="w-full rounded border t-input px-2.5 py-1.5"
                      >
                        <option value="Quarterly">Quarterly</option>
                        <option value="Monthly">Monthly</option>
                        <option value="Semi-Annual">Semi-Annual</option>
                        <option value="Bullet">Bullet</option>
                      </select>
                    </div>
                  </div>
                  <div className="t-subtle rounded border p-2.5 flex flex-wrap justify-between gap-2 num">
                    <span>
                      Updated Initial Notional: <strong className="t-heading">{fmtUsd(previewSwapNotional)}</strong>
                    </span>
                    <span>
                      Updated All-In Financing: <strong className="t-heading">{previewAllIn.toFixed(2)}%</strong>
                    </span>
                  </div>
                </>
              )}

              {trade.productType === "EQUITY_OPTION" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold t-text mb-1">Option Type</label>
                    <select
                      value={optionType}
                      onChange={(e) => setOptionType(e.target.value as "Call" | "Put")}
                      className="w-full rounded border t-input px-2.5 py-1.5"
                    >
                      <option value="Call">Call</option>
                      <option value="Put">Put</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold t-text mb-1">Share Count</label>
                    <input
                      type="number"
                      value={optionShares}
                      onChange={(e) => setOptionShares(e.target.value)}
                      className="w-full rounded border t-input px-2.5 py-1.5 num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold t-text mb-1">Strike Price ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={rateOrStrike}
                      onChange={(e) => setRateOrStrike(e.target.value)}
                      className="w-full rounded border t-input px-2.5 py-1.5 num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold t-text mb-1">Upfront Fee ($/sh)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={feeValue}
                      onChange={(e) => setFeeValue(e.target.value)}
                      className="w-full rounded border t-input px-2.5 py-1.5 num"
                    />
                  </div>
                </div>
              )}

              {(trade.productType === "IRS" || trade.productType === "SWAPTION") && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold t-text mb-1">Notional (USD)</label>
                    <input
                      type="number"
                      value={notional}
                      onChange={(e) => setNotional(e.target.value)}
                      className="w-full rounded border t-input px-2.5 py-1.5 num"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold t-text mb-1">
                      {trade.productType === "IRS" ? "Fixed Rate (%)" : "Strike Rate (%)"}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={rateOrStrike}
                      onChange={(e) => setRateOrStrike(e.target.value)}
                      className="w-full rounded border t-input px-2.5 py-1.5 num"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold t-text mb-1">
                  Amendment Note for Middle Office Affirmation Queue
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full rounded border t-input px-2.5 py-1.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded border t-btn-secondary font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRequestEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded t-btn-primary font-bold disabled:opacity-40 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {busy ? "Updating..." : "Submit Trade Edit to Middle Office"}
                </button>
              </div>
            </div>
          ) : (
            <div className="t-surface border rounded-lg p-4 space-y-3.5">
              <div className="t-alert-rose border rounded p-3 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="leading-snug">
                  <strong>Withdraw Unaffirmed Ticket ({trade.id}):</strong> Because this contract is still in{" "}
                  <strong>{trade.status}</strong>, cancelling removes it from the Affirmation Inbox immediately with zero
                  cashflow or CSA margin impact and writes a <code className="t-code px-1 rounded">TRADE_CANCELLED</code> audit block.
                </div>
              </div>

              <div>
                <label className="block font-semibold t-text mb-1">Cancellation Reason</label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full rounded border t-input px-2.5 py-1.5"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded border t-btn-secondary font-semibold cursor-pointer"
                >
                  Keep Pending Trade
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCancelTrade}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {busy ? "Cancelling..." : "Confirm Cancel Trade"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
