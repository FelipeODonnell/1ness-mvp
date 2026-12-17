import { TRADE_STATUS_META } from "../../shared/defaults.ts";
import type { TradeStatus } from "../../shared/types.ts";

const STATUS_CLASS: Record<TradeStatus, string> = {
  Draft: "t-status-draft",
  "Pending Credit Approval": "t-status-credit",
  "Pending Affirmation": "t-status-affirm",
  "Pending Upfront Fee": "t-status-fee",
  Active: "t-status-active",
  "Partial Close Proposed": "t-status-partial",
  Disputed: "t-status-disputed",
  "Settled / Terminated": "t-status-settled",
};

export function StatusBadge({
  status,
  showActionHint = false,
}: {
  status: TradeStatus;
  showActionHint?: boolean;
}) {
  const meta = TRADE_STATUS_META[status] ?? {
    meaning: status,
    nextAction: "",
  };
  const cls = STATUS_CLASS[status] ?? "t-status-draft";

  return (
    <div className="inline-flex flex-col gap-0.5">
      <span
        title={`${meta.meaning} Next: ${meta.nextAction}`}
        className={`inline-flex items-center px-2.5 py-0.5 rounded border text-xs font-semibold w-fit ${cls}`}
      >
        {status}
      </span>
      {showActionHint && (
        <span className="text-[11px] t-muted leading-tight">{meta.nextAction}</span>
      )}
    </div>
  );
}
