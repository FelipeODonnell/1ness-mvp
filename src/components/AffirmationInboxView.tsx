import { AlertTriangle, CheckCircle2, FileCheck2, FileText, MessageSquareWarning, ShieldAlert } from "lucide-react";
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

export function AffirmationInboxView({
  state,
  persona,
  onActionDone,
  onError,
  onInspectTrade,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onInspectTrade: (tradeId: string) => void;
}) {
  const isMiddleOffice = state.persona.role === "MIDDLE_OFFICE";
  const [escReasons, setEscReasons] = useState<Record<string, string>>({});
  const [escPrices, setEscPrices] = useState<Record<string, string>>({});

  const pendingCredits = state.trades.filter((t) => t.status === "Pending Credit Approval");
  const pendingAffirms = state.trades.filter((t) => t.status === "Pending Affirmation");

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold t-heading">
          Middle Office &mdash; Affirmation &amp; Deviation Inbox
        </h2>
        <p className="text-xs t-muted">
          Maker-Checker verification of submitted trades, Company Default deviation sign-off, Credit Officer hold resolution, and 1-click Trader price escalations.
        </p>
      </div>

      {/* Private Credit Officer Hold Queue */}
      {pendingCredits.length > 0 && (
        <div className="t-alert-amber rounded-lg border p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            <ShieldAlert className="w-4 h-4" />
            Credit Officer Internal Hold Queue ({pendingCredits.length})
          </div>
          {pendingCredits.map((tr) => (
            <div key={tr.id} className="t-surface rounded border p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-bold t-text">
                  {tr.id} — {tr.partyA} &harr; {tr.partyB} ({tr.productType})
                </div>
                <div className="t-muted mt-0.5">
                  {tr.initiatorEntity === state.persona.entity
                    ? tr.creditReason
                    : "Pending internal counterparty credit clearance (thresholds strictly confidential)."}
                </div>
              </div>
              {isMiddleOffice && tr.initiatorEntity === state.persona.entity ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => api.creditDecision(persona, tr.id, true).then(() => onActionDone(`Credit Officer approved ${tr.id}`)).catch((e) => onError(e.message))}
                    className="px-3 py-1.5 rounded t-btn-primary font-semibold cursor-pointer"
                  >
                    Approve Credit Hold
                  </button>
                  <button
                    type="button"
                    onClick={() => api.creditDecision(persona, tr.id, false).then(() => onActionDone(`Credit Officer rejected ${tr.id}`)).catch((e) => onError(e.message))}
                    className="px-3 py-1.5 rounded border t-alert-rose font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <span className="t-muted font-medium">Awaiting owning firm Credit Officer</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pending Affirmation Cards */}
      {pendingAffirms.length === 0 ? (
        <div className="t-surface rounded-lg border p-6 text-center text-xs t-muted">
          No trades currently awaiting Middle Office Affirmation.
        </div>
      ) : (
        <div className="space-y-4">
          {pendingAffirms.map((tr) => {
            const unapprovedDevs = tr.deviations.filter((d) => !d.approved);
            let headline = "";
            let subDetails = "";
            if (tr.productType === "EQUITY_SWAP") {
              const s = tr.terms as EquitySwapTerms;
              headline = `${s.openShares.toLocaleString()} ${s.ticker} @ $${s.initialPrice.toFixed(2)} (${fmtUsd(s.initialNotional)})`;
              subDetails = `Financing: ${s.allInFinancingRatePct}% (${s.dayCount}) • Dividends: ${s.netDividendPct}% • Reset: ${s.resetSchedule} • Allocation: ${s.fundSleeveAllocation}`;
            } else if (tr.productType === "EQUITY_OPTION") {
              const o = tr.terms as EquityOptionTerms;
              headline = `${o.shares.toLocaleString()} ${o.ticker} $${o.strikePrice} ${o.optionType} (${fmtUsd(o.strikeNotional)})`;
              subDetails = `Upfront Fee: ${fmtUsd(o.totalUpfrontFee)} (Day-2 Gate) • Style: ${o.exerciseStyle} • ${o.marginRule}`;
            } else if (tr.productType === "IRS") {
              const ir = tr.terms as IrsTerms;
              headline = `${fmtUsd(ir.notional)} ${ir.maturityYears}Y IRS (${ir.fixedRatePct}% Fixed vs ${ir.floatingBenchmark})`;
              subDetails = `Clearing: ${ir.clearingDestination} • Compression: ${ir.compressionEligible ? "Enabled" : "No"}`;
            } else {
              const sw = tr.terms as SwaptionTerms;
              headline = `${fmtUsd(sw.notional)} ${sw.optionTenor}x${sw.swapTenor} ${sw.swaptionType} Swaption @ ${sw.strikeRatePct}%`;
              subDetails = `Upfront Fee: ${fmtUsd(sw.totalUpfrontFee)} (${sw.feeBps} bps Day-2 Gate) • Expiry Cutoff: ${sw.cutoffClock}`;
            }

            return (
              <div key={tr.id} className="t-surface rounded-lg border shadow-xs p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b t-border pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm t-text">{tr.id}</span>
                      <StatusBadge status={tr.status} />
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded t-subtle border">
                        {tr.legalMode}
                      </span>
                    </div>
                    <div className="text-xs font-bold t-text mt-1">{headline}</div>
                    <div className="text-xs t-muted mt-0.5">{subDetails}</div>
                    <div className="text-[11px] t-muted mt-1">
                      Legal Reference: <strong className="t-text">{tr.legalReference}</strong> &bull; Profile: {tr.companyDefaultProfile}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onInspectTrade(tr.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Terms &amp; ISDA
                    </button>
                    {isMiddleOffice && (
                      <>
                        {unapprovedDevs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              api.legalApprove(persona, tr.id).then(() => onActionDone(`Approved policy deviations on ${tr.id}`)).catch((e) => onError(e.message))
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Approve Legal Deviations ({unapprovedDevs.length})
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={unapprovedDevs.length > 0}
                          onClick={() =>
                            api.affirmTrade(persona, tr.id).then(() => onActionDone(`Affirmed ${tr.id}. Single shared record & CFTC/EMIR reports locked.`)).catch((e) => onError(e.message))
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded t-btn-primary text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          Affirm Shared Contract
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Deviation Flags */}
                {tr.deviations.length > 0 && (
                  <div className="rounded t-alert-amber border p-2.5 text-xs space-y-1">
                    <div className="font-bold">Company Default Deviations Flagged:</div>
                    {tr.deviations.map((d) => (
                      <div key={d.field} className="flex items-center justify-between">
                        <span>
                          <strong>{d.label}:</strong> Submitted <code>{d.submittedValue}</code> (Firm Default: <code>{d.standardDefault}</code>)
                        </span>
                        <span className="font-semibold">
                          {d.approved ? "✓ Legal Approved" : "Requires Legal Sign-Off"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Guided Clause Quick Reference + 1-Click Escalation to Trader */}
                <div className="grid md:grid-cols-2 gap-3 pt-1">
                  <div className="t-subtle rounded border p-2.5 text-xs">
                    <div className="font-bold t-heading mb-1">Guided Legal Clause Verification</div>
                    <ul className="space-y-1 t-muted text-[11px]">
                      {state.guidedClauses.slice(0, 3).map((gc) => (
                        <li key={gc.clause}>
                          <strong className="t-text">{gc.clause}:</strong> {gc.marketExample}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="t-subtle rounded border p-2.5 text-xs space-y-2">
                    <div className="font-bold t-heading flex items-center gap-1.5">
                      <MessageSquareWarning className="w-3.5 h-3.5" />
                      Trader Price Escalation Bridge
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        placeholder="Discrepancy reason (e.g. Execution print variance)"
                        value={escReasons[tr.id] ?? "Verify execution print vs close"}
                        onChange={(e) => setEscReasons({ ...escReasons, [tr.id]: e.target.value })}
                        className="flex-1 min-w-[160px] rounded border t-input px-2 py-1 text-xs"
                      />
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Mark $"
                        value={escPrices[tr.id] ?? "125.00"}
                        onChange={(e) => setEscPrices({ ...escPrices, [tr.id]: e.target.value })}
                        className="w-20 rounded border t-input px-2 py-1 text-xs num"
                      />
                      <button
                        type="button"
                        disabled={!isMiddleOffice}
                        onClick={() =>
                          api
                            .escalatePrice(
                              persona,
                              tr.id,
                              escReasons[tr.id] ?? "Verify execution print vs close",
                              Number(escPrices[tr.id] ?? 125)
                            )
                            .then(() => onActionDone(`Escalated price break on ${tr.id} to Front Office Trading Desk.`))
                            .catch((e) => onError(e.message))
                        }
                        className="px-2.5 py-1 rounded border t-btn-secondary font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Escalate Price to Trader
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recently Affirmed Audit Confirmation */}
      <div className="t-surface rounded-lg border p-4 space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 t-positive" />
          Affirmed / Active Shared Contracts ({state.trades.filter((t) => t.affirmedDay !== undefined).length})
        </div>
        <div className="divide-y t-border text-xs">
          {state.trades
            .filter((t) => t.affirmedDay !== undefined)
            .map((t) => (
              <div key={t.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="t-muted">
                  <strong className="t-text">{t.id}</strong> &mdash; Affirmed Day {t.affirmedDay} by {t.affirmedBy} ({t.legalMode})
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectTrade(t.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border t-btn-secondary text-[11px] font-semibold cursor-pointer"
                  >
                    <FileText className="w-3 h-3" /> Terms &amp; ISDA
                  </button>
                  <StatusBadge status={t.status} />
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
