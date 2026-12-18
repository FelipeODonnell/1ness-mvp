import { Calendar, CheckCircle2, ChevronDown, LayoutGrid, RotateCcw, X, AlertCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AppStateSnapshot, ParticipantEntityId } from "../../../shared/types.ts";

export type ProductRoute = "/product" | "/product/trading" | "/product/middle-office";

const QUICK_DAYS = [
  { day: 0, label: "Day 0", note: "Trade Date ($125)" },
  { day: 1, label: "Day 1", note: "Portfolio IM Check" },
  { day: 12, label: "Day 12", note: "VM Valuation ($131.50)" },
  { day: 30, label: "Day 30", note: "Ex-Dividend ($0.10/sh)" },
  { day: 45, label: "Day 45", note: "2-for-1 Split ($62.50)" },
  { day: 60, label: "Day 60", note: "Partial Close ($66.00)" },
  { day: 90, label: "Day 90", note: "Q1 Reset ($68.00)" },
];

export function ProductShell({
  route,
  entity,
  state,
  notice,
  onDismissNotice,
  onNavigateProduct,
  onSelectEntity,
  onSetDay,
  onResetDay0,
  onExitToDemo,
  children,
}: {
  route: ProductRoute;
  entity: ParticipantEntityId;
  state: AppStateSnapshot;
  notice: { type: "ok" | "err"; text: string } | null;
  onDismissNotice: () => void;
  onNavigateProduct: (nextRoute: ProductRoute) => void;
  onSelectEntity: (ent: ParticipantEntityId) => void;
  onSetDay: (day: number, syncSpot: boolean) => Promise<void>;
  onResetDay0: () => Promise<void>;
  onExitToDemo: () => void;
  children: ReactNode;
}) {
  const [dayMenuOpen, setDayMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-slate-900 flex flex-col">
      {/* Ultra-Clean Minimalist Header */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto h-full px-5 flex items-center justify-between gap-4">
          {/* Left: Brand & Page Links */}
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigateProduct("/product")}
              className="flex items-center gap-2.5 cursor-pointer group"
            >
              <div className="w-7 h-7 rounded-lg bg-[#16243E] text-white font-extrabold text-xs flex items-center justify-center tracking-tight">
                1N
              </div>
              <span className="font-bold text-sm tracking-tight text-[#16243E] group-hover:opacity-80">
                1ness
              </span>
            </button>

            <div className="hidden sm:block h-4 w-px bg-slate-200" />

            <nav className="flex items-center gap-1 text-xs font-medium">
              {(
                [
                  ["/product", "Overview"],
                  ["/product/trading", "Trading"],
                  ["/product/middle-office", "Middle Office"],
                ] as Array<[ProductRoute, string]>
              ).map(([path, label]) => {
                const active = route === path;
                return (
                  <button
                    key={path}
                    type="button"
                    onClick={() => onNavigateProduct(path)}
                    className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                      active
                        ? "bg-slate-900 text-white font-semibold"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right: Institution Pill + Quiet Date Selector + Demo Mode Link */}
          <div className="flex items-center gap-2.5">
            {route !== "/product" && (
              <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/80 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => onSelectEntity("APEX")}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    entity === "APEX"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Apex Bank
                </button>
                <button
                  type="button"
                  onClick={() => onSelectEntity("MERIDIAN")}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    entity === "MERIDIAN"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Meridian Fund
                </button>
              </div>
            )}

            {/* Quiet Valuation Day Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDayMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer num"
              >
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <span>Day {state.simulationDay}</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {dayMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDayMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl p-2 z-40 space-y-1 text-xs">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Valuation Date
                    </div>
                    {QUICK_DAYS.map((d) => (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => {
                          setDayMenuOpen(false);
                          onSetDay(d.day, true);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                          state.simulationDay === d.day
                            ? "bg-slate-900 text-white font-semibold"
                            : "hover:bg-slate-100 text-slate-700"
                        }`}
                      >
                        <span className="num font-semibold">{d.label}</span>
                        <span
                          className={`text-[10px] ${
                            state.simulationDay === d.day ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {d.note}
                        </span>
                      </button>
                    ))}
                    <div className="pt-1 mt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setDayMenuOpen(false);
                          onResetDay0();
                        }}
                        className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-left text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Workspace to Day 0</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onExitToDemo}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Return to Guided Demo View"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Demo Mode</span>
            </button>
          </div>
        </div>
      </header>

      {/* Clean Toast Notification */}
      {notice && (
        <div className="max-w-6xl w-full mx-auto px-5 pt-4">
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
              notice.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <span className="flex items-center gap-2">
              {notice.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{notice.text}</span>
            </span>
            <button
              type="button"
              onClick={onDismissNotice}
              className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-7">{children}</main>
    </div>
  );
}
