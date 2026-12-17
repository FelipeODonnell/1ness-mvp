import { CheckCircle2, FileText, GitCommitHorizontal, Printer, Scale, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  AppStateSnapshot,
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  SwaptionTerms,
  TradeRecord,
} from "../../shared/types.ts";
import { fmtUsd } from "../api.ts";
import { StatusBadge } from "./StatusBadge.tsx";

type ModalTab = "termsheet" | "isda" | "audit";
type OwnerTag = "Trader Input" | "Auto-Default" | "Middle Office";

interface TermRow {
  section: string;
  field: string;
  owner: OwnerTag;
  value: string;
}

function buildTermRows(trade: TradeRecord): TermRow[] {
  const baseA: TermRow[] = [
    { section: "A. Counterparties & Standing", field: "Trade ID & Product", owner: "Auto-Default", value: `${trade.id} • ${trade.productType.replace("_", " ")}` },
    { section: "A. Counterparties & Standing", field: "Party A / Initiating Firm", owner: "Trader Input", value: trade.partyA },
    { section: "A. Counterparties & Standing", field: "Party B / Counterparty", owner: "Trader Input", value: trade.partyB },
    { section: "A. Counterparties & Standing", field: "Pre-Trade Credit Status", owner: "Auto-Default", value: trade.initiatorEntity === trade.partyA || trade.creditReason ? `${trade.creditStatus} (Internal Line Verified)` : `Ready: ${String(trade.counterpartyCreditReady)}` },
    { section: "A. Counterparties & Standing", field: "Legal Confirmation Mode", owner: "Auto-Default", value: `${trade.legalMode} — ${trade.legalReference}` },
    { section: "A. Counterparties & Standing", field: "Company Default Profile", owner: "Auto-Default", value: trade.companyDefaultProfile },
    { section: "A. Counterparties & Standing", field: "Affirmed Status & Date", owner: "Middle Office", value: trade.affirmedDay !== undefined ? `Affirmed Day ${trade.affirmedDay} by ${trade.affirmedBy}` : "Awaiting Middle Office Affirmation" },
  ];

  if (trade.productType === "EQUITY_SWAP") {
    const s = trade.terms as EquitySwapTerms;
    return [
      ...baseA,
      { section: "A. Counterparties & Standing", field: "Fund / Sub-Account Sleeve", owner: "Middle Office", value: s.fundSleeveAllocation },
      { section: "B. Equity Performance Leg", field: "Underlying Stock & Exchange", owner: "Trader Input", value: `${s.ticker} (${s.exchange})` },
      { section: "B. Equity Performance Leg", field: "Direction (Payer vs Receiver)", owner: "Trader Input", value: `${s.equityPayer} Pays Equity / ${s.equityReceiver} Receives Equity` },
      { section: "B. Equity Performance Leg", field: "Initial -> Current Open Shares", owner: "Trader Input", value: `${s.initialShares.toLocaleString()} initial -> ${s.openShares.toLocaleString()} open` },
      { section: "B. Equity Performance Leg", field: "Initial / Active Reference Price", owner: "Trader Input", value: `$${s.initialPrice.toFixed(2)} initial -> $${s.referencePrice.toFixed(2)} baseline (${s.valuationMethod})` },
      { section: "B. Equity Performance Leg", field: "Initial / Current Open Notional", owner: "Auto-Default", value: `${fmtUsd(s.initialNotional)} initial -> ${fmtUsd(s.openNotional)} active (${s.currency})` },
      { section: "B. Equity Performance Leg", field: "Effective Day -> Scheduled Maturity", owner: "Trader Input", value: `Day ${s.effectiveDay} -> Day ${s.maturityDays}` },
      { section: "B. Equity Performance Leg", field: "Return Valuation & Reset Schedule", owner: "Trader Input", value: `${s.resetSchedule} Resets (Last Reset Day ${s.currentResetStartDay})` },
      { section: "B. Equity Performance Leg", field: "Cash Settlement Lag", owner: "Auto-Default", value: s.cashSettlementLag },
      { section: "B. Equity Performance Leg", field: "Partial Early Unwind Allowed", owner: "Auto-Default", value: s.partialEarlyUnwindAllowed ? "Yes (Bilateral Exit Price Approval)" : "No" },
      { section: "C. Dividends & Corp Actions", field: "Net Dividend Pass-Through (%)", owner: "Trader Input", value: `${s.netDividendPct}% net (${s.dividendPaymentTiming})` },
      { section: "C. Dividends & Corp Actions", field: "Special / Extraordinary Dividends", owner: "Auto-Default", value: s.specialDividendsRule },
      { section: "C. Dividends & Corp Actions", field: "Stock Split / Bonus Issue Rule", owner: "Auto-Default", value: s.stockSplitRule },
      { section: "C. Dividends & Corp Actions", field: "Calculation Agent", owner: "Auto-Default", value: s.calculationAgent },
      { section: "C. Dividends & Corp Actions", field: "Merger / Acquisition Event", owner: "Auto-Default", value: s.mergerEvent },
      { section: "C. Dividends & Corp Actions", field: "Tender Offer / Delisting", owner: "Auto-Default", value: s.tenderOfferDelisting },
      { section: "C. Dividends & Corp Actions", field: "Hedging & Market Disruption", owner: "Auto-Default", value: s.hedgingDisruption },
      { section: "D. Financing & Conventions", field: "Financing Payer / Receiver", owner: "Auto-Default", value: `${s.equityReceiver} Pays / ${s.equityPayer} Receives` },
      { section: "D. Financing & Conventions", field: "Benchmark & Financing Spread", owner: "Trader Input", value: `${s.benchmarkRate} (${s.benchmarkBasePct.toFixed(2)}%) + ${s.financingSpreadBps} bps = ${s.allInFinancingRatePct.toFixed(2)}% p.a.` },
      { section: "D. Financing & Conventions", field: "Day-Count & Piecewise Cutoff", owner: "Auto-Default", value: `${s.dayCount} • Piecewise Accrual (${s.completedSegmentsInPeriod.length} locked mid-period segment(s))` },
      { section: "D. Financing & Conventions", field: "Business Day Roll & Holidays", owner: "Auto-Default", value: s.businessDayRoll },
      { section: "E. CSA Margin & Settlement", field: "CSA Netting Pool & Terms", owner: "Auto-Default", value: `${trade.csaId} ($0 Threshold / $250k MTA / $10k Rounding)` },
      { section: "E. CSA Margin & Settlement", field: "Portfolio IM Cap & WWR Guard", owner: "Auto-Default", value: "$50M Regulatory Cap ($40M Alert); Block Underlying & Own Equity" },
      { section: "E. CSA Margin & Settlement", field: "Settlement Rail Preference", owner: "Middle Office", value: s.settlementRail },
    ];
  }

  if (trade.productType === "EQUITY_OPTION") {
    const o = trade.terms as EquityOptionTerms;
    return [
      ...baseA,
      { section: "A. Counterparties & Standing", field: "Fund / Sub-Account Sleeve", owner: "Middle Office", value: o.fundSleeveAllocation },
      { section: "B. Core Option Economics", field: "Underlying Stock & Exchange", owner: "Trader Input", value: `${o.ticker} (${o.exchange})` },
      { section: "B. Core Option Economics", field: "Option Type & Exercise Style", owner: "Trader Input", value: `${o.optionType} Option • ${o.exerciseStyle}` },
      { section: "B. Core Option Economics", field: "Share Quantity & Strike (K)", owner: "Trader Input", value: `${o.shares.toLocaleString()} shares @ $${o.strikePrice.toFixed(2)} (Notional ${fmtUsd(o.strikeNotional)})` },
      { section: "B. Core Option Economics", field: "Expiration & Valuation Time", owner: "Auto-Default", value: `Day ${o.maturityDays} • ${o.expirationValuationTime}` },
      { section: "C. Upfront Fee & Gate", field: "Option Fee Per Share & Total", owner: "Trader Input", value: `$${o.feePerShare.toFixed(2)}/sh = ${fmtUsd(o.totalUpfrontFee)} Due Day ${o.feeValueDay}` },
      { section: "C. Upfront Fee & Gate", field: "Day-2 Activation Gate Status", owner: "Middle Office", value: trade.upfrontFeePaidDay !== undefined ? `Satisfied Day ${trade.upfrontFeePaidDay} -> Active` : "Mandatory Gate Before Activation" },
      { section: "D. Expiry & Settlement", field: "Settlement & Auto-Exercise", owner: "Auto-Default", value: `${o.settlementMethod} (Auto-Exercise > Strike + $${o.autoExerciseThreshold.toFixed(2)})` },
      { section: "E. Margin & Rail", field: "Margin Directionality Rule", owner: "Auto-Default", value: `${o.marginRule} (Paid-in-Full Buyer = $0)` },
      { section: "E. Margin & Rail", field: "Settlement Rail Preference", owner: "Middle Office", value: o.settlementRail },
    ];
  }

  if (trade.productType === "IRS") {
    const ir = trade.terms as IrsTerms;
    return [
      ...baseA,
      { section: "A. Counterparties & Standing", field: "Clearing Status & Destination", owner: "Trader Input", value: `${ir.clearedStatus} (${ir.clearingDestination})` },
      { section: "B. Swap Size & Principal", field: "Reference Notional & Principal Flag", owner: "Trader Input", value: `${fmtUsd(ir.notional)} ${ir.currency} • No Principal Exchange ($0 Exchanged)` },
      { section: "B. Swap Size & Principal", field: "Tenor & Upfront Fee", owner: "Trader Input", value: `Day ${ir.effectiveDay} -> ${ir.maturityYears}Y Maturity • Par Swap ($${ir.upfrontFee.toFixed(2)})` },
      { section: "C. Fixed Interest Leg", field: "Locked Fixed Rate & Basis", owner: "Trader Input", value: `${ir.fixedRatePct.toFixed(2)}% p.a. • ${ir.fixedFrequency} • ${ir.fixedDayCount}` },
      { section: "D. Floating Interest Leg", field: "Floating Benchmark & Compounding", owner: "Trader Input", value: `${ir.floatingBenchmark} + ${ir.floatingSpreadBps} bps • ${ir.floatingCompounding}` },
      { section: "D. Floating Interest Leg", field: "Business Day Roll & Calendars", owner: "Auto-Default", value: ir.businessDayRoll },
      { section: "E. Clearing, Compression & Rail", field: "Portfolio Compression & Rail", owner: "Middle Office", value: `${ir.compressionEligible ? "Eligible ($1k DV01 Tolerance)" : "Excluded"} • ${ir.settlementRail}` },
    ];
  }

  const sw = trade.terms as SwaptionTerms;
  return [
    ...baseA,
    { section: "B. Core Swaption Economics", field: "Type, Style & Tenor", owner: "Trader Input", value: `${sw.swaptionType} (${sw.exerciseStyle}) • ${sw.optionTenor} x ${sw.swapTenor}` },
    { section: "B. Core Swaption Economics", field: "Notional & Strike Swap Rate", owner: "Trader Input", value: `${fmtUsd(sw.notional)} ${sw.currency} @ ${sw.strikeRatePct.toFixed(2)}% Fixed` },
    { section: "B. Core Swaption Economics", field: "Expiry & Hard ISDA Cutoff Clock", owner: "Auto-Default", value: `Day ${sw.expiryDay} • ${sw.cutoffClock}` },
    { section: "C. Upfront Fee Gate", field: "Option Fee & T+2 Gate", owner: "Trader Input", value: `${sw.feeBps} bps = ${fmtUsd(sw.totalUpfrontFee)} (Due Day ${sw.feeValueDay})` },
    { section: "D. Pre-Locked 5Y Swap", field: "Underlying Swap Basis", owner: "Auto-Default", value: `${sw.strikeRatePct.toFixed(2)}% Fixed vs Daily SOFR • Annual • Actual/360 • Target: ${sw.underlyingClearingTarget}` },
    { section: "E. Margin & 3-Way Outcome", field: "Pre-Expiry Margin & Annuity Factor", owner: "Auto-Default", value: `${sw.preExpiryMarginRule} • Annuity Factor ${sw.annuityFactor}${sw.expiryOutcome ? ` • Outcome: ${sw.expiryOutcome}` : ""}` },
  ];
}

export function TradeAgreementModal({
  trade,
  state,
  onClose,
}: {
  trade: TradeRecord | null;
  state: AppStateSnapshot;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<ModalTab>("termsheet");

  useEffect(() => {
    if (!trade) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trade, onClose]);

  if (!trade) return null;

  const agreement = state.legalAgreements.find((a) => a.id === trade.csaId);
  const rows = buildTermRows(trade);
  const sections = Array.from(new Set(rows.map((r) => r.section)));
  const regReports = state.regulatoryReports.filter((r) => r.tradeId === trade.id);
  const tradeLedger = state.ledger.filter((l) => l.tradeId === trade.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-2.5 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t-canvas border t-border-strong rounded-xl shadow-2xl w-[95vw] max-w-5xl max-h-[91vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="t-header px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b t-border shrink-0">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold t-heading">
                {trade.id} &mdash; Trade Term Sheet &amp; ISDA Agreement
              </span>
              <StatusBadge status={trade.status} />
            </div>
            <div className="text-[11px] opacity-80">
              {trade.partyA} &harr; {trade.partyB} &bull; {trade.legalMode} ({trade.legalReference})
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              <X className="w-4 h-4" /> Close
            </button>
          </div>
        </div>

        {/* Modal Sub-Navigation Tabs */}
        <div className="t-subtle px-5 py-2 border-b t-border flex flex-wrap gap-2 shrink-0">
          {(
            [
              ["termsheet", "Complete Trade Term Sheet", FileText],
              ["isda", "ISDA & Legal Agreement", Scale],
              ["audit", `Audit Trail & Reg Reports (${regReports.length + tradeLedger.length})`, GitCommitHorizontal],
            ] as Array<[ModalTab, string, any]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border transition cursor-pointer ${
                tab === id ? "t-btn-primary border-transparent font-bold" : "t-btn-secondary"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5 text-xs">
          {tab === "termsheet" && (
            <div className="space-y-4">
              {sections.map((sec) => (
                <div key={sec} className="t-surface border rounded-lg overflow-hidden">
                  <div className="px-4 py-2 t-subhead border-b font-bold uppercase tracking-wider text-[11px]">
                    {sec}
                  </div>
                  <table className="w-full text-left border-collapse">
                    <tbody className="divide-y t-border">
                      {rows
                        .filter((r) => r.section === sec)
                        .map((r) => (
                          <tr key={r.field} className="t-row-hover">
                            <td className="py-2 px-4 font-semibold t-text w-[34%]">{r.field}</td>
                            <td className="py-2 px-3 w-[16%]">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                  r.owner === "Trader Input"
                                    ? "t-btn-primary border-transparent"
                                    : r.owner === "Middle Office"
                                    ? "t-alert-indigo"
                                    : "t-subtle t-muted"
                                }`}
                              >
                                {r.owner}
                              </span>
                            </td>
                            <td className="py-2 px-4 num t-text font-medium">{r.value}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {tab === "isda" && (
            <div className="space-y-4">
              <div className="t-surface border rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b t-border pb-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
                      Governing Master Legal Framework
                    </div>
                    <div className="text-sm font-bold t-heading">
                      {trade.legalMode === "Short-Form"
                        ? "Short-Form Confirmation under Standing ISDA 2002 Master Agreement & CSA"
                        : "Standalone Long-Form Confirmation (Full ISDA & Collateral Terms Embedded)"}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded border t-alert-emerald font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" /> {trade.legalMode} Active
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="t-subtle border rounded p-3 space-y-1">
                    <div className="font-bold t-heading">Master Agreement &amp; Governing Law</div>
                    <div>Reference: <strong className="t-text">{trade.legalReference}</strong></div>
                    <div>Governing Law: <strong className="t-text">{agreement?.governingLaw ?? "New York Law"}</strong></div>
                    <div>Definitions: <strong className="t-text">2002 ISDA Equity Derivatives / 2021 IR Definitions</strong></div>
                    <div>Company Default Profile: <strong className="t-text">{trade.companyDefaultProfile}</strong></div>
                  </div>

                  <div className="t-subtle border rounded p-3 space-y-1">
                    <div className="font-bold t-heading">Credit Support Annex (Portfolio CSA Pool)</div>
                    <div>CSA Pool ID: <strong className="t-text">{trade.csaId}</strong></div>
                    <div className="num">
                      Threshold: <strong className="t-text">{fmtUsd(agreement?.threshold ?? 0)}</strong> &bull; MTA:{" "}
                      <strong className="t-text">{fmtUsd(agreement?.mta ?? 250_000)}</strong> &bull; Rounding:{" "}
                      <strong className="t-text">{fmtUsd(agreement?.rounding ?? 10_000)}</strong>
                    </div>
                    <div className="num">
                      IM Alert / Regulatory Cap:{" "}
                      <strong className="t-text">
                        {fmtUsd(agreement?.imAlertLevel ?? 40_000_000)} / {fmtUsd(agreement?.imRegulatoryCap ?? 50_000_000)}
                      </strong>
                    </div>
                    <div>Haircuts: <strong className="t-text">USD 0%, Foreign 8%, UST 1%–4%, WWR Strict Block</strong></div>
                  </div>
                </div>
              </div>

              {/* Policy Deviations Audit */}
              <div className="t-surface border rounded-lg p-4 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  Policy Deviation Verification ({trade.deviations.length})
                </div>
                {trade.deviations.length === 0 ? (
                  <div className="t-alert-emerald border rounded p-2.5 flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Zero deviations from Legal-approved Company Defaults. All terms match standard firm policy.</span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {trade.deviations.map((d) => (
                      <div key={d.field} className="t-alert-amber border rounded p-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>{d.label}:</strong> Submitted <code>{d.submittedValue}</code> vs Standard Default{" "}
                          <code>{d.standardDefault}</code>
                        </span>
                        <span className="font-bold">
                          {d.approved ? `Approved by ${d.approvedBy}` : "Pending Legal Sign-Off"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Guided Legal Clauses */}
              <div className="t-surface border rounded-lg overflow-hidden">
                <div className="px-4 py-2 t-subhead border-b font-bold uppercase tracking-wider text-[11px]">
                  ISDA / Equity Derivatives Standard Legal Clause Elections
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="t-table-head">
                      <th className="py-2 px-3">Clause</th>
                      <th className="py-2 px-3">Operational Purpose</th>
                      <th className="py-2 px-3">Elected Standard Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y t-border">
                    {state.guidedClauses.map((gc) => (
                      <tr key={gc.clause}>
                        <td className="py-2 px-3 font-bold t-text">{gc.clause}</td>
                        <td className="py-2 px-3 t-muted">{gc.operationalPurpose}</td>
                        <td className="py-2 px-3 t-text">{gc.marketExample}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "audit" && (
            <div className="space-y-4">
              <div className="t-surface border rounded-lg p-4 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  Single-Source Regulatory Trade Reports ({regReports.length})
                </div>
                {regReports.length === 0 ? (
                  <p className="t-muted">Reports are minted automatically once Middle Office affirms the shared contract.</p>
                ) : (
                  <div className="divide-y t-border">
                    {regReports.map((r) => (
                      <div key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <strong className="t-text">{r.regime}</strong> &bull; Generated {r.generatedAt}
                        </div>
                        <code className="t-code px-2 py-0.5 rounded font-mono text-[11px]">{r.uti}</code>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="t-surface border rounded-lg p-4 space-y-2">
                <div className="font-bold uppercase tracking-wider t-heading text-[11px]">
                  SHA-256 Hash-Chained Contract Ledger History ({tradeLedger.length} blocks)
                </div>
                {tradeLedger.length === 0 ? (
                  <p className="t-muted">No ledger entries recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {tradeLedger.map((le) => (
                      <div key={le.seq} className="t-subtle border rounded p-2.5 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold t-heading mr-2">#{le.seq}</span>
                          <span className="font-semibold mr-2">[Day {le.day}]</span>
                          <strong className="mr-1.5">{le.action}:</strong>
                          <span className="t-muted">{le.summary}</span>
                        </div>
                        <span className="font-mono text-[10px] t-muted">Hash: {le.entryHash.slice(0, 18)}...</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
