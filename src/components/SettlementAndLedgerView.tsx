import { CheckCircle2, Download, FileText, GitCommitHorizontal, Link2, ShieldCheck, Zap } from "lucide-react";
import { useState } from "react";
import type { AppStateSnapshot, PersonaId } from "../../shared/types.ts";
import { api, fmtUsd, getStoredAccessCode } from "../api.ts";

export function SettlementAndLedgerView({
  state,
  persona,
  onActionDone,
  onError,
  onInspectTrade,
  ledgerOnly = false,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onInspectTrade?: (tradeId: string) => void;
  ledgerOnly?: boolean;
}) {
  const isMiddleOffice = state.persona.role === "MIDDLE_OFFICE";
  const [ccpChoice, setCcpChoice] = useState<"LCH SwapClear" | "CME Clearing" | "Eurex">("LCH SwapClear");

  const bilateralActiveIrs = state.trades.filter(
    (t) => t.productType === "IRS" && t.status === "Active" && (t.terms as any).clearedStatus === "Bilateral"
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold t-heading">
          {ledgerOnly
            ? "Shared On-Chain Contract Ledger & Hash Chain"
            : "Net Settlement, Atomic Clearing Novation & Regulatory Reporting"}
        </h2>
        <p className="text-xs t-muted">
          {ledgerOnly
            ? "Cryptographically hash-chained shared state record visible to bilateral counterparties."
            : "Dual-authorization PvP settlement queue, simultaneous reset margin releases, atomic clearing novation, single-source CFTC/EMIR reporting, and SHA-256 ledger export."}
        </p>
      </div>

      {!ledgerOnly && (
        <>
          {/* Settlement Instructions */}
          <div className="t-surface rounded-lg border overflow-hidden text-xs">
            <div className="px-4 py-2.5 t-subhead border-b font-bold uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5" />
                Settlement Instructions &amp; Simultaneous Reset Margin Releases ({state.settlements.length})
              </span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="t-table-head">
                  <th className="py-2 px-3">Day &amp; Layer</th>
                  <th className="py-2 px-3">Description</th>
                  <th className="py-2 px-3">Cash Flow</th>
                  <th className="py-2 px-3">Simultaneous Margin Sync</th>
                  <th className="py-2 px-3">Dual Authorization</th>
                  <th className="py-2 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y t-border">
                {state.settlements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-center t-muted">
                      No staged or settled instructions yet.
                    </td>
                  </tr>
                ) : (
                  state.settlements.map((s) => (
                    <tr key={s.id} className={s.layer === "SIMULTANEOUS_RESET_SYNC" ? "t-subtle" : "t-row-hover"}>
                      <td className="py-2.5 px-3">
                        <div className="font-bold num t-text">Day {s.day}</div>
                        <div className="text-[11px] font-semibold t-muted">{s.layer}</div>
                      </td>
                      <td className="py-2.5 px-3 t-muted max-w-[260px]">{s.description}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold num t-text">{fmtUsd(s.cashAmount)}</div>
                        <div className="text-[11px] t-muted">
                          {s.payerEntity} &rarr; {s.receiverEntity}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {s.marginReleaseAmount > 0 ? (
                          <div className="t-positive font-semibold num">
                            Releases {fmtUsd(s.marginReleaseAmount)} ({s.marginReleaseFrom} &rarr; {s.marginReleaseTo})
                          </div>
                        ) : (
                          <span className="t-muted">None</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[11px] t-muted">
                          Apex: <strong className="t-text">{s.approvedByApex ? "✓ Signed" : "Pending"}</strong> | Meridian:{" "}
                          <strong className="t-text">{s.approvedByMeridian ? "✓ Signed" : "Pending"}</strong>
                        </div>
                        <div className="text-[11px] font-semibold t-heading mt-0.5">{s.status}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        {s.status === "Pending Dual Auth" ? (
                          <button
                            type="button"
                            disabled={!isMiddleOffice}
                            onClick={() =>
                              api
                                .authorizeSettlement(persona, s.id)
                                .then((upd: any) =>
                                  onActionDone(
                                    upd.status === "Settled (Atomic PvP)"
                                      ? `Atomic PvP Settlement ${s.id} completed!`
                                      : `Signed ${s.id}; switch to counterparty Middle Office to co-authorize.`
                                  )
                                )
                                .catch((e) => onError(e.message))
                            }
                            className="px-2.5 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                          >
                            Sign Dual Auth
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 t-positive font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Final
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Atomic Clearing Novation + Compression + Reg Reporting */}
          <div className="grid lg:grid-cols-2 gap-4 text-xs">
            <div className="t-surface rounded-lg border p-4 space-y-3">
              <div className="font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
                <Link2 className="w-4 h-4" />
                Atomic Clearing Novation &amp; IRS Compression
              </div>
              {bilateralActiveIrs.length === 0 ? (
                <p className="t-muted">
                  Book an Interest Rate Swap or load the 4-Product Portfolio from Admin Overview to run zero-gap Atomic Clearing Novation to LCH/CME.
                </p>
              ) : (
                bilateralActiveIrs.map((ir) => (
                  <div key={ir.id} className="t-subtle rounded border p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="t-text">{ir.id}</strong> &mdash; $
                      {((ir.terms as any).notional / 1e6).toFixed(0)}M {(ir.terms as any).fixedRatePct}% Bilateral IRS
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={ccpChoice}
                        onChange={(e) => setCcpChoice(e.target.value as any)}
                        className="rounded border t-input px-2 py-1"
                      >
                        <option value="LCH SwapClear">LCH SwapClear</option>
                        <option value="CME Clearing">CME Clearing</option>
                        <option value="Eurex">Eurex</option>
                      </select>
                      <button
                        type="button"
                        disabled={!isMiddleOffice}
                        onClick={() =>
                          api
                            .atomicNovate(persona, ir.id, ccpChoice)
                            .then(() => onActionDone(`Atomically novated ${ir.id} into two ${ccpChoice} cleared legs with zero transition gap.`))
                            .catch((e) => onError(e.message))
                        }
                        className="px-3 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Atomic Novate to CCP
                      </button>
                    </div>
                  </div>
                ))
              )}

              <button
                type="button"
                disabled={!isMiddleOffice}
                onClick={() =>
                  api
                    .runCompression(persona)
                    .then((r: any) =>
                      onActionDone(
                        r.compressedCount > 0
                          ? `Compressed ${r.compressedCount} IRS trades ($${(r.notionalReduced / 1e6).toFixed(0)}M notional reduced).`
                          : "Need 2+ eligible Active IRS contracts in book to run multilateral tear-up compression."
                      )
                    )
                    .catch((e) => onError(e.message))
                }
                className="px-3 py-1.5 rounded border t-btn-secondary font-semibold disabled:opacity-40 cursor-pointer"
              >
                Run IRS Portfolio Compression ($1k Tolerance)
              </button>
            </div>

            <div className="t-surface rounded-lg border p-4 space-y-2">
              <div className="font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                Single-Source Regulatory Reports ({state.regulatoryReports.length})
              </div>
              <div className="max-h-40 overflow-y-auto divide-y t-border">
                {state.regulatoryReports.length === 0 ? (
                  <p className="t-muted">Affirm a trade to mint identical single-source CFTC &amp; EMIR reports.</p>
                ) : (
                  state.regulatoryReports.map((r) => (
                    <div key={r.id} className="py-1.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold t-text">{r.regime}</span> &bull;{" "}
                        {onInspectTrade ? (
                          <button
                            type="button"
                            onClick={() => onInspectTrade(r.tradeId)}
                            className="underline t-info-text font-semibold cursor-pointer"
                          >
                            {r.tradeId}
                          </button>
                        ) : (
                          r.tradeId
                        )}
                      </div>
                      <code className="text-[11px] t-code px-1.5 py-0.5 rounded font-mono">{r.uti}</code>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Immutable SHA-256 Hash-Chained Ledger */}
      <div className="t-surface rounded-lg border overflow-hidden text-xs">
        <div className="px-4 py-2.5 t-subhead border-b flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold uppercase tracking-wider flex items-center gap-1.5">
            <GitCommitHorizontal className="w-4 h-4" />
            Immutable Hash-Chained Shared Ledger ({state.ledger.length} Blocks)
          </div>
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center gap-1 font-semibold ${state.ledgerIntegrity.valid ? "t-positive" : "t-danger-text"}`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              SHA-256 Chain: {state.ledgerIntegrity.valid ? "Verified Intact" : "Integrity Error"}
            </span>
            <a
              href={`/api/export/audit.csv?code=${encodeURIComponent(getStoredAccessCode())}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border t-btn-secondary font-semibold"
            >
              <Download className="w-3 h-3" />
              Export Audit CSV
            </a>
          </div>
        </div>
        <div className="divide-y t-border max-h-96 overflow-y-auto">
          {state.ledger.map((e) => (
            <div key={e.seq} className="px-4 py-2.5 flex flex-wrap items-start justify-between gap-2 t-row-hover">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold t-heading">#{e.seq}</span>
                  <span className="px-1.5 py-0.5 rounded t-subtle border font-semibold">
                    Day {e.day}
                  </span>
                  <span className="font-bold t-text">{e.action}</span>
                  <span className="t-muted">
                    ({e.actorEntity} / {e.actorRole})
                  </span>
                </div>
                <div className="t-muted">{e.summary}</div>
              </div>
              <div className="text-right font-mono text-[10px] t-muted">
                <div>Hash: {e.entryHash.slice(0, 18)}...</div>
                <div>Prev: {e.prevHash.slice(0, 18)}...</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
