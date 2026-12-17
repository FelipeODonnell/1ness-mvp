import { ArrowRight, BookOpen, CheckCircle2, Compass, Layers, ShieldCheck, X } from "lucide-react";
import { useEffect } from "react";

export function WelcomeGuideModal({
  open,
  onClose,
  onStartAffirmation,
}: {
  open: boolean;
  onClose: () => void;
  onStartAffirmation: () => void;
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

  const pillars = [
    {
      step: "Steps 0–2",
      title: "Pre-Trade Credit & Capture",
      desc: "Front Office runs private credit limit checks, auto-detects ISDA 2002 Short-Form (or Long-Form), and books with Legal Company Defaults.",
    },
    {
      step: "Step 3",
      title: "Affirm & Single Record",
      desc: "Counterparty Middle Office reviews economics & clauses and affirms one shared on-chain contract, auto-emitting identical CFTC/EMIR reports.",
    },
    {
      step: "Steps 4–7",
      title: "Two-Layer Lifecycle",
      desc: "Layer 1 handles per-trade dividends, stock splits, and partial unwinds; Layer 2 nets portfolio CSA margin ($250k MTA, Split Disputes, WWR guard, $50M IM cap).",
    },
    {
      step: "Step 8",
      title: "Simultaneous Reset & Ledger",
      desc: "Day 90 Quarterly Reset pays net cashflow AND releases held collateral simultaneously on a SHA-256 hash-chained ledger.",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t-canvas border t-border-strong rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top Navy Header */}
        <div className="t-header px-5 py-3.5 flex items-center justify-between border-b t-border shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-amber-400 text-slate-950 font-extrabold text-sm flex items-center justify-center shrink-0">
              1N
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold t-heading">
                Welcome to 1ness &mdash; OTC Derivatives Post-Trade Demo
              </div>
              <div className="text-[11px] opacity-80">
                Starting at Step 0 &bull; Day 0 on the Admin Control Tower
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

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* How the Platform Works */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider t-heading flex items-center gap-1.5">
              <Layers className="w-4 h-4" />
              How the 1ness Platform Works
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-stretch">
              {pillars.map((p, idx) => (
                <div key={p.step} className="flex items-stretch gap-1.5">
                  <div className="flex-1 t-surface border rounded-lg p-3 space-y-1.5">
                    <span className="inline-block px-2 py-0.5 rounded t-subtle border text-[10px] font-extrabold t-heading uppercase">
                      {p.step}
                    </span>
                    <div className="font-bold text-xs t-text">{p.title}</div>
                    <p className="text-[11px] t-muted leading-snug">{p.desc}</p>
                  </div>
                  {idx < pillars.length - 1 && (
                    <div className="hidden md:flex items-center t-muted shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* What To Do First */}
          <div className="t-alert-amber border rounded-lg p-4 space-y-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              What To Do First (Your Walkthrough Guide)
            </div>
            <ol className="space-y-2 text-xs leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#16243E] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  <strong>Start on the Admin Overview (Day 0):</strong> Inspect the 5-stage architecture, click{" "}
                  <strong>Learn More</strong> on any stage, and view the live cycle diagram of{" "}
                  <code className="t-code px-1 rounded">EQS-2026-NVDA-001</code> ($25M NVDA Equity Swap).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#16243E] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  <strong>Follow the Right-Hand Guided Tour Box:</strong> The <strong>What To Do Next</strong>{" "}
                  panel on the right tells you which role acts next, exact clicks to advance the trade, and tracks
                  progress live from <strong>Step 0</strong> through <strong>Step 8</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#16243E] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  <strong>Switch Roles &amp; Adjust Days Anytime:</strong> Use the 5 role buttons in the top bar (
                  <em>Apex Trading</em>, <em>Apex Middle Office</em>, <em>Meridian Trading</em>,{" "}
                  <em>Meridian Middle Office</em>, <em>Admin</em>) and <strong>Lifecycle Day Control</strong> on the
                  left to step from Day 0 to Day 90.
                </span>
              </li>
            </ol>
          </div>

          <div className="t-subtle border rounded-lg px-3.5 py-2.5 flex items-center gap-2 text-[11px] t-muted">
            <ShieldCheck className="w-4 h-4 t-positive shrink-0" />
            <span>
              You can re-open this overview anytime using the <strong>Guide</strong> button in the top navigation bar.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t t-border t-surface flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onStartAffirmation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border t-btn-secondary text-xs font-bold cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Jump to Step 3: Affirm as Meridian MO</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded t-btn-primary text-xs font-bold cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Start on Admin Overview (Day 0)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
