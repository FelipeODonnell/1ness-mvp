import { X } from "lucide-react";
import { useEffect } from "react";
import type { AppStateSnapshot, PersonaId, ProductType } from "../../shared/types.ts";
import { TradeCaptureView } from "./TradeCaptureView.tsx";

export function NewTradeModal({
  open,
  onClose,
  state,
  persona,
  initialProduct,
  onActionDone,
  onError,
  onSwitchPersona,
}: {
  open: boolean;
  onClose: () => void;
  state: AppStateSnapshot;
  persona: PersonaId;
  initialProduct?: ProductType;
  onActionDone: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
  onSwitchPersona: (p: PersonaId) => void;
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-2.5 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="t-canvas border t-border-strong rounded-xl shadow-2xl w-[96vw] max-w-7xl max-h-[93vh] flex flex-col overflow-hidden">
        <div className="t-header px-5 py-3 flex items-center justify-between border-b t-border shrink-0">
          <div>
            <div className="text-sm font-bold tracking-tight t-heading">
              New OTC Derivative Trade Ticket &mdash; Complete Term Sheet
            </div>
            <div className="text-[11px] opacity-80">
              All Trader Inputs, Auto-Filled Defaults, Day-Count Conventions, CSA Margin Links &amp; Guided Legal Clauses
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

        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          <TradeCaptureView
            state={state}
            persona={persona}
            initialProduct={initialProduct}
            onSwitchPersona={onSwitchPersona}
            onError={onError}
            onActionDone={async (msg) => {
              await onActionDone(msg);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
