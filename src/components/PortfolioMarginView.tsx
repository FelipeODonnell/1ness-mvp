import { AlertOctagon, Calculator, CheckCircle2, Clock, ShieldAlert, TrendingUp } from "lucide-react";
import { useState } from "react";
import { COLLATERAL_HAIRCUTS } from "../../shared/defaults.ts";
import { calcCollateralHaircut, calcPortfolioMarginCall } from "../../shared/math.ts";
import type {
  AppStateSnapshot,
  CollateralAssetType,
  CounterpartyId,
  PersonaId,
} from "../../shared/types.ts";
import { api, fmtUsd } from "../api.ts";

export function PortfolioMarginView({
  state,
  persona,
  onActionDone,
  onError,
  onOpenClock,
}: {
  state: AppStateSnapshot;
  persona: PersonaId;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onOpenClock: () => void;
}) {
  const isMiddleOffice = state.persona.role === "MIDDLE_OFFICE";
  const ps = state.portfolioSummary;

  const [simulateDispute, setSimulateDispute] = useState(false);
  const [cpMtmInput, setCpMtmInput] = useState(String(ps.netPortfolioMtm || 1_255_416.67));

  const [pledgor, setPledgor] = useState<CounterpartyId>("APEX");
  const [assetType, setAssetType] = useState<CollateralAssetType>("US Treasuries 1-5Y");
  const [pledgeMv, setPledgeMv] = useState("1000000");
  const [resolveNote, setResolveNote] = useState("Reconciled to Official NASDAQ Close");
  const [resolveMtm, setResolveMtm] = useState(String(ps.netPortfolioMtm || 1_255_416.67));

  const previewCall = calcPortfolioMarginCall({
    netPortfolioMtmToMeridian: ps.netPortfolioMtm,
    postedVmNetToMeridian: ps.postedVmNetToMeridian,
    threshold: ps.csaThreshold,
    mta: ps.csaMta,
    rounding: ps.csaRounding,
  });

  const haircutPreview = calcCollateralHaircut(assetType, Number(pledgeMv) || 0);
  const imPct = Math.min(100, (ps.riskBasedIm / ps.imRegulatoryCap) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold t-heading">
            Layer 2 &mdash; Portfolio-Level CSA Margin &amp; Collateral Workbench
          </h2>
          <p className="text-xs t-muted">
            Aggregates unrealized exposure across all open CSA trades ($0 Threshold, $250,000 MTA, $10,000 Rounding), monitors the $40M/$50M Initial Margin cap, and enforces haircuts &amp; Wrong-Way Risk rules.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenClock}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border t-btn-secondary text-xs font-semibold cursor-pointer"
          title="Adjust lifecycle valuation day"
        >
          <Clock className="w-3.5 h-3.5 t-heading" />
          <span className="num">Valuation Day {state.simulationDay}</span>
          <span className="text-[10px] t-muted">&bull; Adjust</span>
        </button>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="t-surface rounded-lg border p-3">
          <div className="text-[11px] font-semibold t-muted uppercase">Net Portfolio MTM (to Meridian)</div>
          <div className="text-lg font-bold t-text num mt-0.5">
            {fmtUsd(ps.netPortfolioMtm, true)}
          </div>
          <div className="text-[11px] t-muted mt-0.5">
            Across {ps.tradeBreakdown.length} open CSA trade(s)
          </div>
        </div>
        <div className="t-surface rounded-lg border p-3">
          <div className="text-[11px] font-semibold t-muted uppercase">Held VM Collateral (Eligible)</div>
          <div className="text-lg font-bold t-text num mt-0.5">
            {fmtUsd(ps.postedVmNetToMeridian)}
          </div>
          <div className="text-[11px] t-muted mt-0.5">
            Overnight Interest Accrued: {fmtUsd(ps.totalAccruedOvernightInterest)}
          </div>
        </div>
        <div className="t-surface rounded-lg border p-3">
          <div className="text-[11px] font-semibold t-muted uppercase">Next Projected CSA Call</div>
          <div className="text-lg font-bold t-text num mt-0.5">
            {previewCall.meetsMta ? fmtUsd(previewCall.roundedCallAmount) : "$0.00 (< $250k MTA)"}
          </div>
          <div className="text-[11px] t-muted mt-0.5">
            {previewCall.meetsMta
              ? `${previewCall.payerEntity} -> ${previewCall.receiverEntity} (Rounded $10k)`
              : `Raw Delta: ${fmtUsd(previewCall.rawDeliveryDelta, true)}`}
          </div>
        </div>
        <div className="t-surface rounded-lg border p-3">
          <div className="text-[11px] font-semibold t-muted uppercase">Aggregate Initial Margin</div>
          <div className="text-lg font-bold t-text num mt-0.5">
            {fmtUsd(ps.riskBasedIm)} <span className="text-xs font-normal t-muted">/ $50M</span>
          </div>
          <div className="w-full h-2 t-subtle rounded-full mt-1.5 overflow-hidden border">
            <div
              className={`h-full ${ps.riskBasedIm >= ps.imAlertLevel ? "bg-amber-500" : "bg-sky-500"}`}
              style={{ width: `${imPct}%` }}
            />
          </div>
          <div className="text-[11px] t-muted mt-1">
            Std 15%: {fmtUsd(ps.standard15Im)} &bull; Posted IM: {fmtUsd(ps.postedIm)}
          </div>
        </div>
      </div>

      {/* Per-Trade Roll-Up Breakdown + Run Daily MTM Evaluation */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 t-surface rounded-lg border overflow-hidden">
          <div className="px-4 py-2.5 t-subhead border-b font-bold text-xs uppercase tracking-wider">
            Portfolio Exposure Aggregation (All Open CSA Trades)
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="t-table-head">
                <th className="py-2 px-3">Trade</th>
                <th className="py-2 px-3">Margin Rule</th>
                <th className="py-2 px-3 text-right">IM Risk-Based</th>
                <th className="py-2 px-3 text-right">MTM to Meridian</th>
              </tr>
            </thead>
            <tbody className="divide-y t-border">
              {ps.tradeBreakdown.map((b) => (
                <tr key={b.tradeId}>
                  <td className="py-2 px-3 font-medium t-text">{b.label}</td>
                  <td className="py-2 px-3 t-muted">{b.marginRuleNote}</td>
                  <td className="py-2 px-3 text-right num">{fmtUsd(b.imContributionRiskBased)}</td>
                  <td className="py-2 px-3 text-right num font-bold">{fmtUsd(b.mtmToMeridian, true)}</td>
                </tr>
              ))}
              <tr className="t-subtle font-bold">
                <td className="py-2 px-3" colSpan={2}>Aggregated Whole-Book Total</td>
                <td className="py-2 px-3 text-right num">{fmtUsd(ps.riskBasedIm)}</td>
                <td className="py-2 px-3 text-right num">{fmtUsd(ps.netPortfolioMtm, true)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Daily VM Run & Split Dispute Trigger */}
        <div className="t-surface rounded-lg border p-4 space-y-3 text-xs">
          <div className="font-bold t-text flex items-center gap-1.5 uppercase tracking-wider">
            <Calculator className="w-4 h-4" />
            Run Daily Margin Call / Split Dispute
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={simulateDispute}
              onChange={(e) => setSimulateDispute(e.target.checked)}
            />
            <span className="font-medium t-muted">Simulate Counterparty Valuation Gap</span>
          </label>

          {simulateDispute && (
            <div className="t-alert-amber border rounded p-2.5 space-y-1">
              <label className="block font-semibold">
                Counterparty Submitted Portfolio MTM ($)
              </label>
              <input
                type="number"
                value={cpMtmInput}
                onChange={(e) => setCpMtmInput(e.target.value)}
                className="w-full rounded border t-input px-2 py-1 num"
              />
              <span className="text-[11px] opacity-90">
                Variance &gt; $50,000 triggers Split Dispute: Safe Floor settles on schedule; gap goes to Morning Dispute Queue.
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={!isMiddleOffice}
            onClick={() =>
              api
                .evaluateMargin(persona, simulateDispute ? Number(cpMtmInput) : undefined)
                .then((res: any) =>
                  onActionDone(
                    res.dispute
                      ? `Split Dispute created: Safe Floor $${res.marginCall.undisputedFloorCall.toLocaleString()} staged; $${res.dispute.varianceAmount.toLocaleString()} variance queued.`
                      : `Margin evaluation complete: $${res.marginCall.roundedCallAmount.toLocaleString()} staged.`
                  )
                )
                .catch((e) => onError(e.message))
            }
            className="w-full px-3 py-2 rounded t-btn-primary font-bold disabled:opacity-40 cursor-pointer"
          >
            Evaluate Daily CSA Margin Call
          </button>

          <button
            type="button"
            disabled={!isMiddleOffice}
            onClick={() =>
              api
                .accrueInterest(persona, 1)
                .then((r: any) => onActionDone(`Accrued 1 day overnight cash margin interest (+$${r.addedInterest.toFixed(2)}).`))
                .catch((e) => onError(e.message))
            }
            className="w-full px-3 py-1.5 rounded border t-btn-secondary font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Accrue 1-Day Overnight Cash Interest (4.70%)
          </button>
        </div>
      </div>

      {/* Open Morning Disputes */}
      {state.disputes.some((d) => d.status !== "Resolved") && (
        <div className="t-alert-rose border rounded-lg p-4 space-y-2.5 text-xs">
          <div className="font-bold uppercase tracking-wider flex items-center gap-1.5">
            <AlertOctagon className="w-4 h-4" />
            Morning Margin Dispute Queue
          </div>
          {state.disputes
            .filter((d) => d.status !== "Resolved")
            .map((d) => (
              <div key={d.id} className="t-surface rounded border p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold t-text">
                    {d.id} — Safe Floor Settled/Staged: {fmtUsd(d.undisputedCashSettled)} | Contested Gap: {fmtUsd(d.varianceAmount)}
                  </div>
                  <div className="t-muted">
                    {d.apexMarkSummary} vs {d.counterpartyMarkSummary}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    value={resolveMtm}
                    onChange={(e) => setResolveMtm(e.target.value)}
                    className="w-28 rounded border t-input px-2 py-1 num"
                  />
                  <input
                    value={resolveNote}
                    onChange={(e) => setResolveNote(e.target.value)}
                    className="w-44 rounded border t-input px-2 py-1"
                  />
                  <button
                    type="button"
                    disabled={!isMiddleOffice}
                    onClick={() => api.resolveDispute(persona, d.id, Number(resolveMtm), resolveNote).then(() => onActionDone(`Resolved Dispute ${d.id}`)).catch((e) => onError(e.message))}
                    className="px-3 py-1 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Resolve Dispute
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Collateral Holdings + Pledge Form with WWR Block */}
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="t-surface rounded-lg border p-4 space-y-3 text-xs">
          <div className="font-bold t-text uppercase tracking-wider flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" />
            Pledge Collateral (Haircut Engine &amp; Wrong-Way Risk Guard)
          </div>
          <div className="grid sm:grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold t-muted mb-1">Pledgor</label>
              <select
                value={pledgor}
                onChange={(e) => setPledgor(e.target.value as CounterpartyId)}
                className="w-full rounded border t-input px-2 py-1.5"
              >
                <option value="APEX">Apex Bank</option>
                <option value="MERIDIAN">Meridian Fund</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold t-muted mb-1">Asset Class</label>
              <select
                value={assetType}
                onChange={(e) => setAssetType(e.target.value as CollateralAssetType)}
                className="w-full rounded border t-input px-2 py-1.5"
              >
                {(Object.keys(COLLATERAL_HAIRCUTS) as CollateralAssetType[]).map((at) => (
                  <option key={at} value={at}>
                    {at} ({COLLATERAL_HAIRCUTS[at]}% Haircut)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold t-muted mb-1">Market Value ($)</label>
              <input
                type="number"
                value={pledgeMv}
                onChange={(e) => setPledgeMv(e.target.value)}
                className="w-full rounded border t-input px-2 py-1.5 num"
              />
            </div>
          </div>

          <div className="flex items-center justify-between t-subtle rounded border px-3 py-2">
            <span>
              Haircut: <strong>{haircutPreview.haircutPct}%</strong> &rarr; Eligible CSA Value:{" "}
              <strong className="num t-text">{fmtUsd(haircutPreview.eligibleValue)}</strong>
            </span>
            <button
              type="button"
              disabled={!isMiddleOffice}
              onClick={() =>
                api
                  .pledgeCollateral(persona, {
                    pledgorEntity: pledgor,
                    holderEntity: pledgor === "APEX" ? "MERIDIAN" : "APEX",
                    assetType,
                    marketValue: Number(pledgeMv),
                  })
                  .then(() => onActionDone(`Pledged ${assetType} (${fmtUsd(haircutPreview.eligibleValue)} eligible).`))
                  .catch((e) => onError(e.message))
              }
              className="px-3 py-1.5 rounded t-btn-primary font-semibold disabled:opacity-40 cursor-pointer"
            >
              Pledge Collateral
            </button>
          </div>
          <div className="text-[11px] t-muted">
            Select <code>NVDA Equity</code>, <code>AAPL Equity</code>, or <code>APEX Equity</code> to test automatic Wrong-Way Risk rejection.
          </div>
        </div>

        {/* Held Collateral Pool */}
        <div className="t-surface rounded-lg border overflow-hidden text-xs">
          <div className="px-4 py-2.5 t-subhead border-b font-bold uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Held CSA Collateral Balances ({state.collateralHoldings.length})
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="t-table-head">
                <th className="py-2 px-3">Asset</th>
                <th className="py-2 px-3">Pledgor &rarr; Holder</th>
                <th className="py-2 px-3 text-right">Market Val</th>
                <th className="py-2 px-3 text-right">Eligible</th>
                <th className="py-2 px-3 text-right">Interest</th>
              </tr>
            </thead>
            <tbody className="divide-y t-border">
              {state.collateralHoldings.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center t-muted">
                    $0.00 held collateral in CSA pool.
                  </td>
                </tr>
              ) : (
                state.collateralHoldings.map((h) => (
                  <tr key={h.id} className="t-row-hover">
                    <td className="py-2 px-3 font-medium t-text">
                      {h.assetType} ({h.haircutPct}%)
                    </td>
                    <td className="py-2 px-3 t-muted">
                      {h.pledgorEntity} &rarr; {h.holderEntity}
                    </td>
                    <td className="py-2 px-3 text-right num t-text">{fmtUsd(h.marketValue)}</td>
                    <td className="py-2 px-3 text-right num font-bold t-text">{fmtUsd(h.eligibleValue)}</td>
                    <td className="py-2 px-3 text-right num t-positive font-semibold">{fmtUsd(h.accruedInterest)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
