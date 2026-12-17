import { LayoutGrid, Lock, Monitor, Palette, Sparkles } from "lucide-react";
import { PERSONAS } from "../../shared/defaults.ts";
import type { PersonaId, ThemeId } from "../../shared/types.ts";

const THEMES: Array<{ id: ThemeId; label: string; icon: any; title: string }> = [
  { id: "classic", label: "Classic", icon: LayoutGrid, title: "Institutional Navy Sidebar UX" },
  { id: "terminal", label: "Terminal", icon: Monitor, title: "Bloomberg Terminal Amber/Black UX" },
  { id: "nordic", label: "Nordic", icon: Palette, title: "Private Bank Forest Editorial UX" },
];

export function TopBar({
  persona,
  theme,
  onSelectPersona,
  onSelectTheme,
  onLock,
}: {
  persona: PersonaId;
  theme: ThemeId;
  onSelectPersona: (p: PersonaId) => void;
  onSelectTheme: (t: ThemeId) => void;
  onLock?: () => void;
}) {
  const isTerminal = theme === "terminal";

  return (
    <header className="t-header">
      <div className="max-w-[1460px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Clean Brand Identity */}
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded font-extrabold text-sm flex items-center justify-center tracking-tight ${
              isTerminal
                ? "bg-[#FF9900] text-black font-mono"
                : "bg-white text-[#16243E]"
            }`}
          >
            1N
          </div>
          <div>
            <div className={`font-bold text-base leading-none tracking-tight flex items-center gap-2 ${isTerminal ? "font-mono text-[#FF9900]" : ""}`}>
              <span>1ness</span>
            </div>
            <div className="text-[11px] opacity-75 mt-0.5">
              OTC Derivatives Post-Trade Platform
            </div>
          </div>
        </div>

        {/* Clean Controls: Theme Switcher + 5-Persona View Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-md bg-black/30 p-0.5 border border-white/15"
            title="Switch Theme & UX Layout"
          >
            {THEMES.map((t) => {
              const Icon = t.icon;
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  title={t.title}
                  onClick={() => onSelectTheme(t.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? isTerminal
                        ? "bg-[#FF9900] text-black font-bold"
                        : "bg-white text-[#16243E] shadow-xs"
                      : "text-white/80 hover:bg-white/10"
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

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
                      ? isTerminal
                        ? "bg-[#FF9900] text-black font-bold"
                        : isAdmin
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

          {onLock && (
            <button
              type="button"
              onClick={onLock}
              title="Lock Demo Session"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-black/30 border border-white/15 text-[11px] font-semibold text-white/85 hover:bg-white/10 transition cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>Lock</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
