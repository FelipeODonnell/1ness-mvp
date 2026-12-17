import {
  ArrowRight,
  CalendarClock,
  Compass,
  Edit3,
  FileCheck2,
  Layers,
  Plus,
  Scale,
  Settings,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import type { AppStateSnapshot, PersonaId } from "../../shared/types.ts";

export type NavTab =
  | "admin"
  | "blotter"
  | "affirmation"
  | "cashflows"
  | "margin"
  | "settlement"
  | "clock"
  | "defaults"
  | "ledger";

export type WorkflowFunctionId =
  | "enter_trade"
  | "edit_cancel_pending"
  | "affirm_trade"
  | "portfolio_margin"
  | "trade_cashflows"
  | "partial_unwind"
  | "dual_auth_settlement"
  | "adjust_day"
  | "defaults_limits";

const PAGE_TOUR_INFO: Record<
  NavTab,
  {
    title: string;
    bullets: string[];
  }
> = {
  admin: {
    title: "Admin Executive Overview",
    bullets: [
      "Summarizes how 1ness handles OTC swaps, options, IRS & swaptions across 7 post-trade steps.",
      "Shows what each operational desk view does and how information flows between them.",
    ],
  },
  blotter: {
    title: "Live Position & P&L Blotter",
    bullets: [
      "Select any row via Set Active to track its 7-step stage & Day in the left Active Trade panel.",
      "Front Office enters New Trades, uses Action (Edit / Cancel) on pending tickets, or proposes unwinds.",
    ],
  },
  affirmation: {
    title: "Middle Office Affirmation Inbox",
    bullets: [
      "Counterparty Middle Office reviews bilateral terms & Company Default deviations before clicking Affirm.",
      "Escalates valuation price breaks back to Front Office without leaving the shared contract.",
    ],
  },
  cashflows: {
    title: "Layer 1 • Trade-Level Cashflows",
    bullets: [
      "Administers upfront fee gates, dividends, stock splits, partial closes, and quarterly resets per trade.",
      "Operates independently from Layer 2 Portfolio Margin.",
    ],
  },
  margin: {
    title: "Layer 2 • Portfolio CSA Margin",
    bullets: [
      "Aggregates whole-book unrealized MTM vs. $0 Threshold, $250,000 MTA, and $10,000 rounding.",
      "Handles Split Disputes, haircuts, overnight interest, and Wrong-Way Risk blocks.",
    ],
  },
  settlement: {
    title: "Atomic PvP Settlement & Ledger",
    bullets: [
      "Requires Dual Authorization from both institutions to release cash and excess collateral simultaneously.",
      "Logs every block to a SHA-256 hash-chained ledger with CFTC/EMIR reporting.",
    ],
  },
  clock: {
    title: "Lifecycle Day Control",
    bullets: [
      "Adjust the active simulation day (Day 0 – Day 365) with slider or 1-click Milestone Cards.",
      "Automatically updates daily Actual/360 financing accruals and scenario spot marks.",
    ],
  },
  defaults: {
    title: "Company Defaults & Private Limits",
    bullets: [
      "Configure Legal-approved defaults (85% div, Actual/360, disruption fallbacks) to avoid mis-booking.",
      "Update private counterparty & single-stock limits used in Step 1 Pre-Trade Credit checks.",
    ],
  },
  ledger: {
    title: "Shared Immutable Contract Ledger",
    bullets: [
      "Inspect cryptographic SHA-256 audit entries and download CSV trails.",
    ],
  },
};

const WORKFLOW_FUNCTIONS: Array<{
  id: WorkflowFunctionId;
  label: string;
  roleTag: string;
  desc: string;
  icon: any;
}> = [
  {
    id: "enter_trade",
    label: "Enter New Trade",
    roleTag: "Apex Trading",
    desc: "Open focused Term Sheet with private credit gate & defaults",
    icon: Plus,
  },
  {
    id: "edit_cancel_pending",
    label: "Edit / Cancel Pending Trade",
    roleTag: "Apex Trading",
    desc: "Amend size/spread or cancel prior to Middle Office affirmation",
    icon: Edit3,
  },
  {
    id: "affirm_trade",
    label: "Affirm & Deviation Check",
    roleTag: "Meridian MO",
    desc: "Review economics, approve deviations & lock shared contract",
    icon: FileCheck2,
  },
  {
    id: "portfolio_margin",
    label: "Portfolio CSA Margin & IM",
    roleTag: "Apex MO",
    desc: "Evaluate whole-book VM calls, Split Disputes & WWR haircuts",
    icon: Scale,
  },
  {
    id: "trade_cashflows",
    label: "Dividends, Splits & Resets",
    roleTag: "Meridian MO",
    desc: "Execute Layer 1 trade cashflows & quarterly resets",
    icon: Layers,
  },
  {
    id: "partial_unwind",
    label: "Propose Partial Early Unwind",
    roleTag: "Meridian Trading",
    desc: "Exit part of an open swap on the Live Position Blotter",
    icon: TrendingUp,
  },
  {
    id: "dual_auth_settlement",
    label: "Dual-Auth Atomic Settlement",
    roleTag: "Apex MO",
    desc: "Sign PvP reset payouts & simultaneous margin releases",
    icon: Zap,
  },
  {
    id: "adjust_day",
    label: "Adjust Trade Lifecycle Day",
    roleTag: "Clock Control",
    desc: "Move freely between Day 0 and Day 365 valuation dates",
    icon: CalendarClock,
  },
  {
    id: "defaults_limits",
    label: "Company Defaults & Limits",
    roleTag: "Apex MO",
    desc: "Inspect private credit limits & Legal clause defaults",
    icon: Settings,
  },
];

const USER_VIEWS: Array<{ id: PersonaId; label: string; desc: string }> = [
  {
    id: "admin",
    label: "Admin Overview",
    desc: "Executive summary of platform architecture, 7 steps & desk links",
  },
  {
    id: "apex_fo",
    label: "Apex Trading (Front Office)",
    desc: "Books trades, runs hidden credit checks & edits/cancels pending tickets",
  },
  {
    id: "apex_mo",
    label: "Apex Middle Office",
    desc: "Runs Portfolio Margin, approves unwinds, manages defaults & PvP auth",
  },
  {
    id: "meridian_fo",
    label: "Meridian Trading (Front Office)",
    desc: "Monitors live risk/MTM & proposes Partial Early Unwinds",
  },
  {
    id: "meridian_mo",
    label: "Meridian Middle Office",
    desc: "Affirms contracts, executes Layer 1 cashflows & dual-auth PvP",
  },
];

export function GuidedTourCard({
  state,
  activeTab,
  onLaunchFunction,
  onSelectPersona,
}: {
  state: AppStateSnapshot;
  activeTab: NavTab;
  onLaunchFunction: (fnId: WorkflowFunctionId) => void;
  onSelectPersona: (p: PersonaId) => void;
}) {
  const pageInfo = PAGE_TOUR_INFO[activeTab];

  return (
    <aside className="t-surface border shadow-xs p-3.5 space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b t-border">
        <div className="flex items-center gap-1.5 font-bold t-heading">
          <Compass className="w-4 h-4 shrink-0" />
          <span>Guided Tour</span>
        </div>
        <span className="text-[10px] font-semibold t-muted">Roles &amp; Functions</span>
      </div>

      {/* Current Screen Explanation */}
      <div className="space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider t-muted">
          Current View &bull; {pageInfo.title}
        </div>
        <ul className="space-y-1 text-[11px] t-text leading-snug">
          {pageInfo.bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <span className="t-heading font-bold shrink-0">&bull;</span>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Workflow Functions (1-Click Launchers) */}
      <div className="pt-2 border-t t-border space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider t-muted">
          Workflow Functions (Click to Open)
        </div>
        <div className="space-y-1">
          {WORKFLOW_FUNCTIONS.map((fn) => {
            const Icon = fn.icon;
            return (
              <button
                key={fn.id}
                type="button"
                onClick={() => onLaunchFunction(fn.id)}
                className="w-full text-left rounded border t-btn-secondary p-2 transition flex items-center justify-between gap-2 cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 t-heading shrink-0" />
                    <span className="font-bold text-[11px] t-text truncate">{fn.label}</span>
                  </div>
                  <div className="text-[10px] t-muted truncate pl-5">{fn.desc}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="px-1.5 py-0.5 rounded t-subtle border text-[9px] font-bold t-heading">
                    {fn.roleTag}
                  </span>
                  <ArrowRight className="w-3 h-3 t-muted group-hover:translate-x-0.5 transition" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* User Roles & Views Directory */}
      <div className="pt-2 border-t t-border space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider t-muted flex items-center gap-1">
          <Users className="w-3 h-3" />
          User Roles &amp; Views
        </div>
        <div className="space-y-1">
          {USER_VIEWS.map((uv) => {
            const isCurrent = state.persona.id === uv.id;
            return (
              <button
                key={uv.id}
                type="button"
                onClick={() => onSelectPersona(uv.id)}
                className={`w-full text-left rounded border px-2.5 py-1.5 transition cursor-pointer ${
                  isCurrent ? "t-btn-primary border-transparent" : "t-subtle hover:opacity-90"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span>{uv.label}</span>
                  {isCurrent && (
                    <span className="text-[9px] uppercase tracking-wider opacity-90">Active</span>
                  )}
                </div>
                <div className={`text-[10px] leading-snug ${isCurrent ? "opacity-90" : "t-muted"}`}>
                  {uv.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
