import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { DEFAULT_EQUITY_SWAP_TERMS } from "../../../shared/defaults.ts";
import type {
  AppStateSnapshot,
  CounterpartyId,
  ParticipantEntityId,
  PersonaId,
  PreTradeCheckResult,
} from "../../../shared/types.ts";
import { api, fmtUsd } from "../../api.ts";

type OwnerTag = "Trader Input" | "Auto-Default" | "Middle Office";

function FieldLabel({
  label,
  owner,
}: {
  label: string;
  owner: OwnerTag;
}) {
  const pillCls =
    owner === "Trader Input"
      ? "bg-slate-900 text-white"
      : owner === "Middle Office"
      ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
      : "bg-slate-100 text-slate-500 border border-slate-200";
  return (
    <div className="flex items-center justify-between gap-2 mb-1">
      <label className="font-semibold text-slate-800 text-xs">{label}</label>
      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${pillCls}`}>
        {owner}
      </span>
    </div>
  );
}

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

  const [counterparty, setCounterparty] = useState<CounterpartyId>(defaultCp);
  const [showLegalGuide, setShowLegalGuide] = useState(true);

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

  const partyA: CounterpartyId = entity === "APEX" ? "APEX" : counterparty;
  const partyB: CounterpartyId = entity === "APEX" ? counterparty : "MERIDIAN";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .runPreTradeCheck(persona, {
        productType: "EQUITY_SWAP",
        partyA,
        partyB,
        terms: eqTerms as unknown as Record<string, unknown>,
      })
      .then((res) => {
        if (!cancelled) setPreCheck(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, persona, partyA, partyB, eqTerms]);

  if (!open) return null;

  const applyTemplate = (
    tpl: "msft_pass" | "nvda_review" | "nvda_block" | "vanguard_lf" | "deviated_clause"
  ) => {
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
    }
  };

  const handleBook = async (asDraft: boolean) => {
    try {
      setSubmitting(true);
      await api.bookTrade(persona, {
        productType: "EQUITY_SWAP",
        partyA,
        partyB,
        asDraft,
        terms: eqTerms as unknown as Record<string, unknown>,
      });
      await onActionDone(
        asDraft
          ? "Saved OTC Equity Swap ticket as Draft."
          : "Submitted OTC Equity Swap ticket through Pre-Trade Credit & Legal Gate."
      );
      onClose();
    } catch (e: any) {
      onError(e.message ?? String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const myDefault = state.companyDefaults.find((d) => d.productType === "EQUITY_SWAP");
  const devFields = new Set((preCheck?.deviations ?? []).map((d) => d.field));
  const eqNotional = eqTerms.initialShares * eqTerms.initialPrice;
  const eqDailyFinancing =
    (eqNotional * (eqTerms.allInFinancingRatePct / 100)) /
    (eqTerms.dayCount === "Actual/365" ? 365 : 360);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-2.5 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-[95vw] max-w-6xl max-h-[92vh] flex flex-col overflow-hidden text-xs text-slate-800">
        {/* Clean Minimalist Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                New OTC Equity Swap &mdash; Complete Term Sheet
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10.5px] font-semibold text-slate-700">
                Equity Swap
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {entity === "APEX" ? "Apex Bank N.A." : "Meridian Fund"} &bull; All Trader Inputs, Auto-Filled Conventions, CSA Margin Rules &amp; Guided ISDA Clauses
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 font-semibold cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        {/* Scrollable Complete Term Sheet Body */}
        <div
          id="minimal-trade-modal-scroll"
          className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-[#FAFAFB]"
        >
          {/* Example Templates & Guided Clauses Toggle */}
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 font-semibold flex items-center gap-1 mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5" /> Example Templates:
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
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer transition"
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowLegalGuide((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11px] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {showLegalGuide ? "Hide Clauses" : "Guided Clauses"}
            </button>
          </div>

          {/* Live Pre-Trade Credit & Legal Gate Strip */}
          {preCheck && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  {preCheck.creditStatus === "Pass" && (
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                  {preCheck.creditStatus === "Review Required" && (
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                  )}
                  {preCheck.creditStatus === "Blocked" && (
                    <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                  )}
                  <div>
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                      Private Pre-Trade Credit Gate (Hidden from Counterparty)
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      Status:{" "}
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
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    Detected Legal Confirmation Mode
                  </div>
                  <div className="text-xs font-bold text-slate-900">
                    {preCheck.legalMode} &bull; {preCheck.legalReference}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-[11px]">
                <div className="bg-slate-50 rounded-lg border border-slate-200/80 px-3 py-2">
                  <div className="text-slate-400">Trade Notional</div>
                  <div className="font-bold num text-slate-900">{fmtUsd(preCheck.newTradeNotional)}</div>
                </div>
                <div className="bg-slate-50 rounded-lg border border-slate-200/80 px-3 py-2">
                  <div className="text-slate-400">Single-Stock / Cap</div>
                  <div className="font-bold num text-slate-900">
                    {fmtUsd(preCheck.singleStockExposureAfter)} / {fmtUsd(preCheck.singleStockLimit)}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg border border-slate-200/80 px-3 py-2">
                  <div className="text-slate-400">Counterparty / Cap</div>
                  <div className="font-bold num text-slate-900">
                    {fmtUsd(preCheck.counterpartyExposureAfter)} / {fmtUsd(preCheck.counterpartyLimit)}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg border border-slate-200/80 px-3 py-2">
                  <div className="text-slate-400">Projected Portfolio IM</div>
                  <div className="font-bold num text-slate-900">
                    {fmtUsd(preCheck.projectedPortfolioIm)} / $50M
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg border border-slate-200/80 px-3 py-2">
                  <div className="text-slate-400">Daily Financing</div>
                  <div className="font-bold num text-slate-900">{fmtUsd(eqDailyFinancing)}/day</div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                {preCheck.reasons.map((r, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-slate-600">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-emerald-600 shrink-0" />
                    <span>{r}</span>
                  </div>
                ))}
                {preCheck.deviations.length > 0 && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900 font-medium">
                    <strong>Policy Deviations Flagged ({preCheck.deviations.length}):</strong>{" "}
                    {preCheck.deviations
                      .map((d) => `${d.label} (${d.submittedValue} vs Default ${d.standardDefault})`)
                      .join(" • ")}
                    . Requires Legal / Middle Office sign-off before Affirmation.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Full Term Sheet Sections A–E + Right-Hand Guided Legal Clauses */}
          <div className={`grid gap-5 ${showLegalGuide ? "xl:grid-cols-3 items-start" : "grid-cols-1"}`}>
            <div className={`${showLegalGuide ? "xl:col-span-2" : ""} bg-white border border-slate-200 rounded-xl p-5 space-y-6`}>
              {/* SECTION A */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5">
                  A. Counterparties, Credit Gate &amp; Legal Standing
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="Counterparty A / Dealer" owner="Trader Input" />
                    <input
                      readOnly
                      value={`${entity === "APEX" ? "Apex Bank N.A." : "Meridian Fund"} (${entity})`}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Counterparty B / Client" owner="Trader Input" />
                    <select
                      value={counterparty}
                      onChange={(e) => {
                        const nextCp = e.target.value as CounterpartyId;
                        setCounterparty(nextCp);
                        setEqTerms({
                          ...eqTerms,
                          equityReceiver: eqTerms.equityPayer === "APEX" ? nextCp : "APEX",
                        });
                      }}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium text-slate-900"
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
                  <div className="min-w-0">
                    <FieldLabel label="Private Pre-Trade Credit Status" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${preCheck?.creditStatus ?? "Pass"} — Internal Line Checked (Hidden Externally)`}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Legal Confirmation Mode" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${preCheck?.legalMode ?? "Short-Form"} (${preCheck?.legalReference ?? "ISDA 2002 + CSA LIVE"})`}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Company Default Profile" owner="Auto-Default" />
                    <input
                      readOnly
                      value={myDefault?.profileName ?? "Firm Standard Profile"}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Fund / Sub-Account Allocation" owner="Middle Office" />
                    <input
                      value={eqTerms.fundSleeveAllocation}
                      onChange={(e) => setEqTerms({ ...eqTerms, fundSleeveAllocation: e.target.value })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION B */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5">
                  B. Equity Performance Leg
                </h3>

                <div>
                  <FieldLabel label="Direction (Equity Payer vs. Equity Receiver)" owner="Trader Input" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setEqTerms({
                          ...eqTerms,
                          equityPayer: "APEX",
                          equityReceiver: counterparty === "APEX" ? "MERIDIAN" : counterparty,
                        })
                      }
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        eqTerms.equityPayer === "APEX"
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="font-bold">Apex Bank Pays Equity Return</div>
                      <div className="text-[11px] opacity-85 mt-0.5">
                        {counterparty === "VANGUARD" ? "Vanguard" : "Meridian"} receives price gains + {eqTerms.netDividendPct}% div &amp; pays {eqTerms.allInFinancingRatePct.toFixed(2)}% financing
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
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        eqTerms.equityPayer !== "APEX"
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="font-bold">
                        {counterparty === "VANGUARD" ? "Vanguard" : "Meridian Fund"} Pays Equity Return
                      </div>
                      <div className="text-[11px] opacity-85 mt-0.5">
                        Apex Bank receives price gains + {eqTerms.netDividendPct}% div &amp; pays {eqTerms.allInFinancingRatePct.toFixed(2)}% financing
                      </div>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="Underlying Stock &amp; Exchange" owner="Trader Input" />
                    <select
                      value={eqTerms.ticker}
                      onChange={(e) => setEqTerms({ ...eqTerms, ticker: e.target.value })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="MSFT">MSFT (NASDAQ Global Select)</option>
                      <option value="NVDA">NVDA (NASDAQ Global Select)</option>
                      <option value="AAPL">AAPL (NASDAQ Global Select)</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Share Quantity (Units)" owner="Trader Input" />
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
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 num font-semibold text-slate-900"
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Initial Reference Price ($/sh)" owner="Trader Input" />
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
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 num font-semibold text-slate-900"
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Initial Price Valuation Method" owner="Trader Input" />
                    <select
                      value={eqTerms.valuationMethod}
                      onChange={(e) => setEqTerms({ ...eqTerms, valuationMethod: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Agreed Print">Agreed Print</option>
                      <option value="VWAP">VWAP</option>
                      <option value="Official Exchange Close">Official Exchange Close</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Initial Trade Notional (Auto-Calculated)" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${fmtUsd(eqNotional)} ${eqTerms.currency}`}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 num font-bold text-slate-900"
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Settlement Currency" owner="Trader Input" />
                    <select
                      value={eqTerms.currency}
                      onChange={(e) => setEqTerms({ ...eqTerms, currency: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="USD">USD &mdash; US Dollar</option>
                      <option value="EUR">EUR &mdash; Euro</option>
                      <option value="GBP">GBP &mdash; British Pound</option>
                      <option value="JPY">JPY &mdash; Japanese Yen</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Effective Date &amp; Maturity Tenor" owner="Trader Input" />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        readOnly
                        value={`Day ${eqTerms.effectiveDay} (Start)`}
                        className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-700"
                      />
                      <select
                        value={eqTerms.maturityDays}
                        onChange={(e) => setEqTerms({ ...eqTerms, maturityDays: Number(e.target.value) })}
                        className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900"
                      >
                        <option value={180}>180 Days (6 Months)</option>
                        <option value={365}>365 Days (1 Year)</option>
                        <option value={730}>730 Days (2 Years)</option>
                      </select>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Return Valuation &amp; Reset Schedule" owner="Trader Input" />
                    <select
                      value={eqTerms.resetSchedule}
                      onChange={(e) => setEqTerms({ ...eqTerms, resetSchedule: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Quarterly">Quarterly Resets (Day 90, 180, 270, 365)</option>
                      <option value="Monthly">Monthly Resets</option>
                      <option value="Semi-Annual">Semi-Annual Resets</option>
                      <option value="Bullet">Bullet at Maturity</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Cash Settlement Lag" owner="Auto-Default" />
                    <select
                      value={eqTerms.cashSettlementLag}
                      onChange={(e) => setEqTerms({ ...eqTerms, cashSettlementLag: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="T+2 New York Business Days">T+2 New York Business Days</option>
                      <option value="T+1 Business Day">T+1 Business Day</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Partial Early Unwind Allowed" owner="Auto-Default" />
                    <select
                      value={eqTerms.partialEarlyUnwindAllowed ? "yes" : "no"}
                      onChange={(e) =>
                        setEqTerms({ ...eqTerms, partialEarlyUnwindAllowed: e.target.value === "yes" })
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="yes">Yes (With Bilateral Exit Price Approval)</option>
                      <option value="no">No (Held to Scheduled Reset)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION C */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5">
                  C. Dividends &amp; Guided Corporate Action Clauses
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div
                    className={`min-w-0 ${
                      devFields.has("netDividendPct") ? "p-2.5 rounded-xl bg-amber-50 border border-amber-300" : ""
                    }`}
                  >
                    <FieldLabel label="Net Dividend Pass-Through (%)" owner="Trader Input" />
                    <input
                      type="number"
                      step="0.5"
                      value={eqTerms.netDividendPct}
                      onChange={(e) =>
                        setEqTerms({ ...eqTerms, netDividendPct: Number(e.target.value) || 0 })
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 num text-slate-900"
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Dividend Payment Timing" owner="Auto-Default" />
                    <select
                      value={eqTerms.dividendPaymentTiming}
                      onChange={(e) =>
                        setEqTerms({ ...eqTerms, dividendPaymentTiming: e.target.value as any })
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Pay on Ex-Date + Lag">Pay on Ex-Date + Lag</option>
                      <option value="Issuer Pay Date">Pay on Issuer Pay Date</option>
                      <option value="Pay at Next Reset">Pay at Next Reset</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Special / Extraordinary Dividends" owner="Auto-Default" />
                    <select
                      value={eqTerms.specialDividendsRule}
                      onChange={(e) =>
                        setEqTerms({ ...eqTerms, specialDividendsRule: e.target.value as any })
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Pass Through at 85% Cash">Pass Through at 85% Cash</option>
                      <option value="Adjust Reference Price">Adjust Reference Price Baseline</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Stock Split / Bonus Issue Rule" owner="Auto-Default" />
                    <input
                      readOnly
                      value={eqTerms.stockSplitRule}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>

                  <div
                    className={`min-w-0 ${
                      devFields.has("calculationAgent")
                        ? "p-2.5 rounded-xl bg-amber-50 border border-amber-300"
                        : ""
                    }`}
                  >
                    <FieldLabel label="Calculation Agent" owner="Auto-Default" />
                    <select
                      value={eqTerms.calculationAgent}
                      onChange={(e) =>
                        setEqTerms({ ...eqTerms, calculationAgent: e.target.value as any })
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Apex Bank">Apex Bank (Dispute Tolerance Active)</option>
                      <option value="Joint Calculation Agent">Joint Calculation Agent</option>
                      <option value="Market Standard">Market Standard</option>
                    </select>
                  </div>

                  <div
                    className={`min-w-0 ${
                      devFields.has("mergerEvent")
                        ? "p-2.5 rounded-xl bg-amber-50 border border-amber-300"
                        : ""
                    }`}
                  >
                    <FieldLabel label="Merger / Acquisition Event" owner="Auto-Default" />
                    <select
                      value={eqTerms.mergerEvent}
                      onChange={(e) => setEqTerms({ ...eqTerms, mergerEvent: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Calculation Agent Adjustment first">
                        Calculation Agent Adjustment first
                      </option>
                      <option value="Modified Adjustment">Modified Adjustment</option>
                      <option value="Cancellation & Payment">Cancellation &amp; Payment</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Tender Offer / Delisting" owner="Auto-Default" />
                    <input
                      readOnly
                      value={eqTerms.tenderOfferDelisting}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>

                  <div
                    className={`min-w-0 ${
                      devFields.has("hedgingDisruption")
                        ? "p-2.5 rounded-xl bg-amber-50 border border-amber-300"
                        : ""
                    }`}
                  >
                    <FieldLabel label="Hedging Disruption / Market Disruption Fallback" owner="Auto-Default" />
                    <select
                      value={eqTerms.hedgingDisruption}
                      onChange={(e) =>
                        setEqTerms({ ...eqTerms, hedgingDisruption: e.target.value as any })
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Notice Required; 8-Day Close Carry">
                        Notice Required; 8-Day Close Carry
                      </option>
                      <option value="Mutual Mid-Market Close-Out">Mutual Mid-Market Close-Out</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION D */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5">
                  D. Financing Interest Leg &amp; Trading-Day Conventions
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="Financing Payer / Receiver (Opposite Equity Leg)" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${eqTerms.equityReceiver} Pays Financing / ${eqTerms.equityPayer} Receives`}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700"
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Benchmark Reference Rate" owner="Trader Input" />
                    <select
                      value={eqTerms.benchmarkRate}
                      onChange={(e) => setEqTerms({ ...eqTerms, benchmarkRate: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="USD SOFR Overnight">USD SOFR Overnight (4.70%)</option>
                      <option value="EUR ESTR">EUR ESTR Daily Compounded</option>
                      <option value="GBP SONIA">GBP SONIA Daily Compounded</option>
                      <option value="Fixed">Fixed Rate</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Financing Spread (bps)" owner="Trader Input" />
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
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 num text-slate-900"
                    />
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="All-In Starting Financing Rate" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${eqTerms.allInFinancingRatePct.toFixed(2)}% p.a. (${eqTerms.benchmarkBasePct.toFixed(2)}% + ${(eqTerms.financingSpreadBps / 100).toFixed(2)}%)`}
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 num font-bold text-slate-900"
                    />
                  </div>

                  <div
                    className={`min-w-0 ${
                      devFields.has("dayCount") ? "p-2.5 rounded-xl bg-amber-50 border border-amber-300" : ""
                    }`}
                  >
                    <FieldLabel label="Day-Count Convention" owner="Auto-Default" />
                    <select
                      value={eqTerms.dayCount}
                      onChange={(e) => setEqTerms({ ...eqTerms, dayCount: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="Actual/360">Actual / 360 (USD / EUR Convention)</option>
                      <option value="Actual/365">Actual / 365 (GBP Convention)</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <FieldLabel label="Financing Reset &amp; Cutoff Rule" owner="Auto-Default" />
                    <input
                      readOnly
                      value="Matches Equity Resets; Piecewise on Partial Unwinds"
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>

                  <div className="min-w-0 md:col-span-2">
                    <FieldLabel label="Business Day Roll &amp; Holiday Calendars" owner="Auto-Default" />
                    <input
                      readOnly
                      value="Modified Following • USNY Primary Exchange & New York Bank Holidays"
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION E */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 border-b border-slate-200 pb-1.5">
                  E. Portfolio Margin Link, Collateral &amp; Settlement Rules
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="CSA Netting Pool Link" owner="Auto-Default" />
                    <input
                      readOnly
                      value={
                        counterparty === "VANGUARD"
                          ? "Long-Form Bilateral CSA Pool"
                          : "Apex <-> Meridian Master CSA Pool"
                      }
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Threshold / Min Transfer / Rounding" owner="Auto-Default" />
                    <input
                      readOnly
                      value="$0 Threshold / $250,000 MTA / $10,000 Rounding"
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 num text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Initial Margin Regulatory Cap" owner="Auto-Default" />
                    <input
                      readOnly
                      value="$50,000,000 Aggregate Cap ($40,000,000 Early Alert)"
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 num text-slate-700"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Collateral Haircuts &amp; Wrong-Way Risk Guard" owner="Auto-Default" />
                    <input
                      readOnly
                      value="USD 0%, Foreign 8%, UST 0.5–4%; Block NVDA/AAPL & Own Stock"
                      className="w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700"
                    />
                  </div>
                  <div className="min-w-0 md:col-span-2">
                    <FieldLabel label="Settlement Rail Preference" owner="Middle Office" />
                    <select
                      value={eqTerms.settlementRail}
                      onChange={(e) => setEqTerms({ ...eqTerms, settlementRail: e.target.value as any })}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="24/7 Tokenized Cash (PvP)">24/7 Tokenized Cash (Instant PvP)</option>
                      <option value="Fedwire / Bank Wire">Fedwire / Bank Wire</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Guided ISDA Clauses & Examples */}
            {showLegalGuide && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 xl:sticky xl:top-2">
                <div className="border-b border-slate-200 pb-2">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    Error Prevention Guide
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Guided ISDA Legal Clauses &amp; Market Examples
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Auto-filled from your firm&rsquo;s Company Default Profile so traders avoid mis-booking legal terms. Changing any term triggers Middle Office review.
                  </p>
                </div>

                <div className="space-y-2.5 text-xs">
                  {state.guidedClauses.map((gc) => (
                    <div
                      key={gc.clause}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1"
                    >
                      <div className="font-bold text-slate-900">{gc.clause}</div>
                      <div className="text-[11px] font-semibold text-emerald-700">
                        Standard Default: {gc.standardDefault}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        <strong>Example:</strong> {gc.marketExample}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <strong>Purpose:</strong> {gc.operationalPurpose}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Clean Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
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
