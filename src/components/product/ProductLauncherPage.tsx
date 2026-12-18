import { ArrowRight, CheckCircle2, FileCheck2, ShieldCheck, TrendingUp } from "lucide-react";
import type { AppStateSnapshot, ParticipantEntityId } from "../../../shared/types.ts";
import type { ProductRoute } from "./ProductShell.tsx";

export function ProductLauncherPage({
  state,
  onLaunchDesk,
}: {
  state: AppStateSnapshot;
  onLaunchDesk: (route: ProductRoute, entity: ParticipantEntityId) => void;
}) {
  const equitySwapTrades = state.trades.filter((t) => t.productType === "EQUITY_SWAP");
  const pendingAffirm = equitySwapTrades.filter((t) => t.status === "Pending Affirmation").length;
  const activeCount = equitySwapTrades.filter((t) => t.status === "Active").length;

  return (
    <div className="max-w-4xl mx-auto py-6 space-y-8">
      <div className="text-center space-y-2.5">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
          Standalone Institutional Workspaces
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Select Your Workspace
        </h1>
        <p className="text-sm text-slate-500 max-w-xl mx-auto leading-relaxed">
          Clean, distraction-free interfaces for Front Office execution and Middle Office post-trade operations sharing one synchronized private ledger.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: 1ness Trading (Front Office) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <TrendingUp className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                Front Office
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">1ness Trading</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Complete OTC Equity Swap capture with Example Templates, full term sheet conventions, real-time private credit gating, ISDA Short-Form/Long-Form detection, and partial unwinds.
              </p>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Complete OTC Equity Swap Term Sheet &amp; Guided Clauses</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Hidden firm-private credit &amp; single-stock limits</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Live unrealized MTM &amp; partial early close proposals</span>
              </li>
            </ul>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onLaunchDesk("/product/trading", "APEX")}
              className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              <span>Open as Apex Bank Trading</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onLaunchDesk("/product/trading", "MERIDIAN")}
              className="w-full inline-flex items-center justify-between px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <span>Open as Meridian Fund Trading</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>

        {/* Card 2: 1ness Operations & Margin (Middle Office) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-10 h-10 rounded-xl bg-indigo-950 text-white flex items-center justify-center">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-[11px] font-semibold text-indigo-700">
                Middle Office
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">1ness Operations &amp; Margin</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Affirm counterparty tickets, administer Layer 1 corporate actions &amp; resets, manage Layer 2 Portfolio CSA Margin &amp; haircuts, and sign Dual-Auth PvP settlements.
              </p>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600 pt-1">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Affirmations, Legal deviations &amp; trader price escalations</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Whole-book CSA Margin ($250k MTA), Split Disputes &amp; WWR</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Simultaneous Reset + Margin Release &amp; CFTC/EMIR ledger</span>
              </li>
            </ul>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => onLaunchDesk("/product/middle-office", "MERIDIAN")}
              className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              <span>Open as Meridian Middle Office</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onLaunchDesk("/product/middle-office", "APEX")}
              className="w-full inline-flex items-center justify-between px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <span>Open as Apex Middle Office</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Quiet Status Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-4 num">
          <span>
            <strong className="text-slate-800">{equitySwapTrades.length}</strong> Shared Equity Swap(s)
          </span>
          <span>&bull;</span>
          <span>
            <strong className="text-slate-800">{pendingAffirm}</strong> Pending Affirmation
          </span>
          <span>&bull;</span>
          <span>
            <strong className="text-slate-800">{activeCount}</strong> Active
          </span>
          <span>&bull;</span>
          <span>
            Day <strong className="text-slate-800">{state.simulationDay}</strong>
          </span>
        </div>
        <div className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
          <ShieldCheck className="w-4 h-4" />
          <span>SHA-256 Ledger Verified ({state.ledgerIntegrity.totalEntries} blocks)</span>
        </div>
      </div>
    </div>
  );
}
