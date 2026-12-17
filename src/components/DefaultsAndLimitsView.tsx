import { Lock, Save, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { AppStateSnapshot, PersonaId } from "../../shared/types.ts";
import { api, fmtUsd } from "../api.ts";

export function DefaultsAndLimitsView({
  state,
  persona,
  onActionDone,
  onError,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const isMiddleOffice = state.persona.role === "MIDDLE_OFFICE";

  const [limitEdits, setLimitEdits] = useState<
    Record<string, { cp: string; stock: string; im: string; pct: string }>
  >({});

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold t-heading">
          Company Defaults, Legal Directory &amp; Private Internal Credit Limits
        </h2>
        <p className="text-xs t-muted">
          Middle Office / Legal configuration for firm-approved Company Defaults and strictly private internal credit thresholds.
        </p>
      </div>

      {/* Privacy Guarantee Notice */}
      <div className="t-subtle border-l-4 border-[#FF9900] rounded-r p-3 text-xs flex items-start gap-2">
        <Lock className="w-4 h-4 shrink-0 mt-0.5 t-heading" />
        <div>
          <strong>Bilateral Credit Isolation Active:</strong> Viewing limits for{" "}
          <strong>{state.persona.entityName}</strong>. Switch personas between Apex and Meridian to confirm counterparty limits stay isolated, or use Admin Overview to compare both firms side-by-side.
        </div>
      </div>

      {/* Private Credit Limits Table */}
      <div className="t-surface rounded-lg border overflow-hidden text-xs">
        <div className="px-4 py-2.5 t-subhead border-b font-bold uppercase tracking-wider flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" />
          Private Internal Credit &amp; Single-Stock Limits ({state.persona.entityName})
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="t-table-head">
              <th className="py-2 px-3">Owner &rarr; Counterparty</th>
              <th className="py-2 px-3">Counterparty Limit ($)</th>
              <th className="py-2 px-3">Single-Stock Limit ($)</th>
              <th className="py-2 px-3">Portfolio IM Cap ($)</th>
              <th className="py-2 px-3">Review Alert (%)</th>
              <th className="py-2 px-3">Save</th>
            </tr>
          </thead>
          <tbody className="divide-y t-border">
            {state.privateCreditLimits.map((lim) => {
              const ed = limitEdits[lim.id] ?? {
                cp: String(lim.counterpartyLimit),
                stock: String(lim.singleStockLimit),
                im: String(lim.imCapLimit),
                pct: String(lim.reviewThresholdPct),
              };
              return (
                <tr key={lim.id} className="t-row-hover">
                  <td className="py-2.5 px-3 font-bold t-text">
                    {lim.ownerEntity} &rarr; {lim.counterpartyEntity}
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      value={ed.cp}
                      disabled={!isMiddleOffice}
                      onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, cp: e.target.value } })}
                      className="w-28 rounded border t-input px-2 py-1 num"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      value={ed.stock}
                      disabled={!isMiddleOffice}
                      onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, stock: e.target.value } })}
                      className="w-28 rounded border t-input px-2 py-1 num"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      value={ed.im}
                      disabled={!isMiddleOffice}
                      onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, im: e.target.value } })}
                      className="w-28 rounded border t-input px-2 py-1 num"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <input
                      type="number"
                      value={ed.pct}
                      disabled={!isMiddleOffice}
                      onChange={(e) => setLimitEdits({ ...limitEdits, [lim.id]: { ...ed, pct: e.target.value } })}
                      className="w-16 rounded border t-input px-2 py-1 num"
                    />
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      disabled={!isMiddleOffice}
                      onClick={() =>
                        api
                          .updateCreditLimits(persona, lim.id, {
                            counterpartyLimit: Number(ed.cp),
                            singleStockLimit: Number(ed.stock),
                            imCapLimit: Number(ed.im),
                            reviewThresholdPct: Number(ed.pct),
                          })
                          .then(() => onActionDone(`Updated private internal credit limits for ${lim.counterpartyEntity}.`))
                          .catch((e) => onError(e.message))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <Save className="w-3 h-3" /> Save
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Master ISDA & CSA Standing Directory */}
      <div className="t-surface rounded-lg border overflow-hidden text-xs">
        <div className="px-4 py-2.5 t-subhead border-b font-bold uppercase tracking-wider">
          Standing Legal Agreements (Short-Form vs Long-Form Auto-Detection)
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="t-table-head">
              <th className="py-2 px-3">Parties</th>
              <th className="py-2 px-3">ISDA Standing</th>
              <th className="py-2 px-3">Agreement Reference</th>
              <th className="py-2 px-3">Threshold / MTA / Rounding</th>
              <th className="py-2 px-3">IM Alert / Regulatory Cap</th>
            </tr>
          </thead>
          <tbody className="divide-y t-border">
            {state.legalAgreements.map((la) => (
              <tr key={la.id} className="t-row-hover">
                <td className="py-2 px-3 font-bold t-text">
                  {la.partyA} &harr; {la.partyB}
                </td>
                <td className="py-2 px-3">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold border ${
                      la.hasIsda ? "t-alert-emerald" : "t-alert-amber"
                    }`}
                  >
                    {la.hasIsda ? "ISDA LIVE (Short-Form)" : "No ISDA (Long-Form)"}
                  </span>
                </td>
                <td className="py-2 px-3 t-text">{la.isdaReference}</td>
                <td className="py-2 px-3 num t-muted">
                  {fmtUsd(la.threshold)} / {fmtUsd(la.mta)} / {fmtUsd(la.rounding)}
                </td>
                <td className="py-2 px-3 num t-muted">
                  {fmtUsd(la.imAlertLevel)} / {fmtUsd(la.imRegulatoryCap)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Company Default Profiles */}
      <div className="t-surface rounded-lg border p-4 space-y-3 text-xs">
        <div className="font-bold uppercase tracking-wider t-heading">
          Firm-Approved Company Default Profiles ({state.persona.entityName})
        </div>
        <div className="grid md:grid-cols-2 gap-3">
          {state.companyDefaults.map((def) => (
            <div key={def.id} className="rounded border t-subtle p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <strong className="t-text">{def.profileName}</strong>
                <span className="px-2 py-0.5 rounded t-surface border font-semibold text-[11px]">
                  {def.productType}
                </span>
              </div>
              <div className="text-[11px] t-muted">
                Locked Clauses (Legal Sign-off Only):{" "}
                <strong className="t-text">{def.lockedClauses.join(", ")}</strong>
              </div>
              <pre className="text-[11px] t-surface rounded border p-2 overflow-x-auto t-muted font-mono">
                {JSON.stringify(def.defaultsJson, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
