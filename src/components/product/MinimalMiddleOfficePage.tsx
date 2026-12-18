import {
  AlertOctagon,
  AlertTriangle,
  Banknote,
  Calculator,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  Link2,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Split,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { COLLATERAL_HAIRCUTS } from "../../../shared/defaults.ts";
import { calcCollateralHaircut, calcPortfolioMarginCall } from "../../../shared/math.ts";
import type {
  AppStateSnapshot,
  CollateralAssetType,
  CounterpartyId,
  EquityOptionTerms,
  EquitySwapTerms,
  IrsTerms,
  ParticipantEntityId,
  PersonaId,
  SwaptionTerms,
} from "../../../shared/types.ts";
import { api, fmtUsd, getStoredAccessCode } from "../../api.ts";
import { StatusBadge } from "../StatusBadge.tsx";

type MoSection = "affirmations" | "cashflows" | "margin" | "settlement" | "limits";

export function MinimalMiddleOfficePage({
  state,
  entity,
  onActionDone,
  onError,
  onInspectTrade,
}: {
  state: AppStateSnapshot;
  entity: ParticipantEntityId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onInspectTrade: (tradeId: string) => void;
}) {
  const persona: PersonaId = entity === "APEX" ? "apex_mo" : "meridian_mo";
  const [section, setSection] = useState<MoSection>("affirmations");

  // Affirmation escalation
  const [escId, setEscId] = useState<string | null>(null);
  const [escReason, setEscReason] = useState("Price difference vs. Official VWAP");
  const [escPrice, setEscPrice] = useState("125.00");

  // Layer 1 cashflows
  const [divPerShare, setDivPerShare] = useState("0.10");
  const [splitRatio, setSplitRatio] = useState("2");
  const [resetPrice, setResetPrice] = useState("68.00");

  // Layer 2 margin
  const ps = state.portfolioSummary;
  const [simDispute, setSimDispute] = useState(false);
  const [cpMtm, setCpMtm] = useState(String(ps.netPortfolioMtm || 1_255_416.67));
  const [pledgor, setPledgor] = useState<CounterpartyId>("APEX");
  const [assetType, setAssetType] = useState<CollateralAssetType>("US Treasuries 1-5Y");
  const [pledgeMv, setPledgeMv] = useState("1000000");
  const [resolveMtm, setResolveMtm] = useState(String(ps.netPortfolioMtm || 1_255_416.67));
  const [resolveNote, setResolveNote] = useState("Reconciled to Official Close");

  // Limits edits
  const [limitEdits, setLimitEdits] = useState<
    Record<string, { cp: string; stock: string; im: string; pct: string }>
  >({});

  const pendingTrades = state.trades.filter(
    (t) => t.status === "Pending Affirmation" || t.status === "Pending Credit Approval"
  );
  const pendingStlCount = state.settlements.filter((s) => s.status === "Pending Dual Auth").length;
  const openDisputes = state.disputes.filter((d) => d.status !== "Resolved");
  const pendingPartialCloses = state.partialCloseProposals.filter(
    (p) => p.status === "Pending Approval"
  );

  const previewCall = calcPortfolioMarginCall({
    netPortfolioMtmToMeridian: ps.netPortfolioMtm,
    postedVmNetToMeridian: ps.postedVmNetToMeridian,
    threshold: ps.csaThreshold,
    mta: ps.csaMta,
    rounding: ps.csaRounding,
  });
  const haircutPreview = calcCollateralHaircut(assetType, Number(pledgeMv) || 0);

  return (
    <div className="space-y-6">
      {/* Header & Clean Segmented Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {entity === "APEX" ? "Apex Bank" : "Meridian Fund"} &mdash; Middle Office
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Affirmations, Layer 1 trade cashflows, Layer 2 portfolio CSA margin, and Atomic PvP clearing.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs">
          {(
            [
              ["affirmations", "Affirmations", pendingTrades.length],
              ["cashflows", "Cashflows", pendingPartialCloses.length],
              ["margin", "Portfolio Margin", openDisputes.length],
              ["settlement", "Settlement", pendingStlCount],
              ["limits", "Limits & Defaults", 0],
            ] as Array<[MoSection, string, number]>
          ).map(([id, label, badge]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                section === id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{label}</span>
              {badge > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                  {badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ===================== 1. AFFIRMATIONS ===================== */}
      {section === "affirmations" && (
        <div className="space-y-4">
          {pendingTrades.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-1.5">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
              <div className="text-sm font-bold text-slate-900">Affirmation Queue Clear</div>
              <p className="text-xs text-slate-500">
                All submitted trades have been reviewed and affirmed onto the shared ledger.
              </p>
            </div>
          ) : (
            pendingTrades.map((tr) => {
              const isCreditHold = tr.status === "Pending Credit Approval";
              const unapprovedDevs = tr.deviations.filter((d) => !d.approved);
              const eq = tr.productType === "EQUITY_SWAP" ? (tr.terms as EquitySwapTerms) : null;

              return (
                <div
                  key={tr.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{tr.id}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10.5px] font-semibold">
                          {tr.productType.replace("_", " ")}
                        </span>
                        <StatusBadge status={tr.status} />
                      </div>
                      <div className="text-slate-500 mt-1">
                        {tr.partyA} &harr; {tr.partyB} &bull; {tr.legalMode} ({tr.legalReference})
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onInspectTrade(tr.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Terms &amp; ISDA
                      </button>

                      {!isCreditHold && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEscId(escId === tr.id ? null : tr.id)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                          >
                            Escalate Price
                          </button>
                          <button
                            type="button"
                            disabled={unapprovedDevs.length > 0}
                            onClick={() =>
                              api
                                .affirmTrade(persona, tr.id)
                                .then(() =>
                                  onActionDone(
                                    `Affirmed ${tr.id}. Single shared record locked & CFTC/EMIR reports emitted.`
                                  )
                                )
                                .catch((e) => onError(e.message))
                            }
                            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold disabled:opacity-40 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Affirm Trade
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {eq && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                        <div className="text-[10.5px] text-slate-400">Position</div>
                        <div className="font-bold num text-slate-900">
                          {eq.initialShares.toLocaleString()} {eq.ticker} @ ${eq.initialPrice.toFixed(2)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                        <div className="text-[10.5px] text-slate-400">Notional</div>
                        <div className="font-bold num text-slate-900">{fmtUsd(eq.initialNotional)}</div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                        <div className="text-[10.5px] text-slate-400">Financing &amp; Div</div>
                        <div className="font-bold num text-slate-900">
                          {eq.allInFinancingRatePct}% ({eq.dayCount}) &bull; {eq.netDividendPct}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                        <div className="text-[10.5px] text-slate-400">Fund Allocation</div>
                        <div className="font-bold text-slate-900 truncate">{eq.fundSleeveAllocation}</div>
                      </div>
                    </div>
                  )}

                  {isCreditHold && tr.initiatorEntity === entity && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-amber-900">
                        <strong>Private Credit Limit Hold:</strong> {tr.creditReason}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .creditDecision(persona, tr.id, true, "Credit limit override approved")
                              .then(() => onActionDone(`Credit Officer approved ${tr.id}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                        >
                          Approve Credit Hold
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .creditDecision(persona, tr.id, false, "Declined excess exposure")
                              .then(() => onActionDone(`Credit Officer rejected ${tr.id}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {tr.deviations.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-amber-900">
                        <AlertTriangle className="w-3.5 h-3.5 inline mr-1" />
                        <strong>{tr.deviations.length} Company Default Deviation(s):</strong>{" "}
                        {tr.deviations.map((d) => `${d.label}: ${d.submittedValue}`).join(" • ")}
                      </div>
                      {unapprovedDevs.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .legalApprove(persona, tr.id)
                              .then(() => onActionDone(`Approved policy deviations on ${tr.id}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                        >
                          Approve Deviations
                        </button>
                      ) : (
                        <span className="text-emerald-700 font-bold">Approved</span>
                      )}
                    </div>
                  )}

                  {escId === tr.id && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={escReason}
                        onChange={(e) => setEscReason(e.target.value)}
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={escPrice}
                        onChange={(e) => setEscPrice(e.target.value)}
                        className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 num font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          api
                            .escalatePrice(persona, tr.id, escReason, Number(escPrice))
                            .then(() => {
                              setEscId(null);
                              return onActionDone(`Escalated price check on ${tr.id} to Front Office.`);
                            })
                            .catch((e) => onError(e.message))
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        Send to Trader
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ===================== 2. LAYER 1 CASHFLOWS ===================== */}
      {section === "cashflows" && (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap justify-end">
            <button
              type="button"
              onClick={() =>
                api
                  .netCashflows(persona)
                  .then((r: any) =>
                    onActionDone(
                      r.netted
                        ? `Netted same-day cashflows into ${r.netted.id}.`
                        : "Need 2+ un-netted Layer 1 cashflows on the same Day to net."
                    )
                  )
                  .catch((e) => onError(e.message))
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Net Same-Day Cashflows
            </button>
          </div>

          {state.trades.some((t) => t.status === "Pending Upfront Fee") && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 space-y-2">
              <div className="font-bold text-indigo-950">Upfront Fee Activation Gate</div>
              {state.trades
                .filter((t) => t.status === "Pending Upfront Fee")
                .map((t) => {
                  const fee =
                    t.productType === "EQUITY_OPTION"
                      ? (t.terms as EquityOptionTerms).totalUpfrontFee
                      : (t.terms as SwaptionTerms).totalUpfrontFee;
                  return (
                    <div
                      key={t.id}
                      className="bg-white border border-indigo-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        <strong>{t.id}</strong> &bull; Day-2 Fee Due: <strong className="num">{fmtUsd(fee)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          api
                            .settleUpfrontFee(persona, t.id)
                            .then(() => onActionDone(`Day-2 fee settled; ${t.id} is now Active.`))
                            .catch((e) => onError(e.message))
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                      >
                        Confirm Fee Receipt
                      </button>
                    </div>
                  );
                })}
            </div>
          )}

          {pendingPartialCloses.length > 0 && (
            <div className="bg-cyan-50 border border-cyan-200 rounded-2xl p-4 space-y-2">
              <div className="font-bold text-cyan-950">Partial Close Proposals</div>
              {pendingPartialCloses.map((pc) => (
                <div
                  key={pc.id}
                  className="bg-white border border-cyan-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <strong>{pc.tradeId}</strong> &bull; {pc.closeShares.toLocaleString()} sh @ ${pc.exitPrice.toFixed(2)} &rarr;{" "}
                    <strong className="num">{fmtUsd(pc.realizedCash)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      api
                        .approvePartialClose(persona, pc.id)
                        .then(() => onActionDone(`Approved partial unwind ${pc.id}.`))
                        .catch((e) => onError(e.message))
                    }
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                  >
                    Approve Unwind
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Equity Swap Controls */}
          {state.trades
            .filter((t) => t.productType === "EQUITY_SWAP" && t.status === "Active")
            .map((tr) => {
              const s = tr.terms as EquitySwapTerms;
              return (
                <div
                  key={tr.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{tr.id} &mdash; Corporate Actions &amp; Reset</div>
                      <div className="text-slate-500 mt-0.5 num">
                        {s.openShares.toLocaleString()} {s.ticker} @ ${s.referencePrice.toFixed(2)} (Spot ${s.currentSpotPrice.toFixed(2)}) &bull; {fmtUsd(s.openNotional)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectTrade(tr.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                    >
                      <FileText className="w-3 h-3" /> Terms
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Banknote className="w-3.5 h-3.5" /> Cash Dividend ($/sh)
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={divPerShare}
                          onChange={(e) => setDivPerShare(e.target.value)}
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 num"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .recordDividend(persona, tr.id, Number(divPerShare))
                              .then(() => onActionDone(`Recorded $${Number(divPerShare).toFixed(2)}/sh dividend on ${tr.id}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="flex-1 rounded-lg bg-slate-900 text-white font-semibold py-1.5 cursor-pointer"
                        >
                          Record Div
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Split className="w-3.5 h-3.5" /> Stock Split Ratio
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          step="1"
                          value={splitRatio}
                          onChange={(e) => setSplitRatio(e.target.value)}
                          className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 num"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .executeSplit(persona, tr.id, Number(splitRatio))
                              .then(() => onActionDone(`Applied ${splitRatio}:1 split on ${tr.id}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="flex-1 rounded-lg bg-slate-900 text-white font-semibold py-1.5 cursor-pointer"
                        >
                          Apply Split
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                      <div className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5" /> Quarterly Reset ($/sh)
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          step="0.05"
                          value={resetPrice}
                          onChange={(e) => setResetPrice(e.target.value)}
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 num"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .executeReset(persona, tr.id, Number(resetPrice))
                              .then(() => onActionDone(`Executed Quarterly Reset @ $${Number(resetPrice).toFixed(2)}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="flex-1 rounded-lg bg-slate-900 text-white font-semibold py-1.5 cursor-pointer"
                        >
                          Execute Reset
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

          {/* Layer 1 Cashflow Schedule Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 font-bold text-slate-800">
              Trade-Level Cashflow Schedule ({state.cashflows.length})
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-4">Day</th>
                  <th className="py-2.5 px-4">Trade</th>
                  <th className="py-2.5 px-4">Event</th>
                  <th className="py-2.5 px-4">Direction</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.cashflows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No trade-level cashflows scheduled yet.
                    </td>
                  </tr>
                ) : (
                  state.cashflows.map((cf) => (
                    <tr key={cf.id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-4 num font-semibold">Day {cf.day}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{cf.tradeId}</td>
                      <td className="py-2.5 px-4 text-slate-600">{cf.description}</td>
                      <td className="py-2.5 px-4 text-slate-500">
                        {cf.payerEntity} &rarr; {cf.receiverEntity}
                      </td>
                      <td className="py-2.5 px-4 text-right num font-bold text-slate-900">
                        {fmtUsd(cf.grossAmount)}
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-slate-700">{cf.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 3. LAYER 2 PORTFOLIO MARGIN ===================== */}
      {section === "margin" && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] text-slate-400 font-medium">Net Portfolio MTM (to Meridian)</div>
              <div className="text-xl font-bold num text-slate-900 mt-1">{fmtUsd(ps.netPortfolioMtm, true)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] text-slate-400 font-medium">Held Eligible VM Collateral</div>
              <div className="text-xl font-bold num text-slate-900 mt-1">{fmtUsd(ps.postedVmNetToMeridian)}</div>
              <div className="text-[10.5px] text-slate-400 mt-0.5">
                {previewCall.meetsMta
                  ? `Next Call: ${fmtUsd(previewCall.roundedCallAmount)} (${previewCall.payerEntity} -> ${previewCall.receiverEntity})`
                  : "No call due (< $250k MTA)"}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] text-slate-400 font-medium">Aggregate Initial Margin</div>
              <div className="text-xl font-bold num text-slate-900 mt-1">
                {fmtUsd(ps.riskBasedIm)} <span className="text-xs font-normal text-slate-400">/ $50M</span>
              </div>
            </div>
          </div>

          {/* Open Split Disputes */}
          {openDisputes.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-3">
              <div className="font-bold text-rose-900 flex items-center gap-1.5">
                <AlertOctagon className="w-4 h-4" /> Split Margin Dispute Queue ({openDisputes.length})
              </div>
              {openDisputes.map((d) => (
                <div
                  key={d.id}
                  className="bg-white border border-rose-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <strong>{d.id}</strong> &bull; Safe Floor{" "}
                    <strong className="num text-emerald-700">{fmtUsd(d.undisputedCashSettled)}</strong> settled &bull; Variance{" "}
                    <strong className="num text-rose-700">{fmtUsd(d.varianceAmount)}</strong> held
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={resolveMtm}
                      onChange={(e) => setResolveMtm(e.target.value)}
                      className="w-28 rounded-lg border border-slate-300 px-2 py-1 num"
                    />
                    <input
                      type="text"
                      value={resolveNote}
                      onChange={(e) => setResolveNote(e.target.value)}
                      className="w-40 rounded-lg border border-slate-300 px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .resolveDispute(persona, d.id, Number(resolveMtm), resolveNote)
                          .then(() => onActionDone(`Resolved Split Dispute ${d.id}.`))
                          .catch((e) => onError(e.message))
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Evaluate Margin Call */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Calculator className="w-4 h-4" /> Daily CSA Margin Valuation
              </div>
              <label className="flex items-center gap-2 text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simDispute}
                  onChange={(e) => setSimDispute(e.target.checked)}
                />
                <span>Simulate Valuation Gap (Split Dispute)</span>
              </label>
              {simDispute && (
                <input
                  type="number"
                  step="100"
                  value={cpMtm}
                  onChange={(e) => setCpMtm(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 num font-semibold"
                  placeholder="Counterparty MTM ($)"
                />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    api
                      .evaluateMargin(persona, simDispute ? Number(cpMtm) : undefined)
                      .then((r: any) =>
                        onActionDone(
                          r.dispute
                            ? `Split Dispute opened: Safe Floor ${fmtUsd(r.dispute.undisputedFloorAmount)}; variance ${fmtUsd(r.dispute.disputedVariance)}.`
                            : r.settlement
                            ? `Evaluated Portfolio Margin Call ${fmtUsd(r.settlement.cashAmount)}.`
                            : "Evaluated Portfolio Margin — within $250k MTA."
                        )
                      )
                      .catch((e) => onError(e.message))
                  }
                  className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                >
                  Evaluate Daily CSA Call
                </button>
                <button
                  type="button"
                  onClick={() =>
                    api
                      .accrueInterest(persona, 1)
                      .then(() => onActionDone("Accrued 1-day overnight SOFR cash interest (4.70%)."))
                      .catch((e) => onError(e.message))
                  }
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-semibold text-slate-700 cursor-pointer"
                >
                  +1d Interest
                </button>
              </div>
            </div>

            {/* Collateral Pledge (Haircuts & WWR) */}
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> Pledge Collateral (Haircuts &amp; WWR Guard)
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={pledgor}
                  onChange={(e) => setPledgor(e.target.value as CounterpartyId)}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  <option value="APEX">Apex Bank</option>
                  <option value="MERIDIAN">Meridian Fund</option>
                </select>
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as CollateralAssetType)}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
                >
                  {(Object.keys(COLLATERAL_HAIRCUTS) as CollateralAssetType[]).map((a) => (
                    <option key={a} value={a}>
                      {a} ({COLLATERAL_HAIRCUTS[a]}%)
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={pledgeMv}
                  onChange={(e) => setPledgeMv(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 num font-semibold"
                />
              </div>
              <div className="flex items-center justify-between bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                <span className="num text-slate-600">
                  Haircut {haircutPreview.haircutPct}% &rarr; Eligible{" "}
                  <strong className="text-slate-900">{fmtUsd(haircutPreview.eligibleValue)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    api
                      .pledgeCollateral(persona, {
                        pledgorEntity: pledgor,
                        holderEntity: pledgor === "APEX" ? "MERIDIAN" : "APEX",
                        assetType,
                        marketValue: Number(pledgeMv) || 0,
                      })
                      .then(() => onActionDone(`Pledged ${fmtUsd(Number(pledgeMv) || 0)} ${assetType}.`))
                      .catch((e) => onError(e.message))
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  Pledge
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 4. SETTLEMENT & LEDGER ===================== */}
      {section === "settlement" && (
        <div className="space-y-5 text-xs">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <Zap className="w-4 h-4" /> Dual-Authorization PvP Settlement Queue ({state.settlements.length})
              </span>
              {state.trades.some(
                (t) => t.productType === "IRS" && t.status === "Active" && (t.terms as IrsTerms).clearedStatus === "Bilateral"
              ) && (
                <button
                  type="button"
                  onClick={() =>
                    api
                      .runCompression(persona)
                      .then((r: any) =>
                        onActionDone(
                          r.tornUpCount > 0
                            ? `Compressed ${r.tornUpCount} IRS trades (${fmtUsd(r.notionalEliminated)} eliminated).`
                            : "No offsetting IRS pairs eligible for compression."
                        )
                      )
                      .catch((e) => onError(e.message))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-200 bg-white font-semibold cursor-pointer"
                >
                  <Link2 className="w-3 h-3" /> Compress IRS
                </button>
              )}
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-4">Instruction</th>
                  <th className="py-2.5 px-4">Cashflow</th>
                  <th className="py-2.5 px-4">Simultaneous Release</th>
                  <th className="py-2.5 px-4">Dual Auth</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.settlements.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No settlement instructions queued yet.
                    </td>
                  </tr>
                ) : (
                  state.settlements.map((s) => {
                    const settled = s.status === "Settled (Atomic PvP)";
                    const mySigned = entity === "APEX" ? s.approvedByApex : s.approvedByMeridian;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/50">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">Day {s.day}</div>
                          <div className="text-slate-500">{s.description}</div>
                        </td>
                        <td className="py-3 px-4 num font-bold text-slate-900">
                          {fmtUsd(s.cashAmount)}
                          <div className="text-[10.5px] font-normal text-slate-400">
                            {s.payerEntity} &rarr; {s.receiverEntity}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {s.marginReleaseAmount > 0 ? (
                            <span className="text-emerald-700 font-semibold num">
                              Releases {fmtUsd(s.marginReleaseAmount)}
                            </span>
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px]">
                          Apex: {s.approvedByApex ? "Signed" : "Pending"} &bull; Meridian:{" "}
                          {s.approvedByMeridian ? "Signed" : "Pending"}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {settled ? (
                            <span className="text-emerald-700 font-bold">Final</span>
                          ) : (
                            <button
                              type="button"
                              disabled={mySigned}
                              onClick={() =>
                                api
                                  .authorizeSettlement(persona, s.id)
                                  .then(() => onActionDone(`Signed settlement ${s.id}.`))
                                  .catch((e) => onError(e.message))
                              }
                              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold disabled:opacity-40 cursor-pointer"
                            >
                              {mySigned ? "Awaiting Counterparty" : "Authorize PvP"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Audit Ledger */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <span className="font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> SHA-256 Ledger ({state.ledger.length} blocks)
              </span>
              <a
                href={`/api/export/audit.csv?code=${encodeURIComponent(getStoredAccessCode())}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700"
              >
                <Download className="w-3 h-3" /> Export CSV
              </a>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {state.ledger.slice(0, 15).map((e) => (
                <div key={e.seq} className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono text-slate-400 mr-2">#{e.seq}</span>
                      Day {e.day} &bull; {e.action}
                    </div>
                    <div className="text-slate-500 mt-0.5">{e.summary}</div>
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 shrink-0">
                    {e.entryHash.slice(0, 14)}&hellip;
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================== 5. LIMITS & DEFAULTS ===================== */}
      {section === "limits" && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 font-bold text-slate-800">
              Private Internal Credit Limits ({entity})
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-400 uppercase">
                  <th className="py-2.5 px-4">Counterparty</th>
                  <th className="py-2.5 px-4">Counterparty Cap ($)</th>
                  <th className="py-2.5 px-4">Single-Stock Cap ($)</th>
                  <th className="py-2.5 px-4">IM Cap ($)</th>
                  <th className="py-2.5 px-4 text-right">Save</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.privateCreditLimits.map((lim) => {
                  const ed = limitEdits[lim.id] ?? {
                    cp: String(lim.counterpartyLimit),
                    stock: String(lim.singleStockLimit),
                    im: String(lim.imCapLimit),
                    pct: String(lim.reviewThresholdPct),
                  };
                  return (
                    <tr key={lim.id}>
                      <td className="py-2.5 px-4 font-bold text-slate-900">{lim.counterpartyEntity}</td>
                      <td className="py-2.5 px-4">
                        <input
                          type="number"
                          value={ed.cp}
                          onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, cp: e.target.value } })}
                          className="w-28 rounded-lg border border-slate-300 px-2 py-1 num"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="number"
                          value={ed.stock}
                          onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, stock: e.target.value } })}
                          className="w-28 rounded-lg border border-slate-300 px-2 py-1 num"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="number"
                          value={ed.im}
                          onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, im: e.target.value } })}
                          className="w-28 rounded-lg border border-slate-300 px-2 py-1 num"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            api
                              .updateCreditLimits(persona, lim.id, {
                                counterpartyLimit: Number(ed.cp),
                                singleStockLimit: Number(ed.stock),
                                imCapLimit: Number(ed.im),
                                reviewThresholdPct: Number(ed.pct),
                              })
                              .then(() => onActionDone(`Saved private limits for ${lim.counterpartyEntity}.`))
                              .catch((e) => onError(e.message))
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
