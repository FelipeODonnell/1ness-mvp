import { ArrowRight, ArrowUpRight, CheckCircle2, Compass, Eye, FileCheck2, Table2, X } from "lucide-react";
import { useEffect } from "react";
import type { PersonaId } from "../../shared/types.ts";

export function WelcomeGuideModal({
  open,
  onClose,
  onSelectStart,
  onSelectProductRoute,
}: {
  open: boolean;
  onClose: () => void;
  onSelectStart: (persona: PersonaId, tab: "admin" | "blotter" | "affirmation") => void;
  onSelectProductRoute?: (route: "/product" | "/product/trading" | "/product/middle-office") => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t-canvas border t-border-strong rounded-xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Navy Header */}
        <div className="t-header px-5 py-3.5 flex items-center justify-between border-b t-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-white text-[#16243E] font-extrabold text-sm flex items-center justify-center shrink-0">
              1N
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold t-heading">
                Welcome to 1ness &mdash; OTC Derivatives Post-Trade Demo
              </div>
              <div className="text-[11px] opacity-80">
                Bilateral Equities &amp; Rates Post-Trade Workflow (Equity Swaps, Options, IRS &amp; Swaptions)
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            <X className="w-4 h-4" />
            Close
          </button>
        </div>

        {/* Clean Bulleted Overview Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          <div className="t-surface border rounded-lg p-4 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider t-heading">
              How the 1ness Platform Works
            </div>
            <ul className="space-y-1.5 t-text leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 t-positive shrink-0 mt-0.5" />
                <span>
                  <strong>Single Shared Bilateral Record:</strong> Replaces separate firm books with one private on-chain record for Equity Swaps, Options, IRS, and Swaptions.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 t-positive shrink-0 mt-0.5" />
                <span>
                  <strong>7 Explicit Post-Trade Steps:</strong> Every stage—Pre-Trade Credit &amp; Legal Check, Capture, Affirmation, Initial Margin Check, Portfolio CSA Margin, Trade Cashflows, and Reset Settlement—is tracked and approved individually.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 t-positive shrink-0 mt-0.5" />
                <span>
                  <strong>Strict Role &amp; Privacy Isolation:</strong> Front Office Trading handles execution and unwinds (with private credit checks hidden externally), while Middle Office handles affirmations, Layer 1 cashflows, Layer 2 portfolio CSA margin, and Dual-Auth PvP settlement.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 t-positive shrink-0 mt-0.5" />
                <span>
                  <strong>Cryptographic Audit Trail:</strong> Every contract action is logged to a SHA-256 hash-chained ledger with identical CFTC/EMIR reporting.
                </span>
              </li>
            </ul>
          </div>

          <div className="t-subtle border rounded-lg p-4 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              What You Can Demo Here
            </div>
            <ul className="space-y-1.5 t-text leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="font-bold t-heading shrink-0">&bull;</span>
                <span>
                  <strong>Explore the Architecture:</strong> Review the 7 workflow steps and how every user view connects in the <strong>Admin Overview</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold t-heading shrink-0">&bull;</span>
                <span>
                  <strong>Book, Edit or Cancel Trades:</strong> Use <strong>Trading (Front Office)</strong> to run private credit checks, auto-detect ISDA Short-Form vs. Long-Form, edit pending tickets, or propose partial early closes.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold t-heading shrink-0">&bull;</span>
                <span>
                  <strong>Affirm, Margin &amp; Settle:</strong> Switch to <strong>Middle Office</strong> to affirm swaps, evaluate Portfolio CSA Margin ($250k MTA, Split Disputes, WWR checks), execute Dividends/Splits/Resets, and dual-authorize PvP payouts.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-bold t-heading shrink-0">&bull;</span>
                <span>
                  <strong>Track Any Active Trade Live:</strong> Use the left-hand <strong>Active Trade</strong> box to inspect the trade&apos;s exact 7-step stage &amp; current Day, and use the right-hand <strong>Guided Tour</strong> to jump straight to any workflow function.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Choose Starting Workspace Footer */}
        <div className="px-5 py-4 border-t t-border t-surface space-y-2.5 shrink-0">
          <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
            Select Where to Start:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onSelectStart("admin", "admin")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded t-btn-primary text-xs font-bold cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Admin Overview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectStart("apex_fo", "blotter")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded border t-btn-secondary text-xs font-bold cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Trading (Front Office)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectStart("meridian_mo", "affirmation")}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded border t-btn-secondary text-xs font-bold cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Middle Office</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {onSelectProductRoute && (
            <div className="pt-2 border-t t-border space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider t-muted">
                Or Launch Minimalist Standalone Product:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onSelectProductRoute("/product/trading")}
                  className="inline-flex items-center justify-between px-3 py-2 rounded border t-border bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-900 transition cursor-pointer"
                >
                  <span>Minimalist Trading Desk</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectProductRoute("/product/middle-office")}
                  className="inline-flex items-center justify-between px-3 py-2 rounded border t-border bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-900 transition cursor-pointer"
                >
                  <span>Minimalist Middle Office</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
