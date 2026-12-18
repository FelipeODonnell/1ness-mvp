import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  DEFAULT_EQUITY_OPTION_TERMS,
  DEFAULT_EQUITY_SWAP_TERMS,
  DEFAULT_IRS_TERMS,
  DEFAULT_SWAPTION_TERMS,
} from "../../../shared/defaults.ts";
import type {
  AppStateSnapshot,
  CounterpartyId,
  ParticipantEntityId,
  PersonaId,
  PreTradeCheckResult,
  ProductType,
} from "../../../shared/types.ts";
import { api, fmtUsd } from "../../api.ts";

export function MinimalTradeModal({
  open,
  onClose,
  entity,
  state,
  onActionDone,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  entity: ParticipantEntityId;
  state: AppStateSnapshot;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const persona: PersonaId = entity === "APEX" ? "apex_fo" : "meridian_fo";
  const defaultCp: CounterpartyId = entity === "APEX" ? "MERIDIAN" : "APEX";

  const [productType, setProductType] = useState<ProductType>("EQUITY_SWAP");
  const [counterparty, setCounterparty] = useState<CounterpartyId>(defaultCp);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [eqTerms, setEqTerms] = useState({
    ...DEFAULT_EQUITY_SWAP_TERMS,
    ticker: "MSFT",
    initialShares: 50_000,
    openShares: 50_000,
    initialPrice: 400.0,
    referencePrice: 400.0,
    currentSpotPrice: 400.0,
    initialNotional: 20_000_000,
    openNotional: 20_000_000,
  });
  const [optTerms, setOptTerms] = useState({ ...DEFAULT_EQUITY_OPTION_TERMS });
  const [irsTerms, setIrsTerms] = useState({ ...DEFAULT_IRS_TERMS });
  const [swpTerms, setSwpTerms] = useState({ ...DEFAULT_SWAPTION_TERMS });

  const [preCheck, setPreCheck] = useState<PreTradeCheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCounterparty(entity === "APEX" ? "MERIDIAN" : "APEX");
  }, [entity]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const activeTerms =
    productType === "EQUITY_SWAP"
      ? eqTerms
      : productType === "EQUITY_OPTION"
      ? optTerms
      : productType === "IRS"
      ? irsTerms
      : swpTerms;

  const partyA: CounterpartyId = entity === "APEX" ? "APEX" : counterparty;
  const partyB: CounterpartyId = entity === "APEX" ? counterparty : "MERIDIAN";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .runPreTradeCheck(persona, {
        productType,
        partyA,
        partyB,
        terms: activeTerms as unknown as Record<string, unknown>,
      })
      .then((res) => {
        if (!cancelled) setPreCheck(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, persona, partyA, partyB, productType, eqTerms, optTerms, irsTerms, swpTerms]);

  if (!open) return null;

  const applyTemplate = (
    tpl: "msft_pass" | "nvda_review" | "nvda_block" | "vanguard_lf" | "deviated_clause"
  ) => {
    setProductType("EQUITY_SWAP");
    if (tpl === "msft_pass") {
      setCounterparty(defaultCp);
      setEqTerms({
        ...DEFAULT_EQUITY_SWAP_TERMS,
        ticker: "MSFT",
        initialShares: 50_000,
        openShares: 50_000,
        initialPrice: 400,
        referencePrice: 400,
        currentSpotPrice: 400,
        initialNotional: 20_000_000,
        openNotional: 20_000_000,
      });
    } else if (tpl === "nvda_review") {
      setCounterparty(defaultCp);
      setEqTerms({
        ...DEFAULT_EQUITY_SWAP_TERMS,
        ticker: "NVDA",
        initialShares: 80_000,
        openShares: 80_000,
        initialPrice: 125,
        referencePrice: 125,
        currentSpotPrice: 125,
        initialNotional: 10_000_000,
        openNotional: 10_000_000,
      });
    } else if (tpl === "nvda_block") {
      setCounterparty(defaultCp);
      setEqTerms({ ...DEFAULT_EQUITY_SWAP_TERMS });
    } else if (tpl === "vanguard_lf") {
      setCounterparty("VANGUARD");
      setEqTerms({
        ...DEFAULT_EQUITY_SWAP_TERMS,
        ticker: "AAPL",
        equityReceiver: "VANGUARD",
        initialShares: 50_000,
        openShares: 50_000,
        initialPrice: 225,
        referencePrice: 225,
        currentSpotPrice: 225,
        initialNotional: 11_250_000,
        openNotional: 11_250_000,
      });
    } else {
      setCounterparty(defaultCp);
      setEqTerms({
        ...DEFAULT_EQUITY_SWAP_TERMS,
        ticker: "MSFT",
        initialShares: 50_000,
        openShares: 50_000,
        initialPrice: 400,
        referencePrice: 400,
        currentSpotPrice: 400,
        initialNotional: 20_000_000,
        openNotional: 20_000_000,
        netDividendPct: 80,
        calculationAgent: "Joint Calculation Agent",
        mergerEvent: "Cancellation & Payment",
      });
      setShowAdvanced(true);
    }
  };

  const handleBook = async (asDraft: boolean) => {
    try {
      setSubmitting(true);
      await api.bookTrade(persona, {
        productType,
        partyA,
        partyB,
        asDraft,
        terms: activeTerms as unknown as Record<string, unknown>,
      });
      await onActionDone(
        asDraft
          ? `Saved ${productType.replace("_", " ")} draft.`
          : `Submitted ${productType.replace("_", " ")} ticket through Pre-Trade Credit & Legal Gate.`
      );
      onClose();
    } catch (e: any) {
      onError(e.message ?? String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const eqDailyFinancing =
    (eqTerms.initialShares * eqTerms.initialPrice * (eqTerms.allInFinancingRatePct / 100)) /
    (eqTerms.dayCount === "Actual/365" ? 365 : 360);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-xs text-slate-800">
        {/* Clean Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-slate-900">New Trade Ticket</h2>
            <p className="text-[11px] text-slate-500">
              {entity === "APEX" ? "Apex Bank" : "Meridian Fund"} &bull; Automated Credit &amp; ISDA Confirmation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Product Tabs + Example Templates */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              {(
                [
                  ["EQUITY_SWAP", "Equity Swap"],
                  ["EQUITY_OPTION", "Equity Option"],
                  ["IRS", "Interest Rate Swap"],
                  ["SWAPTION", "Swaption"],
                ] as Array<[ProductType, string]>
              ).map(([pt, label]) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => setProductType(pt)}
                  className={`py-1.5 px-2.5 rounded-lg font-semibold transition cursor-pointer ${
                    productType === pt
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {productType === "EQUITY_SWAP" && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-400 font-semibold flex items-center gap-1 mr-1">
                  <SlidersHorizontal className="w-3 h-3" /> Example Templates:
                </span>
                {[
                  ["msft_pass", "MSFT $20M Pass"],
                  ["nvda_review", "NVDA +$10M Review"],
                  ["nvda_block", "NVDA +$25M Block"],
                  ["vanguard_lf", "Vanguard Long-Form"],
                  ["deviated_clause", "Deviation"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyTemplate(id as any)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Credit & Legal Summary Strip */}
          {preCheck && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {preCheck.creditStatus === "Pass" && (
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  {preCheck.creditStatus === "Review Required" && (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  {preCheck.creditStatus === "Blocked" && (
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span className="font-bold text-slate-900">
                    Credit Gate:{" "}
                    <span
                      className={
                        preCheck.creditStatus === "Pass"
                          ? "text-emerald-700"
                          : preCheck.creditStatus === "Review Required"
                          ? "text-amber-700"
                          : "text-rose-700"
                      }
                    >
                      {preCheck.creditStatus}
                    </span>
                  </span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700">
                  {preCheck.legalMode} &bull; {preCheck.legalReference}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div className="bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5">
                  <div className="text-slate-400">Notional</div>
                  <div className="font-bold num text-slate-900">{fmtUsd(preCheck.newTradeNotional)}</div>
                </div>
                <div className="bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5">
                  <div className="text-slate-400">Projected Book IM</div>
                  <div className="font-bold num text-slate-900">
                    {fmtUsd(preCheck.projectedPortfolioIm)} / $50M
                  </div>
                </div>
                <div className="bg-white rounded-lg border border-slate-200/80 px-2.5 py-1.5">
                  <div className="text-slate-400">Daily Financing / Fee</div>
                  <div className="font-bold num text-slate-900">
                    {productType === "EQUITY_SWAP"
                      ? `${fmtUsd(eqDailyFinancing)}/day`
                      : productType === "EQUITY_OPTION"
                      ? fmtUsd(optTerms.shares * optTerms.feePerShare)
                      : productType === "SWAPTION"
                      ? fmtUsd((swpTerms.notional * swpTerms.feeBps) / 10000)
                      : "$0.00 (Par)"}
                  </div>
                </div>
              </div>

              {preCheck.deviations.length > 0 && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                  <strong>{preCheck.deviations.length} Policy Deviation(s):</strong>{" "}
                  {preCheck.deviations.map((d) => `${d.label} (${d.submittedValue})`).join(", ")} — requires Middle Office approval.
                </div>
              )}
            </div>
          )}

          {/* Counterparty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Your Desk</label>
              <input
                readOnly
                value={`${entity === "APEX" ? "Apex Bank N.A." : "Meridian Fund"} (${entity})`}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-600"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Counterparty</label>
              <select
                value={counterparty}
                onChange={(e) => {
                  const cp = e.target.value as CounterpartyId;
                  setCounterparty(cp);
                  setEqTerms({
                    ...eqTerms,
                    equityReceiver: eqTerms.equityPayer === "APEX" ? cp : "APEX",
                  });
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-slate-900"
              >
                {entity === "APEX" ? (
                  <>
                    <option value="MERIDIAN">Meridian Multi-Strategy Fund</option>
                    <option value="VANGUARD">Vanguard Institutional (No ISDA)</option>
                  </>
                ) : (
                  <option value="APEX">Apex Bank N.A.</option>
                )}
              </select>
            </div>
          </div>

          {/* Core Product Economics */}
          {productType === "EQUITY_SWAP" && (
            <div className="space-y-3.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Direction</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEqTerms({
                        ...eqTerms,
                        equityPayer: "APEX",
                        equityReceiver: counterparty === "APEX" ? "MERIDIAN" : counterparty,
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      eqTerms.equityPayer === "APEX"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="font-bold">Apex Pays Equity Return</div>
                    <div className="text-[10.5px] opacity-80">
                      Counterparty receives gains + {eqTerms.netDividendPct}% div
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEqTerms({
                        ...eqTerms,
                        equityPayer: counterparty === "APEX" ? "MERIDIAN" : counterparty,
                        equityReceiver: "APEX",
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      eqTerms.equityPayer !== "APEX"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="font-bold">
                      {counterparty === "VANGUARD" ? "Vanguard" : "Meridian"} Pays Equity Return
                    </div>
                    <div className="text-[10.5px] opacity-80">
                      Apex receives gains + {eqTerms.netDividendPct}% div
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Underlying</label>
                  <select
                    value={eqTerms.ticker}
                    onChange={(e) => setEqTerms({ ...eqTerms, ticker: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="MSFT">MSFT (NASDAQ)</option>
                    <option value="NVDA">NVDA (NASDAQ)</option>
                    <option value="AAPL">AAPL (NASDAQ)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Shares</label>
                  <input
                    type="number"
                    value={eqTerms.initialShares}
                    onChange={(e) => {
                      const sh = Number(e.target.value) || 0;
                      setEqTerms({
                        ...eqTerms,
                        initialShares: sh,
                        openShares: sh,
                        initialNotional: sh * eqTerms.initialPrice,
                        openNotional: sh * eqTerms.initialPrice,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Initial Price ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={eqTerms.initialPrice}
                    onChange={(e) => {
                      const pr = Number(e.target.value) || 0;
                      setEqTerms({
                        ...eqTerms,
                        initialPrice: pr,
                        referencePrice: pr,
                        currentSpotPrice: pr,
                        initialNotional: eqTerms.initialShares * pr,
                        openNotional: eqTerms.initialShares * pr,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Spread (bps)</label>
                  <input
                    type="number"
                    value={eqTerms.financingSpreadBps}
                    onChange={(e) => {
                      const bps = Number(e.target.value) || 0;
                      setEqTerms({
                        ...eqTerms,
                        financingSpreadBps: bps,
                        allInFinancingRatePct: Number((eqTerms.benchmarkBasePct + bps / 100).toFixed(2)),
                      });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 num"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Dividend Pass-Through %</label>
                  <input
                    type="number"
                    step="0.5"
                    value={eqTerms.netDividendPct}
                    onChange={(e) => setEqTerms({ ...eqTerms, netDividendPct: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 num"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reset Schedule</label>
                  <select
                    value={eqTerms.resetSchedule}
                    onChange={(e) => setEqTerms({ ...eqTerms, resetSchedule: e.target.value as any })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="Quarterly">Quarterly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Semi-Annual">Semi-Annual</option>
                    <option value="Bullet">Bullet</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {productType === "EQUITY_OPTION" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Underlying</label>
                <select
                  value={optTerms.ticker}
                  onChange={(e) => setOptTerms({ ...optTerms, ticker: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="AAPL">AAPL</option>
                  <option value="NVDA">NVDA</option>
                  <option value="MSFT">MSFT</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Type</label>
                <select
                  value={optTerms.optionType}
                  onChange={(e) => setOptTerms({ ...optTerms, optionType: e.target.value as "Call" | "Put" })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Call">Call</option>
                  <option value="Put">Put</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Shares</label>
                <input
                  type="number"
                  value={optTerms.shares}
                  onChange={(e) => {
                    const sh = Number(e.target.value) || 0;
                    setOptTerms({
                      ...optTerms,
                      shares: sh,
                      strikeNotional: sh * optTerms.strikePrice,
                      totalUpfrontFee: sh * optTerms.feePerShare,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Strike Price ($)</label>
                <input
                  type="number"
                  step="0.5"
                  value={optTerms.strikePrice}
                  onChange={(e) => {
                    const st = Number(e.target.value) || 0;
                    setOptTerms({ ...optTerms, strikePrice: st, strikeNotional: optTerms.shares * st });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Upfront Fee ($/sh)</label>
                <input
                  type="number"
                  step="0.05"
                  value={optTerms.feePerShare}
                  onChange={(e) => {
                    const f = Number(e.target.value) || 0;
                    setOptTerms({ ...optTerms, feePerShare: f, totalUpfrontFee: optTerms.shares * f });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Maturity (Days)</label>
                <input
                  type="number"
                  value={optTerms.maturityDays}
                  onChange={(e) => setOptTerms({ ...optTerms, maturityDays: Number(e.target.value) || 90 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num"
                />
              </div>
            </div>
          )}

          {productType === "IRS" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notional ($)</label>
                <input
                  type="number"
                  value={irsTerms.notional}
                  onChange={(e) => setIrsTerms({ ...irsTerms, notional: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fixed Rate (%)</label>
                <input
                  type="number"
                  step="0.05"
                  value={irsTerms.fixedRatePct}
                  onChange={(e) => setIrsTerms({ ...irsTerms, fixedRatePct: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Maturity (Years)</label>
                <select
                  value={irsTerms.maturityYears}
                  onChange={(e) => setIrsTerms({ ...irsTerms, maturityYears: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value={2}>2 Years</option>
                  <option value={5}>5 Years</option>
                  <option value={10}>10 Years</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fixed Payer</label>
                <select
                  value={irsTerms.fixedPayer}
                  onChange={(e) =>
                    setIrsTerms({
                      ...irsTerms,
                      fixedPayer: e.target.value as CounterpartyId,
                      floatingPayer: e.target.value === "APEX" ? "MERIDIAN" : "APEX",
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="MERIDIAN">Meridian Fund</option>
                  <option value="APEX">Apex Bank</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Clearing</label>
                <select
                  value={irsTerms.clearingDestination}
                  onChange={(e) => setIrsTerms({ ...irsTerms, clearingDestination: e.target.value as any })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Direct (Bilateral CSA)">Direct (Bilateral CSA)</option>
                  <option value="LCH SwapClear">LCH SwapClear</option>
                  <option value="CME Clearing">CME Clearing</option>
                  <option value="Eurex">Eurex</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Benchmark</label>
                <select
                  value={irsTerms.floatingBenchmark}
                  onChange={(e) => setIrsTerms({ ...irsTerms, floatingBenchmark: e.target.value as any })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="USD SOFR Overnight">USD SOFR Overnight</option>
                  <option value="EUR ESTR">EUR ESTR</option>
                  <option value="GBP SONIA">GBP SONIA</option>
                </select>
              </div>
            </div>
          )}

          {productType === "SWAPTION" && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notional ($)</label>
                <input
                  type="number"
                  value={swpTerms.notional}
                  onChange={(e) => {
                    const n = Number(e.target.value) || 0;
                    setSwpTerms({ ...swpTerms, notional: n, totalUpfrontFee: (n * swpTerms.feeBps) / 10000 });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Strike Rate (%)</label>
                <input
                  type="number"
                  step="0.05"
                  value={swpTerms.strikeRatePct}
                  onChange={(e) => setSwpTerms({ ...swpTerms, strikeRatePct: Number(e.target.value) || 0 })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Swaption Type</label>
                <select
                  value={swpTerms.swaptionType}
                  onChange={(e) => setSwpTerms({ ...swpTerms, swaptionType: e.target.value as any })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Payer">Payer Swaption</option>
                  <option value="Receiver">Receiver Swaption</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tenor</label>
                <input
                  readOnly
                  value={`${swpTerms.optionTenor} into ${swpTerms.swapTenor}`}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Upfront Fee (bps)</label>
                <input
                  type="number"
                  value={swpTerms.feeBps}
                  onChange={(e) => {
                    const bps = Number(e.target.value) || 0;
                    setSwpTerms({ ...swpTerms, feeBps: bps, totalUpfrontFee: (swpTerms.notional * bps) / 10000 });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Settlement</label>
                <select
                  value={swpTerms.settlementStyle}
                  onChange={(e) => setSwpTerms({ ...swpTerms, settlementStyle: e.target.value as any })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Physical (Spawn Live 5Y Swap)">Physical (Spawn 5Y Swap)</option>
                  <option value="Cash-Settled">Cash-Settled</option>
                </select>
              </div>
            </div>
          )}

          {/* Collapsible Conventions & Guided Legal Clauses */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full px-4 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-left font-semibold text-slate-700 cursor-pointer"
            >
              <span>Conventions &amp; Guided Legal Clauses (Auto-Filled)</span>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showAdvanced && (
              <div className="p-4 space-y-4 bg-white border-t border-slate-200">
                {productType === "EQUITY_SWAP" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Calculation Agent</label>
                      <select
                        value={eqTerms.calculationAgent}
                        onChange={(e) => setEqTerms({ ...eqTerms, calculationAgent: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                      >
                        <option value="Apex Bank">Apex Bank (Dispute Tolerance Active)</option>
                        <option value="Joint Calculation Agent">Joint Calculation Agent</option>
                        <option value="Market Standard">Market Standard</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Merger Event</label>
                      <select
                        value={eqTerms.mergerEvent}
                        onChange={(e) => setEqTerms({ ...eqTerms, mergerEvent: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                      >
                        <option value="Calculation Agent Adjustment first">Calculation Agent Adjustment first</option>
                        <option value="Modified Adjustment">Modified Adjustment</option>
                        <option value="Cancellation & Payment">Cancellation &amp; Payment</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Day Count &amp; Roll</label>
                      <input
                        readOnly
                        value={`${eqTerms.dayCount} • ${eqTerms.businessDayRoll}`}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Settlement Rail</label>
                      <select
                        value={eqTerms.settlementRail}
                        onChange={(e) => setEqTerms({ ...eqTerms, settlementRail: e.target.value as any })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white"
                      >
                        <option value="24/7 Tokenized Cash (PvP)">24/7 Tokenized Cash (PvP)</option>
                        <option value="Fedwire / Bank Wire">Fedwire / Bank Wire</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    Inline Standard Clause Guidance
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {state.guidedClauses.slice(0, 4).map((gc) => (
                      <div key={gc.clause} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                        <div className="font-bold text-slate-800">{gc.clause}</div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5">{gc.marketExample}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Clean Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleBook(true)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
          >
            Save Draft
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || preCheck?.creditStatus === "Blocked"}
              onClick={() => handleBook(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold disabled:opacity-40 cursor-pointer"
            >
              <span>{submitting ? "Submitting..." : "Submit Trade"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
