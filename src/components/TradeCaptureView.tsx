import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  DEFAULT_EQUITY_OPTION_TERMS,
  DEFAULT_EQUITY_SWAP_TERMS,
  DEFAULT_IRS_TERMS,
  DEFAULT_SWAPTION_TERMS,
} from "../../shared/defaults.ts";
import type {
  AppStateSnapshot,
  CounterpartyId,
  PersonaId,
  PreTradeCheckResult,
  ProductType,
} from "../../shared/types.ts";
import { api, fmtUsd } from "../api.ts";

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
      ? "t-btn-primary"
      : owner === "Middle Office"
      ? "t-alert-indigo border"
      : "t-subtle t-muted border";
  return (
    <div className="flex items-center justify-between gap-2 mb-1">
      <label className="font-semibold t-text text-xs">{label}</label>
      <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold shrink-0 ${pillCls}`}>
        {owner}
      </span>
    </div>
  );
}

export function TradeCaptureView({
  state,
  persona,
  initialProduct,
  onActionDone,
  onError,
  onSwitchPersona,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  initialProduct?: ProductType;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onSwitchPersona?: (p: PersonaId) => void;
}) {
  const isFrontOffice = state.persona.role === "FRONT_OFFICE";
  const actingEntity = state.persona.entity === "ADMIN" ? "APEX" : state.persona.entity;
  const defaultCp: CounterpartyId = actingEntity === "APEX" ? "MERIDIAN" : "APEX";

  const [productType, setProductType] = useState<ProductType>(initialProduct ?? "EQUITY_SWAP");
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
  const [optTerms, setOptTerms] = useState({ ...DEFAULT_EQUITY_OPTION_TERMS });
  const [irsTerms, setIrsTerms] = useState({ ...DEFAULT_IRS_TERMS });
  const [swpTerms, setSwpTerms] = useState({ ...DEFAULT_SWAPTION_TERMS });

  const [preCheck, setPreCheck] = useState<PreTradeCheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCounterparty(actingEntity === "APEX" ? "MERIDIAN" : "APEX");
  }, [actingEntity]);

  const activeTerms =
    productType === "EQUITY_SWAP"
      ? eqTerms
      : productType === "EQUITY_OPTION"
      ? optTerms
      : productType === "IRS"
      ? irsTerms
      : swpTerms;

  const partyA: CounterpartyId = actingEntity === "APEX" ? "APEX" : counterparty;
  const partyB: CounterpartyId = actingEntity === "APEX" ? counterparty : "MERIDIAN";

  useEffect(() => {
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
  }, [persona, actingEntity, partyA, partyB, productType, counterparty, eqTerms, optTerms, irsTerms, swpTerms]);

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
          ? `Saved ${productType} ticket as Draft.`
          : `Submitted ${productType} trade ticket through Pre-Trade Credit & Legal Gate.`
      );
    } catch (e: any) {
      onError(e.message ?? String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const applyPreset = (
    preset: "msft_pass" | "nvda_review" | "nvda_block" | "vanguard_lf" | "deviated_clause"
  ) => {
    setProductType("EQUITY_SWAP");
    if (preset === "msft_pass") {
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
    } else if (preset === "nvda_review") {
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
    } else if (preset === "nvda_block") {
      setCounterparty(defaultCp);
      setEqTerms({ ...DEFAULT_EQUITY_SWAP_TERMS });
    } else if (preset === "vanguard_lf") {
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
    } else if (preset === "deviated_clause") {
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

  const myDefault = state.companyDefaults.find((d) => d.productType === productType);
  const devFields = new Set((preCheck?.deviations ?? []).map((d) => d.field));

  const eqNotional = eqTerms.initialShares * eqTerms.initialPrice;
  const eqDailyFinancing =
    (eqNotional * (eqTerms.allInFinancingRatePct / 100)) /
    (eqTerms.dayCount === "Actual/365" ? 365 : 360);

  return (
    <div className="space-y-4">
      {!isFrontOffice && (
        <div className="rounded-md t-alert-amber border px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              <strong>Preview Mode ({state.persona.roleLabel}):</strong> Only a Front Office Trading Desk can submit new contracts.
            </span>
          </span>
          {onSwitchPersona && (
            <button
              type="button"
              onClick={() => onSwitchPersona("apex_fo")}
              className="px-3 py-1 rounded t-btn-primary font-bold cursor-pointer"
            >
              Switch to Apex Trading to Submit &rarr;
            </button>
          )}
        </div>
      )}

      {/* Product Selector + Quick Scenarios + Clause Guide toggle */}
      <div className="t-surface border p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["EQUITY_SWAP", "Equity Swap"],
              ["EQUITY_OPTION", "Vanilla Equity Option"],
              ["IRS", "Interest Rate Swap"],
              ["SWAPTION", "Interest Rate Swaption"],
            ] as Array<[ProductType, string]>
          ).map(([pt, label]) => (
            <button
              key={pt}
              type="button"
              onClick={() => setProductType(pt)}
              className={`px-3 py-1.5 rounded text-xs font-semibold border transition cursor-pointer ${
                productType === pt ? "t-btn-primary border-transparent font-bold" : "t-btn-secondary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {productType === "EQUITY_SWAP" && (
            <>
              <span className="font-bold t-muted flex items-center gap-1 mr-1">
                <SlidersHorizontal className="w-3 h-3" /> Example Templates:
              </span>
              <button type="button" onClick={() => applyPreset("msft_pass")} className="px-2 py-1 rounded border t-btn-secondary font-medium cursor-pointer">
                MSFT $20M Pass
              </button>
              <button type="button" onClick={() => applyPreset("nvda_review")} className="px-2 py-1 rounded border t-btn-secondary font-medium cursor-pointer">
                NVDA +$10M Review
              </button>
              <button type="button" onClick={() => applyPreset("nvda_block")} className="px-2 py-1 rounded border t-btn-secondary font-medium cursor-pointer">
                NVDA +$25M Block
              </button>
              <button type="button" onClick={() => applyPreset("vanguard_lf")} className="px-2 py-1 rounded border t-btn-secondary font-medium cursor-pointer">
                Vanguard Long-Form
              </button>
              <button type="button" onClick={() => applyPreset("deviated_clause")} className="px-2 py-1 rounded border t-btn-secondary font-medium cursor-pointer">
                Deviation
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowLegalGuide((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border t-btn-secondary font-semibold cursor-pointer ml-1"
          >
            <BookOpen className="w-3 h-3" />
            {showLegalGuide ? "Hide Clauses" : "Guided Clauses"}
          </button>
        </div>
      </div>

      {/* Live Pre-Trade Credit & Legal Gate Banner */}
      {preCheck && (
        <div className="t-surface border shadow-xs p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-b t-border pb-3 items-center">
            <div className="flex items-center gap-2.5">
              {preCheck.creditStatus === "Pass" && <ShieldCheck className="w-6 h-6 text-emerald-500 shrink-0" />}
              {preCheck.creditStatus === "Review Required" && <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />}
              {preCheck.creditStatus === "Blocked" && <ShieldAlert className="w-6 h-6 text-rose-500 shrink-0" />}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
                  Private Pre-Trade Credit Gate (Hidden from Counterparty)
                </div>
                <div className="text-sm font-bold t-text">
                  Status: {preCheck.creditStatus}
                </div>
              </div>
            </div>

            <div className="md:text-right">
              <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
                Detected Legal Confirmation Mode
              </div>
              <div className="text-xs font-bold t-heading">
                {preCheck.legalMode} &bull; {preCheck.legalReference}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div className="t-subtle rounded p-2.5 border">
              <div className="text-[11px] t-muted">Trade Notional</div>
              <div className="font-bold num t-text">{fmtUsd(preCheck.newTradeNotional)}</div>
            </div>
            <div className="t-subtle rounded p-2.5 border">
              <div className="text-[11px] t-muted">Single-Stock / Cap</div>
              <div className="font-bold num t-text">
                {fmtUsd(preCheck.singleStockExposureAfter)} / {fmtUsd(preCheck.singleStockLimit)}
              </div>
            </div>
            <div className="t-subtle rounded p-2.5 border">
              <div className="text-[11px] t-muted">Counterparty / Cap</div>
              <div className="font-bold num t-text">
                {fmtUsd(preCheck.counterpartyExposureAfter)} / {fmtUsd(preCheck.counterpartyLimit)}
              </div>
            </div>
            <div className="t-subtle rounded p-2.5 border">
              <div className="text-[11px] t-muted">Projected Portfolio IM</div>
              <div className="font-bold num t-text">
                {fmtUsd(preCheck.projectedPortfolioIm)} / $50M
              </div>
            </div>
            <div className="t-subtle rounded p-2.5 border">
              <div className="text-[11px] t-muted">Daily Financing / Fee</div>
              <div className="font-bold num t-text">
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

          <div className="text-xs space-y-1.5">
            {preCheck.reasons.map((r, i) => (
              <div key={i} className="flex items-start gap-1.5 t-muted">
                <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>{r}</span>
              </div>
            ))}
            {preCheck.deviations.length > 0 && (
              <div className="rounded t-alert-amber border p-2.5 font-medium">
                <strong>Policy Deviations Flagged ({preCheck.deviations.length}):</strong>{" "}
                {preCheck.deviations
                  .map((d) => `${d.label} (${d.submittedValue} vs Default ${d.standardDefault})`)
                  .join(" • ")}. Requires Legal / Middle Office sign-off before Affirmation.
              </div>
            )}
          </div>
        </div>
      )}

      <div className={`grid gap-4 ${showLegalGuide ? "xl:grid-cols-3" : "grid-cols-1"}`}>
        <div className={showLegalGuide ? "xl:col-span-2 space-y-4" : "space-y-4"}>
          <div className="t-surface border shadow-xs p-5 space-y-5">
            {/* SECTION A: COUNTERPARTIES, CREDIT GATE & LEGAL STANDING */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                A. Counterparties, Credit Gate &amp; Legal Standing
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="min-w-0">
                  <FieldLabel label="Counterparty A / Dealer" owner="Trader Input" />
                  <input
                    readOnly
                    value={`${actingEntity === "APEX" ? "Apex Bank N.A." : "Meridian Fund"} (${actingEntity})`}
                    className="w-full min-w-0 rounded border t-input px-3 py-2 font-semibold"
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
                    className="w-full min-w-0 rounded border t-input px-3 py-2 font-medium"
                  >
                    {actingEntity === "APEX" ? (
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
                    className="w-full min-w-0 rounded border t-input px-3 py-2 font-semibold"
                  />
                </div>

                <div className="min-w-0">
                  <FieldLabel label="Legal Confirmation Mode" owner="Auto-Default" />
                  <input
                    readOnly
                    value={`${preCheck?.legalMode ?? "Short-Form"} (${preCheck?.legalReference ?? "ISDA 2002 + CSA LIVE"})`}
                    className="w-full min-w-0 rounded border t-input px-3 py-2"
                  />
                </div>

                <div className="min-w-0">
                  <FieldLabel label="Company Default Profile" owner="Auto-Default" />
                  <input
                    readOnly
                    value={myDefault?.profileName ?? "Firm Standard Profile"}
                    className="w-full min-w-0 rounded border t-input px-3 py-2"
                  />
                </div>

                <div className="min-w-0">
                  <FieldLabel label="Fund / Sub-Account Allocation" owner="Middle Office" />
                  <input
                    value={
                      productType === "EQUITY_SWAP"
                        ? eqTerms.fundSleeveAllocation
                        : productType === "EQUITY_OPTION"
                        ? optTerms.fundSleeveAllocation
                        : productType === "IRS"
                        ? irsTerms.fundSleeveAllocation
                        : swpTerms.fundSleeveAllocation
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (productType === "EQUITY_SWAP") setEqTerms({ ...eqTerms, fundSleeveAllocation: val });
                      else if (productType === "EQUITY_OPTION") setOptTerms({ ...optTerms, fundSleeveAllocation: val });
                      else if (productType === "IRS") setIrsTerms({ ...irsTerms, fundSleeveAllocation: val });
                      else setSwpTerms({ ...swpTerms, fundSleeveAllocation: val });
                    }}
                    className="w-full min-w-0 rounded border t-input px-3 py-2"
                  />
                </div>
              </div>
            </div>

            {/* ===================== PRODUCT 1: EQUITY SWAP FULL TERM SHEET ===================== */}
            {productType === "EQUITY_SWAP" && (
              <>
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                    B. Equity Performance Leg
                  </h3>

                  <div className="text-xs">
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
                        className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                          eqTerms.equityPayer === "APEX" ? "t-btn-primary border-transparent shadow-xs" : "t-btn-secondary"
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
                        className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                          eqTerms.equityPayer !== "APEX" ? "t-btn-primary border-transparent shadow-xs" : "t-btn-secondary"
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

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    <div className="min-w-0">
                      <FieldLabel label="Underlying Stock &amp; Exchange" owner="Trader Input" />
                      <select
                        value={eqTerms.ticker}
                        onChange={(e) => setEqTerms({ ...eqTerms, ticker: e.target.value })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                      />
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Initial Price Valuation Method" owner="Trader Input" />
                      <select
                        value={eqTerms.valuationMethod}
                        onChange={(e) => setEqTerms({ ...eqTerms, valuationMethod: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num font-bold"
                      />
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Settlement Currency" owner="Trader Input" />
                      <select
                        value={eqTerms.currency}
                        onChange={(e) => setEqTerms({ ...eqTerms, currency: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="USD">USD — US Dollar</option>
                        <option value="EUR">EUR — Euro</option>
                        <option value="GBP">GBP — British Pound</option>
                        <option value="JPY">JPY — Japanese Yen</option>
                      </select>
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Effective Date &amp; Maturity Tenor" owner="Trader Input" />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          readOnly
                          value={`Day ${eqTerms.effectiveDay} (Start)`}
                          className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                        />
                        <select
                          value={eqTerms.maturityDays}
                          onChange={(e) => setEqTerms({ ...eqTerms, maturityDays: Number(e.target.value) })}
                          className="w-full min-w-0 rounded border t-input px-2.5 py-2"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="T+2 New York Business Days">T+2 New York Business Days</option>
                        <option value="T+1 Business Day">T+1 Business Day</option>
                      </select>
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Partial Early Unwind Allowed" owner="Auto-Default" />
                      <select
                        value={eqTerms.partialEarlyUnwindAllowed ? "yes" : "no"}
                        onChange={(e) => setEqTerms({ ...eqTerms, partialEarlyUnwindAllowed: e.target.value === "yes" })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="yes">Yes (With Bilateral Exit Price Approval)</option>
                        <option value="no">No (Held to Scheduled Reset)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                    C. Dividends &amp; Guided Corporate Action Clauses
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    <div className={`min-w-0 ${devFields.has("netDividendPct") ? "p-2 rounded t-alert-amber border" : ""}`}>
                      <FieldLabel label="Net Dividend Pass-Through (%)" owner="Trader Input" />
                      <input
                        type="number"
                        step="0.5"
                        value={eqTerms.netDividendPct}
                        onChange={(e) => setEqTerms({ ...eqTerms, netDividendPct: Number(e.target.value) || 0 })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num"
                      />
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Dividend Payment Timing" owner="Auto-Default" />
                      <select
                        value={eqTerms.dividendPaymentTiming}
                        onChange={(e) => setEqTerms({ ...eqTerms, dividendPaymentTiming: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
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
                        onChange={(e) => setEqTerms({ ...eqTerms, specialDividendsRule: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="Pass Through at 85% Cash">Pass Through at 85% Cash</option>
                        <option value="Adjust Reference Price">Adjust Reference Price Baseline</option>
                      </select>
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Stock Split / Bonus Issue Rule" owner="Auto-Default" />
                      <input readOnly value={eqTerms.stockSplitRule} className="w-full min-w-0 rounded border t-input px-3 py-2" />
                    </div>

                    <div className={`min-w-0 ${devFields.has("calculationAgent") ? "p-2 rounded t-alert-amber border" : ""}`}>
                      <FieldLabel label="Calculation Agent" owner="Auto-Default" />
                      <select
                        value={eqTerms.calculationAgent}
                        onChange={(e) => setEqTerms({ ...eqTerms, calculationAgent: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="Apex Bank">Apex Bank (Dispute Tolerance Active)</option>
                        <option value="Joint Calculation Agent">Joint Calculation Agent</option>
                        <option value="Market Standard">Market Standard</option>
                      </select>
                    </div>

                    <div className={`min-w-0 ${devFields.has("mergerEvent") ? "p-2 rounded t-alert-amber border" : ""}`}>
                      <FieldLabel label="Merger / Acquisition Event" owner="Auto-Default" />
                      <select
                        value={eqTerms.mergerEvent}
                        onChange={(e) => setEqTerms({ ...eqTerms, mergerEvent: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="Calculation Agent Adjustment first">Calculation Agent Adjustment first</option>
                        <option value="Modified Adjustment">Modified Adjustment</option>
                        <option value="Cancellation & Payment">Cancellation &amp; Payment</option>
                      </select>
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Tender Offer / Delisting" owner="Auto-Default" />
                      <input readOnly value={eqTerms.tenderOfferDelisting} className="w-full min-w-0 rounded border t-input px-3 py-2" />
                    </div>

                    <div className={`min-w-0 ${devFields.has("hedgingDisruption") ? "p-2 rounded t-alert-amber border" : ""}`}>
                      <FieldLabel label="Hedging Disruption / Market Disruption Fallback" owner="Auto-Default" />
                      <select
                        value={eqTerms.hedgingDisruption}
                        onChange={(e) => setEqTerms({ ...eqTerms, hedgingDisruption: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="Notice Required; 8-Day Close Carry">Notice Required; 8-Day Close Carry</option>
                        <option value="Mutual Mid-Market Close-Out">Mutual Mid-Market Close-Out</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                    D. Financing Interest Leg &amp; Trading-Day Conventions
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    <div className="min-w-0">
                      <FieldLabel label="Financing Payer / Receiver (Opposite Equity Leg)" owner="Auto-Default" />
                      <input
                        readOnly
                        value={`${eqTerms.equityReceiver} Pays Financing / ${eqTerms.equityPayer} Receives`}
                        className="w-full min-w-0 rounded border t-input px-3 py-2 font-semibold"
                      />
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="Benchmark Reference Rate" owner="Trader Input" />
                      <select
                        value={eqTerms.benchmarkRate}
                        onChange={(e) => setEqTerms({ ...eqTerms, benchmarkRate: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num"
                      />
                    </div>

                    <div className="min-w-0">
                      <FieldLabel label="All-In Starting Financing Rate" owner="Auto-Default" />
                      <input
                        readOnly
                        value={`${eqTerms.allInFinancingRatePct.toFixed(2)}% p.a. (${eqTerms.benchmarkBasePct.toFixed(2)}% + ${(eqTerms.financingSpreadBps / 100).toFixed(2)}%)`}
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num font-bold"
                      />
                    </div>

                    <div className={`min-w-0 ${devFields.has("dayCount") ? "p-2 rounded t-alert-amber border" : ""}`}>
                      <FieldLabel label="Day-Count Convention" owner="Auto-Default" />
                      <select
                        value={eqTerms.dayCount}
                        onChange={(e) => setEqTerms({ ...eqTerms, dayCount: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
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
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      />
                    </div>

                    <div className="min-w-0 md:col-span-2">
                      <FieldLabel label="Business Day Roll &amp; Holiday Calendars" owner="Auto-Default" />
                      <input
                        readOnly
                        value="Modified Following • USNY Primary Exchange & New York Bank Holidays"
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                    E. Portfolio Margin Link, Collateral &amp; Settlement Rules
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                    <div className="min-w-0">
                      <FieldLabel label="CSA Netting Pool Link" owner="Auto-Default" />
                      <input
                        readOnly
                        value={counterparty === "VANGUARD" ? "Long-Form Bilateral CSA Pool" : "Apex <-> Meridian Master CSA Pool"}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      />
                    </div>
                    <div className="min-w-0">
                      <FieldLabel label="Threshold / Min Transfer / Rounding" owner="Auto-Default" />
                      <input
                        readOnly
                        value="$0 Threshold / $250,000 MTA / $10,000 Rounding"
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num"
                      />
                    </div>
                    <div className="min-w-0">
                      <FieldLabel label="Initial Margin Regulatory Cap" owner="Auto-Default" />
                      <input
                        readOnly
                        value="$50,000,000 Aggregate Cap ($40,000,000 Early Alert)"
                        className="w-full min-w-0 rounded border t-input px-3 py-2 num"
                      />
                    </div>
                    <div className="min-w-0">
                      <FieldLabel label="Collateral Haircuts &amp; Wrong-Way Risk Guard" owner="Auto-Default" />
                      <input
                        readOnly
                        value="USD 0%, Foreign 8%, UST 0.5–4%; Block NVDA/AAPL & Own Stock"
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      />
                    </div>
                    <div className="min-w-0 md:col-span-2">
                      <FieldLabel label="Settlement Rail Preference" owner="Middle Office" />
                      <select
                        value={eqTerms.settlementRail}
                        onChange={(e) => setEqTerms({ ...eqTerms, settlementRail: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-3 py-2"
                      >
                        <option value="24/7 Tokenized Cash (PvP)">24/7 Tokenized Cash (Instant PvP)</option>
                        <option value="Fedwire / Bank Wire">Fedwire / Bank Wire</option>
                      </select>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ===================== PRODUCT 2: VANILLA EQUITY OPTION ===================== */}
            {productType === "EQUITY_OPTION" && (
              <div className="space-y-4 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                  B–E. Vanilla Equity Option Full Specifications, Fee Gate &amp; One-Way Margin
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="Underlying Stock &amp; Exchange" owner="Trader Input" />
                    <input
                      value={`${optTerms.ticker} (${optTerms.exchange})`}
                      onChange={(e) => setOptTerms({ ...optTerms, ticker: e.target.value.split(" ")[0].toUpperCase() })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Option Type &amp; Exercise Style" owner="Trader Input" />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={optTerms.optionType}
                        onChange={(e) => setOptTerms({ ...optTerms, optionType: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                      >
                        <option value="Call">Call Option</option>
                        <option value="Put">Put Option</option>
                      </select>
                      <select
                        value={optTerms.exerciseStyle}
                        onChange={(e) => setOptTerms({ ...optTerms, exerciseStyle: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                      >
                        <option value="European">European</option>
                        <option value="American">American</option>
                      </select>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Number of Shares (Contracts)" owner="Trader Input" />
                    <input
                      type="number"
                      value={optTerms.shares}
                      onChange={(e) => {
                        const sh = Number(e.target.value) || 0;
                        setOptTerms({ ...optTerms, shares: sh, strikeNotional: sh * optTerms.strikePrice, totalUpfrontFee: sh * optTerms.feePerShare });
                      }}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Strike Price (K) &amp; Ref Spot (S0)" owner="Trader Input" />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        value={optTerms.strikePrice}
                        onChange={(e) => {
                          const k = Number(e.target.value) || 0;
                          setOptTerms({ ...optTerms, strikePrice: k, strikeNotional: optTerms.shares * k });
                        }}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2 num"
                        title="Strike Price"
                      />
                      <input
                        type="number"
                        value={optTerms.referenceSpotPrice}
                        onChange={(e) => setOptTerms({ ...optTerms, referenceSpotPrice: Number(e.target.value) || 0 })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2 num"
                        title="Spot Reference"
                      />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Strike Notional Exposure" owner="Auto-Default" />
                    <input readOnly value={fmtUsd(optTerms.shares * optTerms.strikePrice)} className="w-full min-w-0 rounded border t-input px-3 py-2 num font-bold" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Expiration Date &amp; Valuation Time" owner="Auto-Default" />
                    <input readOnly value={`Day ${optTerms.maturityDays} • ${optTerms.expirationValuationTime}`} className="w-full min-w-0 rounded border t-input px-3 py-2" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Upfront Option Fee Per Share ($)" owner="Trader Input" />
                    <input
                      type="number"
                      step="0.01"
                      value={optTerms.feePerShare}
                      onChange={(e) => {
                        const fee = Number(e.target.value) || 0;
                        setOptTerms({ ...optTerms, feePerShare: fee, totalUpfrontFee: optTerms.shares * fee });
                      }}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Total Upfront Fee &amp; Day-2 Gate" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${fmtUsd(optTerms.shares * optTerms.feePerShare)} Due Day ${optTerms.feeValueDay} (Activation Gate)`}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-bold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Settlement Method &amp; Auto-Exercise" owner="Trader Input" />
                    <select
                      value={optTerms.settlementMethod}
                      onChange={(e) => setOptTerms({ ...optTerms, settlementMethod: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="Cash Settlement">Cash Settlement (Auto-Exercise &gt; $0.01 ITM • T+2)</option>
                      <option value="Physical Delivery">Physical Share Delivery (T+2)</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Stock Split Adjustment Rule" owner="Auto-Default" />
                    <input readOnly value="Strike / Ratio & Shares x Ratio ($0 Cash)" className="w-full min-w-0 rounded border t-input px-3 py-2" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Margin Directionality Rule" owner="Auto-Default" />
                    <input readOnly value="Strict One-Way Seller Only (Paid-in-Full Buyer = $0)" className="w-full min-w-0 rounded border t-input px-3 py-2 font-semibold" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Settlement Rail Preference" owner="Middle Office" />
                    <select
                      value={optTerms.settlementRail}
                      onChange={(e) => setOptTerms({ ...optTerms, settlementRail: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="24/7 Tokenized Cash (PvP)">24/7 Tokenized Cash (Instant PvP)</option>
                      <option value="Fedwire / Bank Wire">Fedwire / Bank Wire</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* ===================== PRODUCT 3: INTEREST RATE SWAP ===================== */}
            {productType === "IRS" && (
              <div className="space-y-4 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                  B–E. Interest Rate Swap — Fixed/Floating Conventions, Clearing &amp; Netting
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="Reference Notional Amount ($)" owner="Trader Input" />
                    <input
                      type="number"
                      value={irsTerms.notional}
                      onChange={(e) => setIrsTerms({ ...irsTerms, notional: Number(e.target.value) || 0 })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Principal Exchange &amp; Upfront Fee" owner="Auto-Default" />
                    <input readOnly value="No Principal Exchange ($0 Exchanged) • Par Swap ($0 Fee)" className="w-full min-w-0 rounded border t-input px-3 py-2" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Effective Date &amp; Tenor" owner="Trader Input" />
                    <select
                      value={irsTerms.maturityYears}
                      onChange={(e) => setIrsTerms({ ...irsTerms, maturityYears: Number(e.target.value) })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value={2}>Spot T+2 -&gt; 2-Year Maturity</option>
                      <option value={5}>Spot T+2 -&gt; 5-Year Maturity</option>
                      <option value={10}>Spot T+2 -&gt; 10-Year Maturity</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Clearing Destination Election" owner="Trader Input" />
                    <select
                      value={irsTerms.clearingDestination}
                      onChange={(e) => setIrsTerms({ ...irsTerms, clearingDestination: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="Direct (Bilateral CSA)">Keep Direct (Bilateral CSA)</option>
                      <option value="LCH SwapClear">LCH SwapClear (Atomic Novation Eligible)</option>
                      <option value="CME Clearing">CME Clearing</option>
                      <option value="Eurex">Eurex Clearing</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Locked Fixed Rate (%)" owner="Trader Input" />
                    <input
                      type="number"
                      step="0.01"
                      value={irsTerms.fixedRatePct}
                      onChange={(e) => setIrsTerms({ ...irsTerms, fixedRatePct: Number(e.target.value) || 0 })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Fixed Payment Freq &amp; Day Count" owner="Auto-Default" />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={irsTerms.fixedFrequency}
                        onChange={(e) => setIrsTerms({ ...irsTerms, fixedFrequency: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                      >
                        <option value="Annual">Annual</option>
                        <option value="Semi-Annual">Semi-Annual</option>
                        <option value="Quarterly">Quarterly</option>
                      </select>
                      <select
                        value={irsTerms.fixedDayCount}
                        onChange={(e) => setIrsTerms({ ...irsTerms, fixedDayCount: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                      >
                        <option value="Actual/360">Actual / 360</option>
                        <option value="30/360">30 / 360</option>
                      </select>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Floating Rate Benchmark" owner="Trader Input" />
                    <select
                      value={irsTerms.floatingBenchmark}
                      onChange={(e) => setIrsTerms({ ...irsTerms, floatingBenchmark: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="USD SOFR Overnight">USD SOFR Overnight Index</option>
                      <option value="EUR ESTR">EUR ESTR</option>
                      <option value="GBP SONIA">GBP SONIA</option>
                      <option value="JPY TONA">JPY TONA</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Floating Compounding &amp; Rate Fixing Source" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${irsTerms.floatingCompounding} • NY Fed 8:00 AM ET`}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Business Day Roll &amp; Holiday Calendars" owner="Auto-Default" />
                    <input readOnly value={irsTerms.businessDayRoll} className="w-full min-w-0 rounded border t-input px-3 py-2" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Same-Date Coupon Netting &amp; Overnight Interest" owner="Auto-Default" />
                    <input readOnly value="Single Net Coupon • 2-Way CSA VM + 4.70% Overnight Interest" className="w-full min-w-0 rounded border t-input px-3 py-2" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Portfolio Compression Eligibility" owner="Trader Input" />
                    <select
                      value={irsTerms.compressionEligible ? "yes" : "no"}
                      onChange={(e) => setIrsTerms({ ...irsTerms, compressionEligible: e.target.value === "yes" })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="yes">Enabled (Multilateral Tear-Up • $1k DV01 Tolerance)</option>
                      <option value="no">Excluded from Compression</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Settlement Rail Preference" owner="Middle Office" />
                    <select
                      value={irsTerms.settlementRail}
                      onChange={(e) => setIrsTerms({ ...irsTerms, settlementRail: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="24/7 Tokenized Cash (PvP)">Tokenized Cash or LCH SwapClear</option>
                      <option value="Fedwire / Bank Wire">Fedwire / Bank Wire</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* ===================== PRODUCT 4: INTEREST RATE SWAPTION ===================== */}
            {productType === "SWAPTION" && (
              <div className="space-y-4 text-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider t-heading border-b t-border pb-1.5">
                  B–E. Interest Rate Swaption — 11:00 AM Cutoff, Pre-Locked 5Y Swap &amp; 3-Way Outcomes
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="min-w-0">
                    <FieldLabel label="Swaption Type &amp; Exercise Style" owner="Trader Input" />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={swpTerms.swaptionType}
                        onChange={(e) => setSwpTerms({ ...swpTerms, swaptionType: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                      >
                        <option value="Payer">Payer Swaption</option>
                        <option value="Receiver">Receiver Swaption</option>
                      </select>
                      <select
                        value={swpTerms.exerciseStyle}
                        onChange={(e) => setSwpTerms({ ...swpTerms, exerciseStyle: e.target.value as any })}
                        className="w-full min-w-0 rounded border t-input px-2.5 py-2"
                      >
                        <option value="European">European (1Y x 5Y)</option>
                        <option value="Bermudan">Bermudan</option>
                      </select>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Reference Notional Size ($)" owner="Trader Input" />
                    <input
                      type="number"
                      value={swpTerms.notional}
                      onChange={(e) => {
                        const n = Number(e.target.value) || 0;
                        setSwpTerms({ ...swpTerms, notional: n, totalUpfrontFee: (n * swpTerms.feeBps) / 10000 });
                      }}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Protected Strike Swap Rate (%)" owner="Trader Input" />
                    <input
                      type="number"
                      step="0.01"
                      value={swpTerms.strikeRatePct}
                      onChange={(e) => setSwpTerms({ ...swpTerms, strikeRatePct: Number(e.target.value) || 0 })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Expiration Date &amp; Hard ISDA Cutoff Clock" owner="Auto-Default" />
                    <input readOnly value={`Day ${swpTerms.expiryDay} (End of 1Y) • ${swpTerms.cutoffClock}`} className="w-full min-w-0 rounded border t-input px-3 py-2" />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Upfront Option Fee (bps)" owner="Trader Input" />
                    <input
                      type="number"
                      value={swpTerms.feeBps}
                      onChange={(e) => {
                        const bps = Number(e.target.value) || 0;
                        setSwpTerms({ ...swpTerms, feeBps: bps, totalUpfrontFee: (swpTerms.notional * bps) / 10000 });
                      }}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-semibold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Total Fee Cash Due &amp; T+2 Gate" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${fmtUsd((swpTerms.notional * swpTerms.feeBps) / 10000)} Due Day ${swpTerms.feeValueDay} (Activation Gate)`}
                      className="w-full min-w-0 rounded border t-input px-3 py-2 num font-bold"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Settlement Style at Expiry" owner="Trader Input" />
                    <select
                      value={swpTerms.settlementStyle}
                      onChange={(e) => setSwpTerms({ ...swpTerms, settlementStyle: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="Physical (Spawn Live 5Y Swap)">Physical (Spawn Live 5Y Swap &amp; Roll to 2-Way VM)</option>
                      <option value="Cash-Settled">Cash-Settled Cleared Swap Value</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Clearing Target Upon Physical Exercise" owner="Trader Input" />
                    <select
                      value={swpTerms.underlyingClearingTarget}
                      onChange={(e) => setSwpTerms({ ...swpTerms, underlyingClearingTarget: e.target.value as any })}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    >
                      <option value="Direct under Bilateral CSA">Direct under Bilateral CSA</option>
                      <option value="LCH SwapClear">Pre-Staged for LCH SwapClear</option>
                      <option value="CME Clearing">Pre-Staged for CME Clearing</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Pre-Locked 5Y Swap Fixed &amp; Floating Conventions" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`${swpTerms.strikeRatePct.toFixed(2)}% Fixed vs Daily SOFR • Annual • Actual/360 • USNY/GBLO`}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    />
                  </div>
                  <div className="min-w-0">
                    <FieldLabel label="Pre-Expiry Margin &amp; Annuity Factor" owner="Auto-Default" />
                    <input
                      readOnly
                      value={`Strict One-Way Seller Only (Buyer $0) • Annuity Factor: ${swpTerms.annuityFactor}`}
                      className="w-full min-w-0 rounded border t-input px-3 py-2"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t t-border">
              <button
                type="button"
                disabled={!isFrontOffice || submitting}
                onClick={() => handleBook(true)}
                className="px-4 py-2 rounded border t-btn-secondary text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={!isFrontOffice || submitting || preCheck?.creditStatus === "Blocked"}
                onClick={() => handleBook(false)}
                className="px-5 py-2 rounded t-btn-primary text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                Submit Trade Through Credit Gate
              </button>
            </div>
          </div>
        </div>

        {/* Guided Legal Clauses Panel */}
        {showLegalGuide && (
          <div className="t-surface border shadow-xs p-4 space-y-3 h-fit">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider t-heading">
                Guided Legal Clauses &amp; Market Examples
              </h3>
              <p className="text-[11px] t-muted mt-0.5">
                Standard market wording displayed inline to minimize errors.
              </p>
            </div>
            <div className="space-y-2.5">
              {state.guidedClauses.map((c) => (
                <div key={c.clause} className="rounded border t-subtle p-2.5 text-xs space-y-1">
                  <div className="font-bold t-text">{c.clause}</div>
                  <div className="t-muted leading-snug">{c.operationalPurpose}</div>
                  <div className="text-[11px] font-medium t-text t-surface rounded px-2 py-1.5 border">
                    {c.marketExample}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
