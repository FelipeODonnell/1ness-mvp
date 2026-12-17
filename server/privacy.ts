import type {
  CompanyDefaultProfile,
  PersonaInfo,
  PrivateCreditLimit,
  TradeRecord,
} from "../shared/types.ts";

/**
 * Strips strictly private internal data (internal credit ceilings, utilization figures,
 * internal credit review reasons) from any entity other than the owner.
 */
export function filterTradesForPersona(trades: TradeRecord[], persona: PersonaInfo): TradeRecord[] {
  if (persona.role === "ADMIN") {
    return trades;
  }
  return trades
    .filter((t) => t.partyA === persona.entity || t.partyB === persona.entity)
    .map((t) => {
      const isInitiatorOwner = t.initiatorEntity === persona.entity;
      if (isInitiatorOwner) {
        return t;
      }
      // Counterparty NEVER sees internal credit thresholds, stock caps, or credit notes
      return {
        ...t,
        creditReason:
          t.creditStatus === "Review Required" || t.status === "Pending Credit Approval"
            ? "Pending internal counterparty credit clearance"
            : undefined,
      };
    });
}

export function filterCreditLimitsForPersona(
  limits: PrivateCreditLimit[],
  persona: PersonaInfo
): PrivateCreditLimit[] {
  if (persona.role === "ADMIN") return limits;
  return limits.filter((l) => l.ownerEntity === persona.entity);
}

export function filterCompanyDefaultsForPersona(
  defaults: CompanyDefaultProfile[],
  persona: PersonaInfo
): CompanyDefaultProfile[] {
  if (persona.role === "ADMIN") return defaults;
  return defaults.filter((d) => d.ownerEntity === persona.entity);
}

export function assertMiddleOffice(persona: PersonaInfo, actionLabel: string): void {
  if (persona.role !== "MIDDLE_OFFICE") {
    throw new Error(
      `Role isolation enforcement: ${actionLabel} requires a Middle Office / Operations view (current view: ${persona.roleLabel}).`
    );
  }
}

export function assertFrontOffice(persona: PersonaInfo, actionLabel: string): void {
  if (persona.role !== "FRONT_OFFICE") {
    throw new Error(
      `Role isolation enforcement: ${actionLabel} requires a Front Office Trading Desk view (current view: ${persona.roleLabel}).`
    );
  }
}
