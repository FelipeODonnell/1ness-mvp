import { ArrowUpRight, Sparkles } from "lucide-react";
import { PERSONAS } from "../../shared/defaults.ts";
import type { PersonaId } from "../../shared/types.ts";

export function TopBar({
  persona,
  onSelectPersona,
  onOpenProductView,
}: {
  persona: PersonaId;
  onSelectPersona: (p: PersonaId) => void;
  onOpenProductView?: () => void;
}) {
  return (
    <header className="t-header">
      <div className="max-w-[1620px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Clean Brand Identity */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded font-extrabold text-sm flex items-center justify-center tracking-tight bg-white text-[#16243E]">
            1N
          </div>
          <div>
            <div className="font-bold text-base leading-none tracking-tight flex items-center gap-2">
              <span>1ness</span>
            </div>
            <div className="text-[11px] opacity-75 mt-0.5">
              OTC Derivatives Post-Trade Platform
            </div>
          </div>
        </div>

        {/* Clean Controls: Standalone Product Switch + 5-Persona View Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenProductView && (
            <button
              type="button"
              onClick={onOpenProductView}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition cursor-pointer"
            >
              <span>Product View</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="inline-flex flex-wrap rounded-md bg-black/30 p-0.5 border border-white/15">
            {(Object.keys(PERSONAS) as PersonaId[]).map((pid) => {
              const p = PERSONAS[pid];
              const active = persona === pid;
              const isAdmin = pid === "admin";
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => onSelectPersona(pid)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                    active
                      ? isAdmin
                        ? "bg-amber-400 text-slate-950 font-bold"
                        : "bg-white text-[#16243E] shadow-xs"
                      : isAdmin
                      ? "text-[#FF9900] hover:bg-white/10"
                      : "text-white/85 hover:bg-white/10"
                  }`}
                >
                  {isAdmin && <Sparkles className="w-3 h-3" />}
                  {p.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}
