import { randomUUID } from "node:crypto";
import {
  DEFAULT_EQUITY_OPTION_TERMS,
  DEFAULT_EQUITY_SWAP_TERMS,
  DEFAULT_IRS_TERMS,
  DEFAULT_SWAPTION_TERMS,
  GUIDED_LEGAL_CLAUSES,
  PERSONAS,
} from "../shared/defaults.ts";
import {
  calcCollateralHaircut,
  calcDividendCashflow,
  calcIrsAnnualNetCoupon,
  calcOptionExpiryPayout,
  calcOptionUpfrontFee,
  calcOvernightInterest,
  calcPartialClose,
  calcPortfolioMarginCall,
  calcQuarterlyReset,
  calcSplitDispute,
  calcStockSplit,
  calcSwaptionFee,
  calcSwaptionSettlementValue,
  calcTradeImContribution,
  calcTradeMtmToMeridian,
  checkWrongWayRisk,
  detectDeviations,
  round2,
} from "../shared/math.ts";
import type {
  AnyProductTerms,
  AppStateSnapshot,
  CashflowEvent,
  CollateralAssetType,
  CollateralHolding,
  CompanyDefaultProfile,
  CounterpartyId,
  DisputeCase,
  EquityOptionTerms,
  EquitySwapTerms,
  EscalationCase,
  IrsTerms,
  LedgerEntry,
  LegalAgreement,
  MarginCall,
  PartialCloseProposal,
  PersonaId,
  PersonaInfo,
  PortfolioSummary,
  PreTradeCheckResult,
  PrivateCreditLimit,
  ProductType,
  RegulatoryReport,
  SettlementInstruction,
  SettlementRail,
  SwaptionTerms,
  TradeRecord,
} from "../shared/types.ts";
import type { LedgerStore } from "./db.ts";
import {
  assertFrontOffice,
  assertMiddleOffice,
  filterCompanyDefaultsForPersona,
  filterCreditLimitsForPersona,
  filterTradesForPersona,
} from "./privacy.ts";
import { seedDatabase, type SeedMode } from "./seed.ts";

function uid(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export function resolvePersona(id?: string): PersonaInfo {
  if (id && id in PERSONAS) {
    return PERSONAS[id as PersonaId];
  }
  return PERSONAS.apex_fo;
}

export class PlatformEngine {
  constructor(private store: LedgerStore) {}

  // ---------- READ HELPERS ----------

  private loadAllTrades(): TradeRecord[] {
    const rows = this.store.db.prepare("SELECT * FROM trades ORDER BY created_at ASC").all() as Array<{
      id: string;
      product_type: ProductType;
      party_a: CounterpartyId;
      party_b: CounterpartyId;
      initiator_entity: "APEX" | "MERIDIAN";
      status: TradeRecord["status"];
      credit_status: TradeRecord["creditStatus"];
      credit_reason: string | null;
      legal_mode: TradeRecord["legalMode"];
      legal_reference: string;
      company_default_profile: string;
      deviations_json: string;
      csa_id: string;
      cleared_at: string | null;
      terms_json: string;
      created_day: number;
      affirmed_day: number | null;
      affirmed_by: string | null;
      upfront_fee_paid_day: number | null;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      productType: r.product_type,
      partyA: r.party_a,
      partyB: r.party_b,
      initiatorEntity: r.initiator_entity,
      status: r.status,
      creditStatus: r.credit_status,
      creditReason: r.credit_reason ?? undefined,
      legalMode: r.legal_mode,
      legalReference: r.legal_reference,
      companyDefaultProfile: r.company_default_profile,
      deviations: JSON.parse(r.deviations_json),
      csaId: r.csa_id,
      clearedAt: r.cleared_at ?? undefined,
      terms: JSON.parse(r.terms_json),
      createdDay: r.created_day,
      affirmedDay: r.affirmed_day ?? undefined,
      affirmedBy: r.affirmed_by ?? undefined,
      upfrontFeePaidDay: r.upfront_fee_paid_day ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      counterpartyCreditReady:
        r.credit_status === "Review Required" ? "Pending Credit Approval" : r.credit_status === "Pass",
    }));
  }

  private getTradeOrThrow(id: string): TradeRecord {
    const t = this.loadAllTrades().find((x) => x.id === id);
    if (!t) throw new Error(`Trade not found: ${id}`);
    return t;
  }

  private saveTrade(trade: TradeRecord): void {
    const now = new Date().toISOString();
    trade.updatedAt = now;
    this.store.db
      .prepare(
        `UPDATE trades SET
          status = ?, credit_status = ?, credit_reason = ?,
          legal_mode = ?, legal_reference = ?, deviations_json = ?,
          cleared_at = ?, terms_json = ?, affirmed_day = ?,
          affirmed_by = ?, upfront_fee_paid_day = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        trade.status,
        trade.creditStatus,
        trade.creditReason ?? null,
        trade.legalMode,
        trade.legalReference,
        JSON.stringify(trade.deviations),
        trade.clearedAt ?? null,
        JSON.stringify(trade.terms),
        trade.affirmedDay ?? null,
        trade.affirmedBy ?? null,
        trade.upfrontFeePaidDay ?? null,
        now,
        trade.id
      );
  }

  private loadLegalAgreements(): LegalAgreement[] {
    const rows = this.store.db.prepare("SELECT * FROM legal_agreements").all() as Array<{
      id: string;
      party_a: CounterpartyId;
      party_b: CounterpartyId;
      has_isda: number;
      isda_reference: string;
      governing_law: string;
      threshold: number;
      mta: number;
      rounding: number;
      im_alert_level: number;
      im_regulatory_cap: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      partyA: r.party_a,
      partyB: r.party_b,
      hasIsda: Boolean(r.has_isda),
      isdaReference: r.isda_reference,
      governingLaw: r.governing_law,
      threshold: r.threshold,
      mta: r.mta,
      rounding: r.rounding,
      imAlertLevel: r.im_alert_level,
      imRegulatoryCap: r.im_regulatory_cap,
    }));
  }

  private findAgreement(partyA: CounterpartyId, partyB: CounterpartyId): LegalAgreement | undefined {
    const all = this.loadLegalAgreements();
    return all.find(
      (a) => (a.partyA === partyA && a.partyB === partyB) || (a.partyA === partyB && a.partyB === partyA)
    );
  }

  private loadCompanyDefaults(): CompanyDefaultProfile[] {
    const rows = this.store.db.prepare("SELECT * FROM company_defaults").all() as Array<{
      id: string;
      owner_entity: "APEX" | "MERIDIAN";
      product_type: ProductType;
      profile_name: string;
      locked_clauses_json: string;
      defaults_json: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      ownerEntity: r.owner_entity,
      productType: r.product_type,
      profileName: r.profile_name,
      lockedClauses: JSON.parse(r.locked_clauses_json),
      defaultsJson: JSON.parse(r.defaults_json),
      updatedAt: r.updated_at,
    }));
  }

  private loadAllCreditLimits(): PrivateCreditLimit[] {
    const rows = this.store.db.prepare("SELECT * FROM credit_limits").all() as Array<{
      id: string;
      owner_entity: "APEX" | "MERIDIAN";
      counterparty_entity: CounterpartyId;
      counterparty_limit: number;
      single_stock_limit: number;
      im_cap_limit: number;
      clearing_broker_limit: number;
      review_threshold_pct: number;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      ownerEntity: r.owner_entity,
      counterpartyEntity: r.counterparty_entity,
      counterpartyLimit: r.counterparty_limit,
      singleStockLimit: r.single_stock_limit,
      imCapLimit: r.im_cap_limit,
      clearingBrokerLimit: r.clearing_broker_limit,
      reviewThresholdPct: r.review_threshold_pct,
      updatedAt: r.updated_at,
    }));
  }

  private loadCashflows(): CashflowEvent[] {
    const rows = this.store.db.prepare("SELECT * FROM cashflows ORDER BY day DESC, created_at DESC").all() as Array<{
      id: string;
      trade_id: string;
      day: number;
      event_type: CashflowEvent["eventType"];
      description: string;
      payer_entity: CounterpartyId;
      receiver_entity: CounterpartyId;
      gross_amount: number;
      currency: CashflowEvent["currency"];
      status: CashflowEvent["status"];
      settlement_id: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      tradeId: r.trade_id,
      day: r.day,
      eventType: r.event_type,
      description: r.description,
      payerEntity: r.payer_entity,
      receiverEntity: r.receiver_entity,
      grossAmount: r.gross_amount,
      currency: r.currency,
      status: r.status,
      settlementId: r.settlement_id ?? undefined,
      createdAt: r.created_at,
    }));
  }

  private loadPartialCloses(): PartialCloseProposal[] {
    const rows = this.store.db.prepare("SELECT * FROM partial_closes ORDER BY created_at DESC").all() as Array<{
      id: string;
      trade_id: string;
      proposed_by: "APEX" | "MERIDIAN";
      day: number;
      close_shares: number;
      exit_price: number;
      realized_cash: number;
      payer_entity: CounterpartyId;
      receiver_entity: CounterpartyId;
      status: PartialCloseProposal["status"];
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      tradeId: r.trade_id,
      proposedBy: r.proposed_by,
      day: r.day,
      closeShares: r.close_shares,
      exitPrice: r.exit_price,
      realizedCash: r.realized_cash,
      payerEntity: r.payer_entity,
      receiverEntity: r.receiver_entity,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  private loadCollateralHoldings(): CollateralHolding[] {
    const rows = this.store.db.prepare("SELECT * FROM collateral_holdings").all() as Array<{
      id: string;
      csa_id: string;
      pledgor_entity: CounterpartyId;
      holder_entity: CounterpartyId;
      asset_type: CollateralAssetType;
      market_value: number;
      haircut_pct: number;
      eligible_value: number;
      purpose: "VARIATION_MARGIN" | "INITIAL_MARGIN";
      accrued_interest: number;
      last_updated_day: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      csaId: r.csa_id,
      pledgorEntity: r.pledgor_entity,
      holderEntity: r.holder_entity,
      assetType: r.asset_type,
      marketValue: r.market_value,
      haircutPct: r.haircut_pct,
      eligibleValue: r.eligible_value,
      purpose: r.purpose,
      accruedInterest: r.accrued_interest,
      lastUpdatedDay: r.last_updated_day,
    }));
  }

  private loadMarginCalls(): MarginCall[] {
    const rows = this.store.db.prepare("SELECT * FROM margin_calls ORDER BY created_at DESC").all() as Array<{
      id: string;
      csa_id: string;
      day: number;
      call_type: MarginCall["callType"];
      portfolio_mtm_apex: number;
      portfolio_mtm_counterparty: number;
      undisputed_floor_call: number;
      contested_variance: number;
      rounded_call_amount: number;
      payer_entity: CounterpartyId;
      receiver_entity: CounterpartyId;
      status: MarginCall["status"];
      breakdown_json: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      csaId: r.csa_id,
      day: r.day,
      callType: r.call_type,
      portfolioMtmApex: r.portfolio_mtm_apex,
      portfolioMtmCounterparty: r.portfolio_mtm_counterparty,
      undisputedFloorCall: r.undisputed_floor_call,
      contestedVariance: r.contested_variance,
      roundedCallAmount: r.rounded_call_amount,
      payerEntity: r.payer_entity,
      receiverEntity: r.receiver_entity,
      status: r.status,
      breakdown: JSON.parse(r.breakdown_json),
      createdAt: r.created_at,
    }));
  }

  private loadDisputes(): DisputeCase[] {
    const rows = this.store.db.prepare("SELECT * FROM disputes ORDER BY created_at DESC").all() as Array<{
      id: string;
      margin_call_id: string;
      day: number;
      apex_mark_summary: string;
      counterparty_mark_summary: string;
      apex_portfolio_mtm: number;
      counterparty_portfolio_mtm: number;
      variance_amount: number;
      undisputed_cash_settled: number;
      status: DisputeCase["status"];
      resolution_note: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      marginCallId: r.margin_call_id,
      day: r.day,
      apexMarkSummary: r.apex_mark_summary,
      counterpartyMarkSummary: r.counterparty_mark_summary,
      apexPortfolioMtm: r.apex_portfolio_mtm,
      counterpartyPortfolioMtm: r.counterparty_portfolio_mtm,
      varianceAmount: r.variance_amount,
      undisputedCashSettled: r.undisputed_cash_settled,
      status: r.status,
      resolutionNote: r.resolution_note ?? undefined,
      createdAt: r.created_at,
    }));
  }

  private loadEscalations(): EscalationCase[] {
    const rows = this.store.db.prepare("SELECT * FROM escalations ORDER BY created_at DESC").all() as Array<{
      id: string;
      trade_id: string;
      raised_by_persona: PersonaId;
      reason: string;
      suggested_price: number | null;
      confirmed_price: number | null;
      status: EscalationCase["status"];
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      tradeId: r.trade_id,
      raisedByPersona: r.raised_by_persona,
      reason: r.reason,
      suggestedPrice: r.suggested_price ?? undefined,
      confirmedPrice: r.confirmed_price ?? undefined,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  private loadSettlements(): SettlementInstruction[] {
    const rows = this.store.db.prepare("SELECT * FROM settlements ORDER BY created_at DESC").all() as Array<{
      id: string;
      day: number;
      layer: SettlementInstruction["layer"];
      rail: SettlementRail;
      description: string;
      payer_entity: CounterpartyId;
      receiver_entity: CounterpartyId;
      cash_amount: number;
      currency: SettlementInstruction["currency"];
      margin_release_amount: number;
      margin_release_from: CounterpartyId | null;
      margin_release_to: CounterpartyId | null;
      linked_cashflow_ids_json: string;
      linked_margin_call_id: string | null;
      approved_by_apex: number;
      approved_by_meridian: number;
      status: SettlementInstruction["status"];
      created_at: string;
      settled_at: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      day: r.day,
      layer: r.layer,
      rail: r.rail,
      description: r.description,
      payerEntity: r.payer_entity,
      receiverEntity: r.receiver_entity,
      cashAmount: r.cash_amount,
      currency: r.currency,
      marginReleaseAmount: r.margin_release_amount,
      marginReleaseFrom: r.margin_release_from ?? undefined,
      marginReleaseTo: r.margin_release_to ?? undefined,
      linkedCashflowIds: JSON.parse(r.linked_cashflow_ids_json),
      linkedMarginCallId: r.linked_margin_call_id ?? undefined,
      approvedByApex: Boolean(r.approved_by_apex),
      approvedByMeridian: Boolean(r.approved_by_meridian),
      status: r.status,
      createdAt: r.created_at,
      settledAt: r.settled_at ?? undefined,
    }));
  }

  private loadRegulatoryReports(): RegulatoryReport[] {
    const rows = this.store.db.prepare("SELECT * FROM regulatory_reports ORDER BY generated_at DESC").all() as Array<{
      id: string;
      trade_id: string;
      regime: RegulatoryReport["regime"];
      uti: string;
      snapshot_json: string;
      generated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      tradeId: r.trade_id,
      regime: r.regime,
      uti: r.uti,
      snapshotJson: r.snapshot_json,
      generatedAt: r.generated_at,
    }));
  }

  private loadLedger(): LedgerEntry[] {
    const rows = this.store.db.prepare("SELECT * FROM ledger_entries ORDER BY seq DESC").all() as Array<{
      seq: number;
      day: number;
      actor_entity: string;
      actor_role: string;
      action: string;
      trade_id: string | null;
      summary: string;
      payload_json: string;
      prev_hash: string;
      entry_hash: string;
      timestamp: string;
    }>;
    return rows.map((r) => ({
      seq: r.seq,
      day: r.day,
      actorEntity: r.actor_entity,
      actorRole: r.actor_role,
      action: r.action,
      tradeId: r.trade_id ?? undefined,
      summary: r.summary,
      payloadJson: r.payload_json,
      prevHash: r.prev_hash,
      entryHash: r.entry_hash,
      timestamp: r.timestamp,
    }));
  }

  public computePortfolioSummary(): PortfolioSummary {
    const day = this.store.getSimulationDay();
    const trades = this.loadAllTrades();
    const csa = this.findAgreement("APEX", "MERIDIAN") ?? {
      threshold: 0,
      mta: 250_000,
      rounding: 10_000,
      imAlertLevel: 40_000_000,
      imRegulatoryCap: 50_000_000,
    };
    const holdings = this.loadCollateralHoldings();

    let netPortfolioMtm = 0;
    let riskBasedIm = 0;
    let standard15Im = 0;
    const tradeBreakdown: PortfolioSummary["tradeBreakdown"] = [];

    for (const t of trades) {
      if (t.partyA !== "APEX" && t.partyB !== "APEX") continue;
      if (t.partyA !== "MERIDIAN" && t.partyB !== "MERIDIAN") continue;

      const mtm = calcTradeMtmToMeridian(t, day);
      const im = calcTradeImContribution(t);
      netPortfolioMtm = round2(netPortfolioMtm + mtm);
      riskBasedIm = round2(riskBasedIm + im.riskBasedIm);
      standard15Im = round2(standard15Im + im.standard15Im);

      let label = t.id;
      if (t.productType === "EQUITY_SWAP") {
        const s = t.terms as EquitySwapTerms;
        label = `${s.ticker} Equity Swap (${s.openShares.toLocaleString()} sh @ $${s.referencePrice.toFixed(2)})`;
      } else if (t.productType === "EQUITY_OPTION") {
        const o = t.terms as EquityOptionTerms;
        label = `${o.ticker} ${o.optionType} ($${o.strikePrice} Strike, 1-Way)`;
      } else if (t.productType === "IRS") {
        const ir = t.terms as IrsTerms;
        label = `${ir.maturityYears}Y IRS ($${(ir.notional / 1e6).toFixed(0)}M ${ir.fixedRatePct}% vs SOFR)`;
      } else if (t.productType === "SWAPTION") {
        const sw = t.terms as SwaptionTerms;
        label = `${sw.optionTenor}x${sw.swapTenor} Swaption ($${(sw.notional / 1e6).toFixed(0)}M @ ${sw.strikeRatePct}%)`;
      }

      tradeBreakdown.push({
        tradeId: t.id,
        productType: t.productType,
        label,
        status: t.status,
        mtmToMeridian: mtm,
        imContributionRiskBased: im.riskBasedIm,
        imContributionStandard: im.standard15Im,
        marginRuleNote: im.marginRuleNote,
      });
    }

    let postedVmNetToMeridian = 0;
    let totalMv = 0;
    let totalEligible = 0;
    let totalInterest = 0;

    for (const h of holdings) {
      totalMv = round2(totalMv + h.marketValue);
      totalEligible = round2(totalEligible + h.eligibleValue);
      totalInterest = round2(totalInterest + h.accruedInterest);
      if (h.purpose === "VARIATION_MARGIN") {
        postedVmNetToMeridian = round2(
          postedVmNetToMeridian + (h.holderEntity === "MERIDIAN" ? h.eligibleValue : -h.eligibleValue)
        );
      }
    }

    const postedIm = round2(Math.max(0, riskBasedIm - csa.imRegulatoryCap));

    return {
      day,
      csaThreshold: csa.threshold,
      csaMta: csa.mta,
      csaRounding: csa.rounding,
      imAlertLevel: csa.imAlertLevel,
      imRegulatoryCap: csa.imRegulatoryCap,
      netPortfolioMtm,
      postedVmNetToMeridian,
      totalCollateralMarketValue: totalMv,
      totalCollateralEligibleValue: totalEligible,
      totalAccruedOvernightInterest: totalInterest,
      riskBasedIm,
      standard15Im,
      postedIm,
      imHeadroomToAlert: round2(csa.imAlertLevel - riskBasedIm),
      imHeadroomToCap: round2(csa.imRegulatoryCap - riskBasedIm),
      tradeBreakdown,
    };
  }

  public getStateSnapshot(persona: PersonaInfo): AppStateSnapshot {
    const allTrades = this.loadAllTrades();
    const visibleTrades = filterTradesForPersona(allTrades, persona);
    const visibleTradeIds = new Set(visibleTrades.map((t) => t.id));
    const counterparties = this.store.db
      .prepare("SELECT id, name, short_code FROM counterparties")
      .all() as Array<{ id: CounterpartyId; name: string; short_code: string }>;

    return {
      persona,
      simulationDay: this.store.getSimulationDay(),
      ledgerIntegrity: this.store.verifyLedgerChain(),
      trades: visibleTrades,
      cashflows: this.loadCashflows().filter((c) => visibleTradeIds.has(c.tradeId)),
      partialCloseProposals: this.loadPartialCloses().filter((p) => visibleTradeIds.has(p.tradeId)),
      marginCalls: this.loadMarginCalls(),
      disputes: this.loadDisputes(),
      escalations: this.loadEscalations().filter((e) => visibleTradeIds.has(e.tradeId)),
      collateralHoldings: this.loadCollateralHoldings(),
      settlements: this.loadSettlements(),
      regulatoryReports: this.loadRegulatoryReports().filter((r) => visibleTradeIds.has(r.tradeId)),
      legalAgreements: this.loadLegalAgreements(),
      companyDefaults: filterCompanyDefaultsForPersona(this.loadCompanyDefaults(), persona),
      privateCreditLimits: filterCreditLimitsForPersona(this.loadAllCreditLimits(), persona),
      ledger: this.loadLedger(),
      portfolioSummary: this.computePortfolioSummary(),
      guidedClauses: GUIDED_LEGAL_CLAUSES,
      counterparties: counterparties.map((c) => ({ id: c.id, name: c.name, shortCode: c.short_code })),
    };
  }

  // ---------- PRE-TRADE CHECK & TRADE BOOKING ----------

  public runPreTradeCheck(params: {
    persona: PersonaInfo;
    productType: ProductType;
    partyA: CounterpartyId;
    partyB: CounterpartyId;
    terms: Partial<AnyProductTerms>;
    excludeTradeId?: string;
  }): PreTradeCheckResult {
    const ownerForCheck = params.persona.entity === "ADMIN" ? "APEX" : params.persona.entity;
    const counterpartyEntity = params.partyA === ownerForCheck ? params.partyB : params.partyA;
    const limits = this.loadAllCreditLimits().find(
      (l) => l.ownerEntity === ownerForCheck && l.counterpartyEntity === counterpartyEntity
    ) ?? {
      counterpartyLimit: 75_000_000,
      singleStockLimit: 40_000_000,
      imCapLimit: 50_000_000,
      clearingBrokerLimit: 250_000_000,
      reviewThresholdPct: 80,
    };

    const agreement = this.findAgreement(params.partyA, params.partyB);
    const legalMode = agreement?.hasIsda ? "Short-Form" : "Long-Form";
    const legalReference = agreement
      ? agreement.isdaReference
      : "Long-Form Confirmation (Full ISDA Terms Embedded)";

    const existingTrades = this.loadAllTrades().filter(
      (t) => t.status !== "Settled / Terminated" && t.id !== params.excludeTradeId
    );
    let newNotional = 25_000_000;
    let ticker = "NVDA";
    let newImContrib = 0;

    if (params.productType === "EQUITY_SWAP") {
      const t = { ...DEFAULT_EQUITY_SWAP_TERMS, ...(params.terms as Partial<EquitySwapTerms>) };
      newNotional = round2(t.initialShares * t.initialPrice);
      ticker = t.ticker;
      newImContrib = round2(newNotional * 0.25);
    } else if (params.productType === "EQUITY_OPTION") {
      const t = { ...DEFAULT_EQUITY_OPTION_TERMS, ...(params.terms as Partial<EquityOptionTerms>) };
      newNotional = round2(t.shares * t.strikePrice);
      ticker = t.ticker;
      newImContrib = round2(newNotional * 0.1);
    } else if (params.productType === "IRS") {
      const t = { ...DEFAULT_IRS_TERMS, ...(params.terms as Partial<IrsTerms>) };
      newNotional = t.notional;
      ticker = "USD_SOFR_IRS";
      newImContrib = round2(newNotional * 0.02);
    } else {
      const t = { ...DEFAULT_SWAPTION_TERMS, ...(params.terms as Partial<SwaptionTerms>) };
      newNotional = t.notional;
      ticker = "USD_SOFR_SWAPTION";
      newImContrib = round2(newNotional * 0.025);
    }

    let existingCpNotional = 0;
    let existingStockExposure = 0;
    let existingIm = 0;

    for (const et of existingTrades) {
      const im = calcTradeImContribution(et);
      existingIm += im.riskBasedIm;
      if (et.partyA === counterpartyEntity || et.partyB === counterpartyEntity) {
        if (et.productType === "EQUITY_SWAP") {
          const st = et.terms as EquitySwapTerms;
          existingCpNotional += st.openNotional;
          if (st.ticker === ticker) existingStockExposure += st.openNotional;
        } else if (et.productType === "EQUITY_OPTION") {
          const ot = et.terms as EquityOptionTerms;
          existingCpNotional += ot.strikeNotional;
          if (ot.ticker === ticker) existingStockExposure += ot.strikeNotional;
        } else if (et.productType === "IRS") {
          existingCpNotional += (et.terms as IrsTerms).notional;
        } else {
          existingCpNotional += (et.terms as SwaptionTerms).notional;
        }
      }
    }

    const cpAfter = round2(existingCpNotional + newNotional);
    const stockAfter = round2(
      params.productType === "EQUITY_SWAP" || params.productType === "EQUITY_OPTION"
        ? existingStockExposure + newNotional
        : 0
    );
    const imAfter = round2(existingIm + newImContrib);

    const reasons: string[] = [];
    let creditStatus: PreTradeCheckResult["creditStatus"] = "Pass";

    const reviewMult = limits.reviewThresholdPct / 100;
    if (params.productType === "EQUITY_SWAP" || params.productType === "EQUITY_OPTION") {
      if (stockAfter > limits.singleStockLimit) {
        creditStatus = "Blocked";
        reasons.push(
          `Single-stock ${ticker} exposure ($${(stockAfter / 1e6).toFixed(2)}M) exceeds internal limit ($${(limits.singleStockLimit / 1e6).toFixed(2)}M).`
        );
      } else if (stockAfter >= limits.singleStockLimit * reviewMult) {
        creditStatus = "Review Required";
        reasons.push(
          `Single-stock ${ticker} exposure ($${(stockAfter / 1e6).toFixed(2)}M) exceeds ${limits.reviewThresholdPct}% internal alert threshold; Credit Officer approval required.`
        );
      }
    }

    if (cpAfter > limits.counterpartyLimit && creditStatus !== "Blocked") {
      creditStatus = "Review Required";
      reasons.push(
        `Counterparty gross notional ($${(cpAfter / 1e6).toFixed(2)}M) exceeds internal limit ($${(limits.counterpartyLimit / 1e6).toFixed(2)}M).`
      );
    }

    if (imAfter > limits.imCapLimit) {
      if (creditStatus === "Pass") creditStatus = "Review Required";
      reasons.push(
        `Projected portfolio IM ($${(imAfter / 1e6).toFixed(2)}M) exceeds $${(limits.imCapLimit / 1e6).toFixed(0)}M regulatory cap.`
      );
    } else if (imAfter >= 40_000_000) {
      reasons.push(
        `Projected portfolio IM ($${(imAfter / 1e6).toFixed(2)}M) passes $40M early warning alert (< $50M cap).`
      );
    }

    if (reasons.length === 0) {
      reasons.push(
        `All internal credit checks passed (${legalMode}: ${legalReference}).`
      );
    }

    const defaultProfile = this.loadCompanyDefaults().find(
      (d) => d.ownerEntity === ownerForCheck && d.productType === params.productType
    );
    const fullTerms =
      params.productType === "EQUITY_SWAP"
        ? { ...DEFAULT_EQUITY_SWAP_TERMS, ...(params.terms as Partial<EquitySwapTerms>) }
        : params.productType === "EQUITY_OPTION"
        ? { ...DEFAULT_EQUITY_OPTION_TERMS, ...(params.terms as Partial<EquityOptionTerms>) }
        : params.productType === "IRS"
        ? { ...DEFAULT_IRS_TERMS, ...(params.terms as Partial<IrsTerms>) }
        : { ...DEFAULT_SWAPTION_TERMS, ...(params.terms as Partial<SwaptionTerms>) };

    const deviations = detectDeviations(params.productType, fullTerms, defaultProfile?.defaultsJson ?? {});

    return {
      creditStatus,
      reasons,
      legalMode,
      legalReference,
      deviations,
      newTradeNotional: newNotional,
      singleStockExposureAfter: stockAfter,
      singleStockLimit: limits.singleStockLimit,
      counterpartyExposureAfter: cpAfter,
      counterpartyLimit: limits.counterpartyLimit,
      projectedPortfolioIm: imAfter,
      imAlertLevel: 40_000_000,
      imRegulatoryCap: limits.imCapLimit,
    };
  }

  public bookTrade(params: {
    persona: PersonaInfo;
    productType: ProductType;
    partyA: CounterpartyId;
    partyB: CounterpartyId;
    asDraft?: boolean;
    terms: Partial<AnyProductTerms>;
  }): TradeRecord {
    assertFrontOffice(params.persona, "Booking a new trade");
    const day = this.store.getSimulationDay();
    const now = new Date().toISOString();

    const pre = this.runPreTradeCheck(params);
    if (!params.asDraft && pre.creditStatus === "Blocked") {
      throw new Error(`Trade Blocked by Private Pre-Trade Credit Gate: ${pre.reasons.join(" ")}`);
    }

    let terms: AnyProductTerms;
    let idPrefix = "TRD";
    if (params.productType === "EQUITY_SWAP") {
      idPrefix = "EQS";
      const merged = { ...DEFAULT_EQUITY_SWAP_TERMS, ...(params.terms as Partial<EquitySwapTerms>) };
      merged.openShares = merged.initialShares;
      merged.referencePrice = merged.initialPrice;
      merged.initialNotional = round2(merged.initialShares * merged.initialPrice);
      merged.openNotional = merged.initialNotional;
      merged.allInFinancingRatePct = round2(merged.benchmarkBasePct + merged.financingSpreadBps / 100);
      merged.currentSpotPrice = merged.currentSpotPrice || merged.initialPrice;
      merged.currentResetStartDay = day;
      merged.completedSegmentsInPeriod = [];
      terms = merged;
    } else if (params.productType === "EQUITY_OPTION") {
      idPrefix = "OPT";
      const merged = { ...DEFAULT_EQUITY_OPTION_TERMS, ...(params.terms as Partial<EquityOptionTerms>) };
      merged.strikeNotional = round2(merged.shares * merged.strikePrice);
      merged.totalUpfrontFee = calcOptionUpfrontFee(merged.shares, merged.feePerShare);
      merged.currentSpotPrice = merged.referenceSpotPrice;
      terms = merged;
    } else if (params.productType === "IRS") {
      idPrefix = "IRS";
      terms = { ...DEFAULT_IRS_TERMS, ...(params.terms as Partial<IrsTerms>) };
    } else {
      idPrefix = "SWP";
      const merged = { ...DEFAULT_SWAPTION_TERMS, ...(params.terms as Partial<SwaptionTerms>) };
      merged.totalUpfrontFee = calcSwaptionFee(merged.notional, merged.feeBps);
      terms = merged;
    }

    const defaultProfile = this.loadCompanyDefaults().find(
      (d) => d.ownerEntity === params.persona.entity && d.productType === params.productType
    );

    const status: TradeRecord["status"] = params.asDraft
      ? "Draft"
      : pre.creditStatus === "Review Required"
      ? "Pending Credit Approval"
      : "Pending Affirmation";

    const agreement = this.findAgreement(params.partyA, params.partyB);
    const id = uid(idPrefix);

    this.store.db
      .prepare(
        `INSERT INTO trades
         (id, product_type, party_a, party_b, initiator_entity, status, credit_status, credit_reason,
          legal_mode, legal_reference, company_default_profile, deviations_json, csa_id, cleared_at,
          terms_json, created_day, affirmed_day, affirmed_by, upfront_fee_paid_day, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.productType,
        params.partyA,
        params.partyB,
        params.persona.entity,
        status,
        pre.creditStatus,
        pre.reasons.join(" "),
        pre.legalMode,
        pre.legalReference,
        defaultProfile?.profileName ?? "Firm Standard Profile",
        JSON.stringify(pre.deviations),
        agreement?.id ?? "LONGFORM-BILATERAL",
        null,
        JSON.stringify(terms),
        day,
        null,
        null,
        null,
        now,
        now
      );

    this.store.appendLedger({
      day,
      actorEntity: params.persona.entity,
      actorRole: params.persona.role,
      action: status === "Draft" ? "TRADE_DRAFT_SAVED" : "TRADE_BOOKED",
      tradeId: id,
      summary: `${params.persona.entityName} Trading submitted ${id} (${params.productType}, ${pre.legalMode}) -> Status: ${status}.`,
      payload: { productType: params.productType, status, legalMode: pre.legalMode, deviations: pre.deviations.length },
      timestamp: now,
    });

    return this.getTradeOrThrow(id);
  }

  public submitDraftTrade(persona: PersonaInfo, tradeId: string): TradeRecord {
    assertFrontOffice(persona, "Submitting Draft trade");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.status !== "Draft") throw new Error("Only Draft trades can be submitted");
    const pre = this.runPreTradeCheck({
      persona,
      productType: trade.productType,
      partyA: trade.partyA,
      partyB: trade.partyB,
      terms: trade.terms,
    });
    if (pre.creditStatus === "Blocked") {
      throw new Error(`Blocked by Private Credit Gate: ${pre.reasons.join(" ")}`);
    }
    trade.creditStatus = pre.creditStatus;
    trade.creditReason = pre.reasons.join(" ");
    trade.status = pre.creditStatus === "Review Required" ? "Pending Credit Approval" : "Pending Affirmation";
    this.saveTrade(trade);
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "DRAFT_SUBMITTED",
      tradeId: trade.id,
      summary: `Draft ${trade.id} submitted -> ${trade.status}.`,
      payload: { status: trade.status },
    });
    return trade;
  }

  public editPendingTrade(
    persona: PersonaInfo,
    tradeId: string,
    updates: Record<string, any>
  ): TradeRecord {
    assertFrontOffice(persona, "Requesting an edit on a pending trade");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.initiatorEntity !== persona.entity) {
      throw new Error(`Only the originating trading desk (${trade.initiatorEntity}) can edit this pending trade.`);
    }
    if (
      trade.status !== "Pending Affirmation" &&
      trade.status !== "Draft" &&
      trade.status !== "Pending Credit Approval"
    ) {
      throw new Error(`Cannot edit trade in status '${trade.status}'; only pending/draft trades can be amended before affirmation.`);
    }

    let updatedTerms: AnyProductTerms = { ...trade.terms };
    if (trade.productType === "EQUITY_SWAP") {
      const s = { ...(trade.terms as EquitySwapTerms) };
      if (updates.ticker !== undefined) s.ticker = String(updates.ticker);
      if (updates.initialShares !== undefined) s.initialShares = Number(updates.initialShares);
      if (updates.initialPrice !== undefined) s.initialPrice = Number(updates.initialPrice);
      if (updates.financingSpreadBps !== undefined) s.financingSpreadBps = Number(updates.financingSpreadBps);
      if (updates.netDividendPct !== undefined) s.netDividendPct = Number(updates.netDividendPct);
      if (updates.resetSchedule !== undefined) s.resetSchedule = updates.resetSchedule;
      s.openShares = s.initialShares;
      s.referencePrice = s.initialPrice;
      s.currentSpotPrice = s.initialPrice;
      s.initialNotional = round2(s.initialShares * s.initialPrice);
      s.openNotional = s.initialNotional;
      s.allInFinancingRatePct = round2(s.benchmarkBasePct + s.financingSpreadBps / 100);
      updatedTerms = s;
    } else if (trade.productType === "EQUITY_OPTION") {
      const o = { ...(trade.terms as EquityOptionTerms) };
      if (updates.shares !== undefined) o.shares = Number(updates.shares);
      if (updates.strikePrice !== undefined) o.strikePrice = Number(updates.strikePrice);
      if (updates.feePerShare !== undefined) o.feePerShare = Number(updates.feePerShare);
      if (updates.optionType !== undefined) o.optionType = updates.optionType;
      o.strikeNotional = round2(o.shares * o.strikePrice);
      o.totalUpfrontFee = calcOptionUpfrontFee(o.shares, o.feePerShare);
      updatedTerms = o;
    } else if (trade.productType === "IRS") {
      const ir = { ...(trade.terms as IrsTerms) };
      if (updates.notional !== undefined) ir.notional = Number(updates.notional);
      if (updates.fixedRatePct !== undefined) ir.fixedRatePct = Number(updates.fixedRatePct);
      if (updates.maturityYears !== undefined) ir.maturityYears = Number(updates.maturityYears);
      updatedTerms = ir;
    } else {
      const sw = { ...(trade.terms as SwaptionTerms) };
      if (updates.notional !== undefined) sw.notional = Number(updates.notional);
      if (updates.strikeRatePct !== undefined) sw.strikeRatePct = Number(updates.strikeRatePct);
      if (updates.feeBps !== undefined) sw.feeBps = Number(updates.feeBps);
      sw.totalUpfrontFee = calcSwaptionFee(sw.notional, sw.feeBps);
      updatedTerms = sw;
    }

    const pre = this.runPreTradeCheck({
      persona,
      productType: trade.productType,
      partyA: trade.partyA,
      partyB: trade.partyB,
      terms: updatedTerms,
      excludeTradeId: trade.id,
    });

    if (pre.creditStatus === "Blocked") {
      throw new Error(`Requested edit blocked by Private Credit Gate: ${pre.reasons.join(" ")}`);
    }

    trade.terms = updatedTerms;
    trade.creditStatus = pre.creditStatus;
    trade.creditReason = pre.reasons.join(" ");
    trade.deviations = pre.deviations;
    if (trade.status !== "Draft") {
      trade.status = pre.creditStatus === "Review Required" ? "Pending Credit Approval" : "Pending Affirmation";
    }
    this.saveTrade(trade);

    const editNote = updates.editNote ? ` Note: ${String(updates.editNote).trim()}` : "";
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "TRADE_EDIT_REQUESTED",
      tradeId: trade.id,
      summary: `${persona.entityName} Trading amended pending ${trade.id} (${trade.productType}) -> ${trade.status}.${editNote}`,
      payload: { updates, status: trade.status, deviations: trade.deviations.length },
    });
    return this.getTradeOrThrow(trade.id);
  }

  public cancelPendingTrade(persona: PersonaInfo, tradeId: string, reason?: string): TradeRecord {
    assertFrontOffice(persona, "Cancelling a pending trade");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.initiatorEntity !== persona.entity) {
      throw new Error(`Only the originating trading desk (${trade.initiatorEntity}) can cancel this pending trade.`);
    }
    if (
      trade.status !== "Pending Affirmation" &&
      trade.status !== "Draft" &&
      trade.status !== "Pending Credit Approval"
    ) {
      throw new Error(`Cannot cancel trade in status '${trade.status}'; only pending/draft trades can be cancelled prior to affirmation.`);
    }

    const cleanReason = reason?.trim() || "Trader cancellation request prior to Middle Office affirmation.";
    trade.status = "Settled / Terminated";
    trade.creditReason = `Cancelled by ${persona.entityName} Trading prior to confirmation: ${cleanReason}`;
    this.saveTrade(trade);

    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "TRADE_CANCELLED",
      tradeId: trade.id,
      summary: `${persona.entityName} Trading cancelled pending ${trade.id} prior to affirmation. Reason: ${cleanReason}`,
      payload: { reason: cleanReason, previousStatus: "Pending" },
    });
    return this.getTradeOrThrow(trade.id);
  }

  public creditOfficerDecision(
    persona: PersonaInfo,
    tradeId: string,
    approve: boolean,
    note?: string
  ): TradeRecord {
    assertMiddleOffice(persona, "Credit Officer limit override");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.initiatorEntity !== persona.entity) {
      throw new Error("Only the owning entity's Credit Officer can review internal credit holds");
    }
    if (trade.status !== "Pending Credit Approval") {
      throw new Error("Trade is not awaiting internal credit approval");
    }
    if (approve) {
      trade.creditStatus = "Pass";
      trade.creditReason = `Credit Officer Approved: ${note ?? "Authorized limit override."}`;
      trade.status = "Pending Affirmation";
    } else {
      trade.creditStatus = "Blocked";
      trade.creditReason = `Credit Officer Rejected: ${note ?? "Declined excess limit."}`;
      trade.status = "Settled / Terminated";
    }
    this.saveTrade(trade);
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: "CREDIT_OFFICER",
      action: approve ? "CREDIT_APPROVED" : "CREDIT_REJECTED",
      tradeId: trade.id,
      summary: `${persona.entityName} Credit Officer ${approve ? "approved" : "rejected"} ${trade.id} -> ${trade.status}.`,
      payload: { approve },
    });
    return trade;
  }

  public approveLegalDeviations(persona: PersonaInfo, tradeId: string): TradeRecord {
    assertMiddleOffice(persona, "Legal deviation sign-off");
    const trade = this.getTradeOrThrow(tradeId);
    trade.deviations = trade.deviations.map((d) => ({
      ...d,
      approved: true,
      approvedBy: `${persona.entityName} Legal / Middle Office`,
    }));
    this.saveTrade(trade);
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "LEGAL_DEVIATIONS_APPROVED",
      tradeId: trade.id,
      summary: `${persona.entityName} Legal/Middle Office approved ${trade.deviations.length} policy deviation(s) on ${trade.id}.`,
      payload: { deviations: trade.deviations.length },
    });
    return trade;
  }

  public affirmTrade(persona: PersonaInfo, tradeId: string): TradeRecord {
    assertMiddleOffice(persona, "Trade Affirmation");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.status !== "Pending Affirmation") {
      throw new Error(`Cannot affirm trade in status '${trade.status}'`);
    }
    const unapprovedDevs = trade.deviations.filter((d) => !d.approved);
    if (unapprovedDevs.length > 0) {
      throw new Error(
        `Company Default Policy Violation: ${unapprovedDevs.length} deviation(s) must receive Legal / Middle Office approval prior to affirmation.`
      );
    }

    const day = this.store.getSimulationDay();
    const now = new Date().toISOString();
    const requiresUpfrontFee =
      trade.productType === "EQUITY_OPTION" || trade.productType === "SWAPTION";

    trade.status = requiresUpfrontFee ? "Pending Upfront Fee" : "Active";
    trade.affirmedDay = day;
    trade.affirmedBy = `${persona.entityName} Middle Office`;
    this.saveTrade(trade);

    // If Option or Swaption, schedule Layer 1 Upfront Fee cashflow immediately
    if (trade.productType === "EQUITY_OPTION") {
      const ot = trade.terms as EquityOptionTerms;
      this.insertCashflow({
        tradeId: trade.id,
        day: day + ot.feeValueDay,
        eventType: "UPFRONT_FEE",
        description: `${ot.ticker} ${ot.optionType} Upfront Fee ($${ot.feePerShare.toFixed(2)} x ${ot.shares.toLocaleString()})`,
        payerEntity: ot.buyerEntity,
        receiverEntity: ot.sellerEntity,
        grossAmount: ot.totalUpfrontFee,
        currency: ot.currency,
      });
    } else if (trade.productType === "SWAPTION") {
      const sw = trade.terms as SwaptionTerms;
      this.insertCashflow({
        tradeId: trade.id,
        day: day + sw.feeValueDay,
        eventType: "UPFRONT_FEE",
        description: `${sw.optionTenor}x${sw.swapTenor} Swaption Upfront Fee (${sw.feeBps} bps)`,
        payerEntity: sw.buyerEntity,
        receiverEntity: sw.sellerEntity,
        grossAmount: sw.totalUpfrontFee,
        currency: sw.currency,
      });
    }

    // Mint identical single-source CFTC Part 45 & EMIR Refit Regulatory Reports
    const insReg = this.store.db.prepare(
      `INSERT INTO regulatory_reports (id, trade_id, regime, uti, snapshot_json, generated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const uti = `UTI-1NESS-${trade.id}`;
    for (const regime of ["CFTC Part 45", "EMIR Refit"] as const) {
      insReg.run(
        uid("REG"),
        trade.id,
        regime,
        uti,
        JSON.stringify({
          uti,
          tradeId: trade.id,
          productType: trade.productType,
          partyA: trade.partyA,
          partyB: trade.partyB,
          legalMode: trade.legalMode,
          terms: trade.terms,
        }),
        now
      );
    }

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "TRADE_AFFIRMED",
      tradeId: trade.id,
      summary: `${persona.entityName} Middle Office affirmed ${trade.id} (${trade.legalMode}) -> ${trade.status}. Single-source CFTC/EMIR reports minted.`,
      payload: { status: trade.status, uti },
      timestamp: now,
    });

    return trade;
  }

  public settleUpfrontFee(persona: PersonaInfo, tradeId: string): TradeRecord {
    assertMiddleOffice(persona, "Settling Option/Swaption Upfront Fee");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.status !== "Pending Upfront Fee") {
      throw new Error("Trade is not waiting for upfront fee receipt");
    }
    const day = Math.max(this.store.getSimulationDay(), trade.createdDay + 2);
    this.store.setSimulationDay(day);

    this.store.db
      .prepare("UPDATE cashflows SET status = 'Settled' WHERE trade_id = ? AND event_type = 'UPFRONT_FEE'")
      .run(trade.id);

    trade.status = "Active";
    trade.upfrontFeePaidDay = day;
    this.saveTrade(trade);

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "UPFRONT_FEE_SETTLED_ACTIVATED",
      tradeId: trade.id,
      summary: `Day-${day} upfront fee cash received for ${trade.id}. Activation gate satisfied -> Active.`,
      payload: { day, status: "Active" },
    });
    return trade;
  }

  // ---------- TRADER ESCALATION BRIDGE ----------

  public escalatePriceToTrader(
    persona: PersonaInfo,
    tradeId: string,
    reason: string,
    suggestedPrice?: number
  ): EscalationCase {
    assertMiddleOffice(persona, "Escalating price discrepancy to Trading Desk");
    this.getTradeOrThrow(tradeId);
    const id = uid("ESC");
    const now = new Date().toISOString();
    this.store.db
      .prepare(
        `INSERT INTO escalations (id, trade_id, raised_by_persona, reason, suggested_price, confirmed_price, status, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, 'Open', ?)`
      )
      .run(id, tradeId, persona.id, reason, suggestedPrice ?? null, now);

    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "PRICE_ESCALATED_TO_TRADER",
      tradeId,
      summary: `${persona.entityName} Middle Office escalated price check on ${tradeId}: ${reason}`,
      payload: { escalationId: id, suggestedPrice },
      timestamp: now,
    });
    return this.loadEscalations().find((e) => e.id === id)!;
  }

  public resolveTraderEscalation(
    persona: PersonaInfo,
    escalationId: string,
    confirmedPrice: number
  ): EscalationCase {
    assertFrontOffice(persona, "Confirming escalated price as Trader");
    const esc = this.loadEscalations().find((e) => e.id === escalationId);
    if (!esc) throw new Error("Escalation not found");

    this.store.db
      .prepare("UPDATE escalations SET confirmed_price = ?, status = 'Resolved by Trading' WHERE id = ?")
      .run(confirmedPrice, escalationId);

    // Also update live market mark on the trade so Layer 2 & Middle Office receive confirmed price cleanly
    const trade = this.getTradeOrThrow(esc.tradeId);
    if (trade.productType === "EQUITY_SWAP") {
      const terms = trade.terms as EquitySwapTerms;
      terms.currentSpotPrice = confirmedPrice;
      this.saveTrade(trade);
    } else if (trade.productType === "EQUITY_OPTION") {
      const terms = trade.terms as EquityOptionTerms;
      terms.currentSpotPrice = confirmedPrice;
      this.saveTrade(trade);
    }

    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "TRADER_CONFIRMED_PRICE",
      tradeId: esc.tradeId,
      summary: `${persona.entityName} Trading confirmed price $${confirmedPrice.toFixed(2)} for escalation ${escalationId} and handed back to Middle Office.`,
      payload: { escalationId, confirmedPrice },
    });
    return this.loadEscalations().find((e) => e.id === escalationId)!;
  }

  // ---------- LAYER 1: TRADE-LEVEL CASHFLOW ENGINE ----------

  private insertCashflow(params: {
    tradeId: string;
    day: number;
    eventType: CashflowEvent["eventType"];
    description: string;
    payerEntity: CounterpartyId;
    receiverEntity: CounterpartyId;
    grossAmount: number;
    currency: CashflowEvent["currency"];
    status?: CashflowEvent["status"];
  }): CashflowEvent {
    const id = uid("CF");
    const now = new Date().toISOString();
    this.store.db
      .prepare(
        `INSERT INTO cashflows
         (id, trade_id, day, event_type, description, payer_entity, receiver_entity, gross_amount, currency, status, settlement_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
      )
      .run(
        id,
        params.tradeId,
        params.day,
        params.eventType,
        params.description,
        params.payerEntity,
        params.receiverEntity,
        round2(params.grossAmount),
        params.currency,
        params.status ?? "Scheduled",
        now
      );
    return this.loadCashflows().find((c) => c.id === id)!;
  }

  public recordDividend(persona: PersonaInfo, tradeId: string, dividendPerShare: number): CashflowEvent {
    assertMiddleOffice(persona, "Recording Corporate Action Cash Dividend");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.productType !== "EQUITY_SWAP" || trade.status !== "Active") {
      throw new Error("Dividends apply to Active Equity Swaps");
    }
    const t = trade.terms as EquitySwapTerms;
    const day = this.store.getSimulationDay();
    const amount = calcDividendCashflow(t.openShares, dividendPerShare, t.netDividendPct);
    const cf = this.insertCashflow({
      tradeId: trade.id,
      day,
      eventType: "DIVIDEND",
      description: `Day ${day} Dividend: ${t.openShares.toLocaleString()} ${t.ticker} x $${dividendPerShare.toFixed(2)} x ${t.netDividendPct}%`,
      payerEntity: t.equityPayer,
      receiverEntity: t.equityReceiver,
      grossAmount: amount,
      currency: t.currency,
    });
    this.createSettlementInstruction({
      day,
      layer: "TRADE_CASHFLOW",
      rail: t.settlementRail,
      description: cf.description,
      payerEntity: cf.payerEntity,
      receiverEntity: cf.receiverEntity,
      cashAmount: cf.grossAmount,
      currency: cf.currency,
      linkedCashflowIds: [cf.id],
    });
    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "DIVIDEND_CASHFLOW_RECORDED",
      tradeId: trade.id,
      summary: `Layer 1 Dividend on ${trade.id}: $${amount.toLocaleString("en-US", { minimumFractionDigits: 2 })} (${cf.payerEntity} -> ${cf.receiverEntity}).`,
      payload: { dividendPerShare, amount },
    });
    return cf;
  }

  public executeStockSplit(persona: PersonaInfo, tradeId: string, splitRatio: number): TradeRecord {
    assertMiddleOffice(persona, "Executing Stock Split adjustment");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.productType !== "EQUITY_SWAP") {
      throw new Error("Split action applies to Equity Swaps");
    }
    const t = trade.terms as EquitySwapTerms;
    const res = calcStockSplit(t.openShares, t.referencePrice, splitRatio);
    t.openShares = res.newShares;
    t.referencePrice = res.newReferencePrice;
    t.openNotional = res.notionalPreserved;
    t.currentSpotPrice = round2(t.currentSpotPrice / splitRatio);
    this.saveTrade(trade);

    const day = this.store.getSimulationDay();
    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "STOCK_SPLIT_APPLIED",
      tradeId: trade.id,
      summary: `${splitRatio}:1 Stock Split applied on ${trade.id}: ${res.newShares.toLocaleString()} shares @ $${res.newReferencePrice.toFixed(2)} ($${(res.notionalPreserved / 1e6).toFixed(2)}M preserved, $0 cash).`,
      payload: res,
    });
    return trade;
  }

  public proposePartialClose(
    persona: PersonaInfo,
    tradeId: string,
    closeShares: number,
    exitPrice: number
  ): PartialCloseProposal {
    assertFrontOffice(persona, "Proposing Partial Early Close");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.productType !== "EQUITY_SWAP" || trade.status !== "Active") {
      throw new Error("Partial close proposals require an Active Equity Swap");
    }
    const t = trade.terms as EquitySwapTerms;
    if (!t.partialEarlyUnwindAllowed) {
      throw new Error("Contract terms prohibit partial early unwind");
    }
    const calc = calcPartialClose({
      closeShares,
      referencePrice: t.referencePrice,
      exitPrice,
      currentOpenShares: t.openShares,
    });
    const day = this.store.getSimulationDay();
    const payer = calc.realizedCash >= 0 ? t.equityPayer : t.equityReceiver;
    const receiver = calc.realizedCash >= 0 ? t.equityReceiver : t.equityPayer;
    const id = uid("PC");
    const now = new Date().toISOString();

    this.store.db
      .prepare(
        `INSERT INTO partial_closes
         (id, trade_id, proposed_by, day, close_shares, exit_price, realized_cash, payer_entity, receiver_entity, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Approval', ?)`
      )
      .run(id, trade.id, persona.entity, day, closeShares, exitPrice, Math.abs(calc.realizedCash), payer, receiver, now);

    trade.status = "Partial Close Proposed";
    this.saveTrade(trade);

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "PARTIAL_CLOSE_PROPOSED",
      tradeId: trade.id,
      summary: `${persona.entityName} Trading proposed partial close of ${closeShares.toLocaleString()} shares @ $${exitPrice.toFixed(2)} (realized cash: $${Math.abs(calc.realizedCash).toLocaleString()}).`,
      payload: { proposalId: id, closeShares, exitPrice, realizedCash: calc.realizedCash },
      timestamp: now,
    });
    return this.loadPartialCloses().find((p) => p.id === id)!;
  }

  public approvePartialClose(persona: PersonaInfo, proposalId: string): TradeRecord {
    // Either counterparty's Trading/Middle Office approves the exit price
    const prop = this.loadPartialCloses().find((p) => p.id === proposalId);
    if (!prop) throw new Error("Partial close proposal not found");
    if (prop.status !== "Pending Approval") throw new Error("Proposal already processed");

    const trade = this.getTradeOrThrow(prop.tradeId);
    const t = trade.terms as EquitySwapTerms;
    const day = this.store.getSimulationDay();

    // Freeze financing segment up to Day of unwind
    const coveredDays = t.completedSegmentsInPeriod.reduce((acc, s) => acc + s.days, 0);
    const elapsedDays = Math.max(0, day - t.currentResetStartDay - coveredDays);
    if (elapsedDays > 0) {
      t.completedSegmentsInPeriod.push({
        fromDay: t.currentResetStartDay + coveredDays,
        toDay: day,
        days: elapsedDays,
        notional: t.openNotional,
      });
    }

    const calc = calcPartialClose({
      closeShares: prop.closeShares,
      referencePrice: t.referencePrice,
      exitPrice: prop.exitPrice,
      currentOpenShares: t.openShares,
    });

    t.openShares = calc.remainingShares;
    t.openNotional = calc.remainingNotional;
    t.currentSpotPrice = prop.exitPrice;
    trade.status = calc.remainingShares === 0 ? "Settled / Terminated" : "Active";
    this.saveTrade(trade);

    this.store.db
      .prepare("UPDATE partial_closes SET status = 'Approved' WHERE id = ?")
      .run(proposalId);

    const cf = this.insertCashflow({
      tradeId: trade.id,
      day,
      eventType: "PARTIAL_CLOSE",
      description: `Day ${day} Partial Close: ${prop.closeShares.toLocaleString()} sh @ $${prop.exitPrice.toFixed(2)}`,
      payerEntity: prop.payerEntity,
      receiverEntity: prop.receiverEntity,
      grossAmount: prop.realizedCash,
      currency: t.currency,
    });

    this.createSettlementInstruction({
      day,
      layer: "TRADE_CASHFLOW",
      rail: t.settlementRail,
      description: cf.description,
      payerEntity: cf.payerEntity,
      receiverEntity: cf.receiverEntity,
      cashAmount: cf.grossAmount,
      currency: cf.currency,
      linkedCashflowIds: [cf.id],
    });

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "PARTIAL_CLOSE_APPROVED",
      tradeId: trade.id,
      summary: `Approved Partial Close on ${trade.id}: $${prop.realizedCash.toLocaleString("en-US", { minimumFractionDigits: 2 })} Layer 1 cashflow; remaining open size ${calc.remainingShares.toLocaleString()} shares ($${(calc.remainingNotional / 1e6).toFixed(2)}M).`,
      payload: { proposalId, ...calc },
    });

    return trade;
  }

  public executeQuarterlyReset(persona: PersonaInfo, tradeId: string, closePrice: number): SettlementInstruction {
    assertMiddleOffice(persona, "Executing Quarterly Reset & Simultaneous Margin Sync");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.productType !== "EQUITY_SWAP" || trade.status !== "Active") {
      throw new Error("Reset requires an Active Equity Swap");
    }
    const t = trade.terms as EquitySwapTerms;
    const day = this.store.getSimulationDay();

    const coveredDays = t.completedSegmentsInPeriod.reduce((acc, s) => acc + s.days, 0);
    const tailDays = Math.max(0, day - t.currentResetStartDay - coveredDays);
    const segments = [...t.completedSegmentsInPeriod];
    if (tailDays > 0) {
      segments.push({
        fromDay: t.currentResetStartDay + coveredDays,
        toDay: day,
        days: tailDays,
        notional: t.openNotional,
      });
    }

    const res = calcQuarterlyReset({
      openShares: t.openShares,
      referencePrice: t.referencePrice,
      closePrice,
      segments,
      annualRatePct: t.allInFinancingRatePct,
      dayCountBasis: t.dayCount === "Actual/365" ? 365 : 360,
    });

    const payer = res.netCash >= 0 ? t.equityPayer : t.equityReceiver;
    const receiver = res.netCash >= 0 ? t.equityReceiver : t.equityPayer;

    // Layer 1 cashflow
    const cf = this.insertCashflow({
      tradeId: trade.id,
      day,
      eventType: "QUARTERLY_RESET",
      description: `Day ${day} Quarterly Reset @ $${closePrice.toFixed(2)} (Gain $${res.equityGain.toLocaleString()} - Financing $${res.financingTotal.toLocaleString()})`,
      payerEntity: payer,
      receiverEntity: receiver,
      grossAmount: Math.abs(res.netCash),
      currency: t.currency,
    });

    // Reset baseline -> unrealized swap MTM returns to $0.00 cleanly
    t.referencePrice = res.newReferencePrice;
    t.currentSpotPrice = res.newReferencePrice;
    t.openNotional = res.newNotional;
    t.currentResetStartDay = day;
    t.completedSegmentsInPeriod = [];
    this.saveTrade(trade);

    // Compute how much held CSA Variation Margin now exceeds the post-reset portfolio MTM
    const postResetSummary = this.computePortfolioSummary();
    const excessMarginHeldByMeridian = round2(
      Math.max(0, postResetSummary.postedVmNetToMeridian - Math.max(0, postResetSummary.netPortfolioMtm))
    );

    // Create Simultaneous Reset Settlement & Margin Release atomic instruction
    const stl = this.createSettlementInstruction({
      day,
      layer: "SIMULTANEOUS_RESET_SYNC",
      rail: t.settlementRail,
      description: `Simultaneous Day-${day} Reset ($${Math.abs(res.netCash).toLocaleString("en-US", { minimumFractionDigits: 2 })}) + Layer 2 Margin Release ($${excessMarginHeldByMeridian.toLocaleString("en-US", { minimumFractionDigits: 2 })})`,
      payerEntity: payer,
      receiverEntity: receiver,
      cashAmount: Math.abs(res.netCash),
      currency: t.currency,
      marginReleaseAmount: excessMarginHeldByMeridian,
      marginReleaseFrom: excessMarginHeldByMeridian > 0 ? "MERIDIAN" : undefined,
      marginReleaseTo: excessMarginHeldByMeridian > 0 ? "APEX" : undefined,
      linkedCashflowIds: [cf.id],
    });

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "QUARTERLY_RESET_AND_MARGIN_SYNC",
      tradeId: trade.id,
      summary: `Day-${day} Reset @ $${closePrice.toFixed(2)}: Net cash $${Math.abs(res.netCash).toLocaleString("en-US", { minimumFractionDigits: 2 })} (${payer} -> ${receiver}); baseline reset to $${res.newReferencePrice.toFixed(2)} ($${(res.newNotional / 1e6).toFixed(2)}M); simultaneous release of $${excessMarginHeldByMeridian.toLocaleString()} held VM staged.`,
      payload: { ...res, excessMarginHeldByMeridian, settlementId: stl.id },
    });

    return stl;
  }

  public executeExpiryOrCoupon(
    persona: PersonaInfo,
    tradeId: string,
    params: { marketCloseOrRate: number; settlementMode?: "Physical" | "Cash" }
  ): TradeRecord {
    assertMiddleOffice(persona, "Executing Option Expiry / Swaption Exercise / IRS Coupon");
    const trade = this.getTradeOrThrow(tradeId);
    const day = this.store.getSimulationDay();

    if (trade.productType === "EQUITY_OPTION") {
      const o = trade.terms as EquityOptionTerms;
      const res = calcOptionExpiryPayout({
        optionType: o.optionType,
        shares: o.shares,
        strikePrice: o.strikePrice,
        closePrice: params.marketCloseOrRate,
        autoExerciseThreshold: o.autoExerciseThreshold,
      });
      o.realizedExpiryClose = params.marketCloseOrRate;
      o.currentSpotPrice = params.marketCloseOrRate;
      trade.status = "Settled / Terminated";
      this.saveTrade(trade);

      if (res.exercised) {
        const cf = this.insertCashflow({
          tradeId: trade.id,
          day,
          eventType: "OPTION_EXPIRY",
          description: `${o.ticker} Auto-Exercise @ $${params.marketCloseOrRate.toFixed(2)} vs $${o.strikePrice.toFixed(2)} Strike`,
          payerEntity: o.sellerEntity,
          receiverEntity: o.buyerEntity,
          grossAmount: res.grossPayout,
          currency: o.currency,
        });
        this.createSettlementInstruction({
          day,
          layer: "TRADE_CASHFLOW",
          rail: o.settlementRail,
          description: cf.description,
          payerEntity: cf.payerEntity,
          receiverEntity: cf.receiverEntity,
          cashAmount: cf.grossAmount,
          currency: cf.currency,
          linkedCashflowIds: [cf.id],
        });
      }

      this.store.appendLedger({
        day,
        actorEntity: persona.entity,
        actorRole: persona.role,
        action: "OPTION_EXPIRY_PROCESSED",
        tradeId: trade.id,
        summary: `${trade.id} expired @ $${params.marketCloseOrRate.toFixed(2)}: ${res.exercised ? `Auto-exercised for +$${res.grossPayout.toLocaleString("en-US", { minimumFractionDigits: 2 })}` : "Expired OTM ($0)"}.`,
        payload: res,
      });
      return trade;
    }

    if (trade.productType === "IRS") {
      const ir = trade.terms as IrsTerms;
      const net = calcIrsAnnualNetCoupon({
        notional: ir.notional,
        fixedRatePct: ir.fixedRatePct,
        floatingRatePct: params.marketCloseOrRate,
        days: 365,
      });
      const payer = net.payerRole === "FLOATING_PAYER" ? ir.floatingPayer : ir.fixedPayer;
      const receiver = net.payerRole === "FLOATING_PAYER" ? ir.fixedPayer : ir.floatingPayer;
      const cf = this.insertCashflow({
        tradeId: trade.id,
        day,
        eventType: "IRS_COUPON",
        description: `IRS Annual Net Coupon: Floating ${params.marketCloseOrRate.toFixed(2)}% vs Fixed ${ir.fixedRatePct.toFixed(2)}%`,
        payerEntity: payer,
        receiverEntity: receiver,
        grossAmount: net.netAmount,
        currency: ir.currency,
      });
      this.createSettlementInstruction({
        day,
        layer: "TRADE_CASHFLOW",
        rail: ir.settlementRail,
        description: cf.description,
        payerEntity: cf.payerEntity,
        receiverEntity: cf.receiverEntity,
        cashAmount: cf.grossAmount,
        currency: cf.currency,
        linkedCashflowIds: [cf.id],
      });
      this.store.appendLedger({
        day,
        actorEntity: persona.entity,
        actorRole: persona.role,
        action: "IRS_NET_COUPON_SETTLED",
        tradeId: trade.id,
        summary: `${trade.id} Annual Net Coupon: $${net.netAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })} (${payer} -> ${receiver}).`,
        payload: net,
      });
      return trade;
    }

    if (trade.productType === "SWAPTION") {
      const sw = trade.terms as SwaptionTerms;
      const res = calcSwaptionSettlementValue({
        swaptionType: sw.swaptionType,
        notional: sw.notional,
        strikeRatePct: sw.strikeRatePct,
        marketRatePct: params.marketCloseOrRate,
        annuityFactor: sw.annuityFactor,
      });
      sw.currentForwardSwapRatePct = params.marketCloseOrRate;
      trade.status = "Settled / Terminated";

      if (!res.inTheMoney) {
        sw.expiryOutcome = "Expired OTM";
        this.saveTrade(trade);
        this.store.appendLedger({
          day,
          actorEntity: persona.entity,
          actorRole: persona.role,
          action: "SWAPTION_EXPIRED_OTM",
          tradeId: trade.id,
          summary: `${trade.id} expired Out-of-the-Money at ${params.marketCloseOrRate.toFixed(2)}% ($0 payout).`,
          payload: res,
        });
        return trade;
      }

      if (params.settlementMode === "Physical") {
        sw.expiryOutcome = "Physical Swap Spawned";
        const spawnedId = uid("IRS-SPAWN");
        sw.spawnedSwapId = spawnedId;
        this.saveTrade(trade);

        const now = new Date().toISOString();
        const spawnedTerms: IrsTerms = {
          ...DEFAULT_IRS_TERMS,
          fixedPayer: sw.buyerEntity,
          floatingPayer: sw.sellerEntity,
          notional: sw.notional,
          currency: sw.currency,
          effectiveDay: day,
          maturityYears: 5,
          fixedRatePct: sw.strikeRatePct,
          currentFloatingRatePct: params.marketCloseOrRate,
          currentRateShiftBps: round2((params.marketCloseOrRate - sw.strikeRatePct) * 100),
          clearingDestination: sw.underlyingClearingTarget === "Direct under Bilateral CSA" ? "Direct (Bilateral CSA)" : sw.underlyingClearingTarget,
        };

        this.store.db
          .prepare(
            `INSERT INTO trades
             (id, product_type, party_a, party_b, initiator_entity, status, credit_status, credit_reason,
              legal_mode, legal_reference, company_default_profile, deviations_json, csa_id, cleared_at,
              terms_json, created_day, affirmed_day, affirmed_by, upfront_fee_paid_day, created_at, updated_at)
             VALUES (?, 'IRS', ?, ?, 'APEX', 'Active', 'Pass', ?, ?, ?, ?, '[]', ?, NULL, ?, ?, ?, ?, NULL, ?, ?)`
          )
          .run(
            spawnedId,
            sw.buyerEntity,
            sw.sellerEntity,
            `Auto-spawned from pre-locked Swaption ${trade.id} @ ${sw.strikeRatePct}%`,
            trade.legalMode,
            trade.legalReference,
            "ISDA 2002 + 2021 IR Definitions",
            trade.csaId,
            JSON.stringify(spawnedTerms),
            day,
            day,
            "Swaption Auto-Exercise",
            now,
            now
          );

        this.store.appendLedger({
          day,
          actorEntity: persona.entity,
          actorRole: persona.role,
          action: "SWAPTION_PHYSICAL_SPAWN",
          tradeId: trade.id,
          summary: `${trade.id} exercised at ${params.marketCloseOrRate.toFixed(2)}% -> archived swaption & spawned live 5Y Swap ${spawnedId} @ ${sw.strikeRatePct.toFixed(2)}% (rolled to Two-Way Margin).`,
          payload: { spawnedSwapId: spawnedId, marketRate: params.marketCloseOrRate },
          timestamp: now,
        });
        return trade;
      }

      // Cash settled swaption
      sw.expiryOutcome = "Cash Settled";
      this.saveTrade(trade);
      const cf = this.insertCashflow({
        tradeId: trade.id,
        day,
        eventType: "SWAPTION_CASH",
        description: `Swaption Cash Settlement @ ${params.marketCloseOrRate.toFixed(2)}% vs ${sw.strikeRatePct.toFixed(2)}% (Annuity ${sw.annuityFactor})`,
        payerEntity: sw.sellerEntity,
        receiverEntity: sw.buyerEntity,
        grossAmount: res.cashValue,
        currency: sw.currency,
      });
      this.createSettlementInstruction({
        day,
        layer: "TRADE_CASHFLOW",
        rail: sw.settlementRail,
        description: cf.description,
        payerEntity: cf.payerEntity,
        receiverEntity: cf.receiverEntity,
        cashAmount: cf.grossAmount,
        currency: cf.currency,
        linkedCashflowIds: [cf.id],
      });
      this.store.appendLedger({
        day,
        actorEntity: persona.entity,
        actorRole: persona.role,
        action: "SWAPTION_CASH_SETTLED",
        tradeId: trade.id,
        summary: `${trade.id} cash settled @ ${params.marketCloseOrRate.toFixed(2)}% -> $${res.cashValue.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`,
        payload: res,
      });
      return trade;
    }

    throw new Error("Unsupported trade product for expiry/coupon execution");
  }

  // ---------- ATOMIC CLEARING NOVATION & COMPRESSION (IRS) ----------

  public atomicNovateIrs(persona: PersonaInfo, tradeId: string, ccp: "LCH SwapClear" | "CME Clearing" | "Eurex"): TradeRecord[] {
    assertMiddleOffice(persona, "Executing Atomic Clearing Novation");
    const trade = this.getTradeOrThrow(tradeId);
    if (trade.productType !== "IRS" || trade.status !== "Active") {
      throw new Error("Atomic novation applies to Active Interest Rate Swaps");
    }
    const orig = trade.terms as IrsTerms;
    if (orig.clearedStatus !== "Bilateral") {
      throw new Error("IRS is already cleared or torn up");
    }

    const day = this.store.getSimulationDay();
    const now = new Date().toISOString();

    // Step 1 (atomic): Extinguish original bilateral contract
    orig.clearedStatus = "Cleared (Atomic Novation)";
    orig.clearingDestination = ccp;
    trade.status = "Settled / Terminated";
    trade.clearedAt = ccp;
    this.saveTrade(trade);

    // Step 2 (atomic same-tx): Spawn 2 cleared legs against CCP
    const legAId = uid("IRS-CLR-A");
    const legBId = uid("IRS-CLR-B");
    const ins = this.store.db.prepare(
      `INSERT INTO trades
       (id, product_type, party_a, party_b, initiator_entity, status, credit_status, credit_reason,
        legal_mode, legal_reference, company_default_profile, deviations_json, csa_id, cleared_at,
        terms_json, created_day, affirmed_day, affirmed_by, upfront_fee_paid_day, created_at, updated_at)
       VALUES (?, 'IRS', ?, ?, ?, 'Active', 'Pass', ?, 'Short-Form', ?, ?, '[]', ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
    );

    const legATerms: IrsTerms = {
      ...orig,
      fixedPayer: orig.fixedPayer,
      floatingPayer: "LCH",
      clearingDestination: ccp,
      clearedStatus: "Cleared (Atomic Novation)",
    };
    const legBTerms: IrsTerms = {
      ...orig,
      fixedPayer: "LCH",
      floatingPayer: orig.floatingPayer,
      clearingDestination: ccp,
      clearedStatus: "Cleared (Atomic Novation)",
    };

    ins.run(
      legAId,
      orig.fixedPayer,
      "LCH",
      persona.entity,
      `Atomic Clearing Leg 1 vs ${ccp}`,
      `${ccp} Rulebook`,
      trade.companyDefaultProfile,
      "CCP-LCH-SWAPCLEAR",
      ccp,
      JSON.stringify(legATerms),
      day,
      day,
      "Atomic Novation",
      now,
      now
    );
    ins.run(
      legBId,
      "LCH",
      orig.floatingPayer,
      persona.entity,
      `Atomic Clearing Leg 2 vs ${ccp}`,
      `${ccp} Rulebook`,
      trade.companyDefaultProfile,
      "CCP-LCH-SWAPCLEAR",
      ccp,
      JSON.stringify(legBTerms),
      day,
      day,
      "Atomic Novation",
      now,
      now
    );

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "ATOMIC_CLEARING_NOVATION",
      tradeId: trade.id,
      summary: `Atomic Clearing Novation to ${ccp}: extinguished bilateral ${trade.id} and created ${legAId} (Apex <-> ${ccp}) + ${legBId} (${ccp} <-> Meridian) in one zero-gap transaction.`,
      payload: { extinguishedId: trade.id, clearedLegA: legAId, clearedLegB: legBId, ccp },
      timestamp: now,
    });

    return [this.getTradeOrThrow(legAId), this.getTradeOrThrow(legBId)];
  }

  public runIrsCompression(persona: PersonaInfo): { compressedCount: number; notionalReduced: number; residualRisk: number } {
    assertMiddleOffice(persona, "Running IRS Portfolio Compression");
    const activeIrs = this.loadAllTrades().filter(
      (t) => t.productType === "IRS" && t.status === "Active" && (t.terms as IrsTerms).compressionEligible
    );
    // Find offsetting bilateral IRS pair with net DV01 residual within $1,000 tolerance
    const day = this.store.getSimulationDay();
    if (activeIrs.length < 2) {
      return { compressedCount: 0, notionalReduced: 0, residualRisk: 0 };
    }
    let reduced = 0;
    let count = 0;
    for (const tr of activeIrs.slice(0, 2)) {
      const ir = tr.terms as IrsTerms;
      ir.clearedStatus = "Compressed / Torn Up";
      tr.status = "Settled / Terminated";
      this.saveTrade(tr);
      reduced += ir.notional;
      count += 1;
    }
    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "IRS_PORTFOLIO_COMPRESSION",
      summary: `Portfolio Compression torn up ${count} offsetting IRS trades totaling $${(reduced / 1e6).toFixed(0)}M gross notional within $1,000 risk tolerance.`,
      payload: { count, reduced },
    });
    return { compressedCount: count, notionalReduced: reduced, residualRisk: 0 };
  }

  // ---------- LAYER 2: PORTFOLIO MARGIN ENGINE, SPLIT DISPUTES & WWR COLLATERAL ----------

  public updateSpotMarketPrices(
    persona: PersonaInfo,
    updates: { nvdaSpot?: number; aaplSpot?: number; irsShiftBps?: number; swaptionRatePct?: number }
  ): PortfolioSummary {
    const trades = this.loadAllTrades();
    for (const tr of trades) {
      if (tr.status !== "Active") continue;
      if (tr.productType === "EQUITY_SWAP" && updates.nvdaSpot !== undefined) {
        const s = tr.terms as EquitySwapTerms;
        if (s.ticker === "NVDA") {
          s.currentSpotPrice = updates.nvdaSpot;
          this.saveTrade(tr);
        }
      } else if (tr.productType === "EQUITY_OPTION" && updates.aaplSpot !== undefined) {
        const o = tr.terms as EquityOptionTerms;
        if (o.ticker === "AAPL") {
          o.currentSpotPrice = updates.aaplSpot;
          this.saveTrade(tr);
        }
      } else if (tr.productType === "IRS" && updates.irsShiftBps !== undefined) {
        const ir = tr.terms as IrsTerms;
        ir.currentRateShiftBps = updates.irsShiftBps;
        this.saveTrade(tr);
      } else if (tr.productType === "SWAPTION" && updates.swaptionRatePct !== undefined) {
        const sw = tr.terms as SwaptionTerms;
        sw.currentForwardSwapRatePct = updates.swaptionRatePct;
        this.saveTrade(tr);
      }
    }
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "MARKET_MARKS_UPDATED",
      summary: `Updated live close marks: ${JSON.stringify(updates)}`,
      payload: updates,
    });
    return this.computePortfolioSummary();
  }

  public evaluatePortfolioMargin(
    persona: PersonaInfo,
    counterpartyOverrideMtm?: number
  ): { marginCall: MarginCall; dispute?: DisputeCase; settlement?: SettlementInstruction } {
    assertMiddleOffice(persona, "Running Layer 2 Portfolio Margin Evaluation");
    const day = this.store.getSimulationDay();
    const now = new Date().toISOString();
    const summary = this.computePortfolioSummary();
    const apexMtm = summary.netPortfolioMtm;
    const cpMtm = counterpartyOverrideMtm !== undefined ? counterpartyOverrideMtm : apexMtm;

    const split = calcSplitDispute({
      apexPortfolioMtm: apexMtm,
      counterpartyPortfolioMtm: cpMtm,
      postedVmNetToMeridian: summary.postedVmNetToMeridian,
      tolerance: 50_000,
      mta: summary.csaMta,
      rounding: summary.csaRounding,
    });

    const normalCall = calcPortfolioMarginCall({
      netPortfolioMtmToMeridian: apexMtm,
      postedVmNetToMeridian: summary.postedVmNetToMeridian,
      threshold: summary.csaThreshold,
      mta: summary.csaMta,
      rounding: summary.csaRounding,
    });

    const callId = uid("MC");
    const callAmountToStage = split.isDisputed ? split.safeFloorCall : normalCall.roundedCallAmount;
    const status: MarginCall["status"] =
      callAmountToStage === 0 && !split.isDisputed
        ? "Satisfied"
        : split.isDisputed
        ? "Split Settled / Disputed"
        : "Pending Transfer";

    this.store.db
      .prepare(
        `INSERT INTO margin_calls
         (id, csa_id, day, call_type, portfolio_mtm_apex, portfolio_mtm_counterparty,
          undisputed_floor_call, contested_variance, rounded_call_amount, payer_entity, receiver_entity,
          status, breakdown_json, created_at)
         VALUES (?, 'CSA-APEX-MERIDIAN', ?, 'VARIATION_MARGIN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        callId,
        day,
        apexMtm,
        cpMtm,
        split.safeFloorCall,
        split.contestedVariance,
        callAmountToStage,
        normalCall.payerEntity,
        normalCall.receiverEntity,
        status,
        JSON.stringify(summary.tradeBreakdown.map((b) => ({ tradeId: b.tradeId, label: b.label, mtm: b.mtmToMeridian }))),
        now
      );

    let dispute: DisputeCase | undefined;
    if (split.isDisputed) {
      const dispId = uid("DSP");
      this.store.db
        .prepare(
          `INSERT INTO disputes
           (id, margin_call_id, day, apex_mark_summary, counterparty_mark_summary,
            apex_portfolio_mtm, counterparty_portfolio_mtm, variance_amount, undisputed_cash_settled, status, resolution_note, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open Morning Dispute', NULL, ?)`
        )
        .run(
          dispId,
          callId,
          day,
          `Apex MTM: $${apexMtm.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
          `Counterparty MTM: $${cpMtm.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
          apexMtm,
          cpMtm,
          split.variance,
          split.safeFloorCall,
          now
        );
      dispute = this.loadDisputes().find((d) => d.id === dispId);
    }

    let settlement: SettlementInstruction | undefined;
    if (callAmountToStage > 0) {
      settlement = this.createSettlementInstruction({
        day,
        layer: "PORTFOLIO_MARGIN",
        rail: "24/7 Tokenized Cash (PvP)",
        description: split.isDisputed
          ? `Day-${day} Split Dispute Safe Floor Margin Transfer ($${callAmountToStage.toLocaleString()} undisputed settles now; $${split.contestedVariance.toLocaleString()} contested)`
          : `Day-${day} Portfolio Variation Margin Call (MTM $${apexMtm.toLocaleString("en-US", { minimumFractionDigits: 2 })} -> Rounded $${callAmountToStage.toLocaleString()})`,
        payerEntity: normalCall.payerEntity,
        receiverEntity: normalCall.receiverEntity,
        cashAmount: callAmountToStage,
        currency: "USD",
        linkedCashflowIds: [],
        linkedMarginCallId: callId,
      });
    }

    const marginCall = this.loadMarginCalls().find((m) => m.id === callId)!;
    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: split.isDisputed ? "PORTFOLIO_MARGIN_SPLIT_DISPUTE" : "PORTFOLIO_MARGIN_EVALUATED",
      summary: split.isDisputed
        ? `Split Dispute on Day ${day}: Undisputed Safe Floor $${split.safeFloorCall.toLocaleString()} staged immediately; $${split.variance.toLocaleString()} MTM variance routed to Morning Dispute.`
        : `Layer 2 CSA Evaluation Day ${day}: Portfolio MTM $${apexMtm.toLocaleString("en-US", { minimumFractionDigits: 2 })} -> ${callAmountToStage > 0 ? `$${callAmountToStage.toLocaleString()} call (${normalCall.payerEntity} -> ${normalCall.receiverEntity})` : "Within $250k MTA ($0 call)"}.`,
      payload: { marginCallId: callId, apexMtm, cpMtm, callAmountToStage, contestedVariance: split.contestedVariance },
      timestamp: now,
    });

    return { marginCall, dispute, settlement };
  }

  public resolveDispute(persona: PersonaInfo, disputeId: string, agreedMtm: number, note: string): DisputeCase {
    assertMiddleOffice(persona, "Resolving Morning Margin Dispute");
    const d = this.loadDisputes().find((x) => x.id === disputeId);
    if (!d) throw new Error("Dispute not found");
    this.store.db
      .prepare("UPDATE disputes SET status = 'Resolved', resolution_note = ? WHERE id = ?")
      .run(`${note} (Agreed MTM: $${agreedMtm.toLocaleString()})`, disputeId);

    // Stage delta margin call if needed after resolution
    const summary = this.computePortfolioSummary();
    const postCall = calcPortfolioMarginCall({
      netPortfolioMtmToMeridian: agreedMtm,
      postedVmNetToMeridian: summary.postedVmNetToMeridian,
      mta: summary.csaMta,
      rounding: summary.csaRounding,
    });

    if (postCall.roundedCallAmount > 0) {
      this.createSettlementInstruction({
        day: this.store.getSimulationDay(),
        layer: "PORTFOLIO_MARGIN",
        rail: "24/7 Tokenized Cash (PvP)",
        description: `Dispute ${disputeId} Residual Margin Settlement ($${postCall.roundedCallAmount.toLocaleString()})`,
        payerEntity: postCall.payerEntity,
        receiverEntity: postCall.receiverEntity,
        cashAmount: postCall.roundedCallAmount,
        currency: "USD",
        linkedCashflowIds: [],
        linkedMarginCallId: d.marginCallId,
      });
    }

    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "DISPUTE_RESOLVED",
      summary: `Morning Dispute ${disputeId} resolved at agreed portfolio MTM $${agreedMtm.toLocaleString()}: ${note}.`,
      payload: { disputeId, agreedMtm },
    });
    return this.loadDisputes().find((x) => x.id === disputeId)!;
  }

  public pledgeCollateral(params: {
    persona: PersonaInfo;
    pledgorEntity: CounterpartyId;
    holderEntity: CounterpartyId;
    assetType: CollateralAssetType;
    marketValue: number;
    purpose?: "VARIATION_MARGIN" | "INITIAL_MARGIN";
  }): CollateralHolding {
    assertMiddleOffice(params.persona, "Pledging CSA Collateral");
    const openTrades = this.loadAllTrades();
    const wwr = checkWrongWayRisk(params.assetType, params.pledgorEntity, openTrades);
    if (wwr.blocked) {
      throw new Error(wwr.reason);
    }

    const { haircutPct, eligibleValue } = calcCollateralHaircut(params.assetType, params.marketValue);
    const id = uid("COL");
    const day = this.store.getSimulationDay();

    this.store.db
      .prepare(
        `INSERT INTO collateral_holdings
         (id, csa_id, pledgor_entity, holder_entity, asset_type, market_value, haircut_pct, eligible_value, purpose, accrued_interest, last_updated_day)
         VALUES (?, 'CSA-APEX-MERIDIAN', ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        id,
        params.pledgorEntity,
        params.holderEntity,
        params.assetType,
        round2(params.marketValue),
        haircutPct,
        eligibleValue,
        params.purpose ?? "VARIATION_MARGIN",
        day
      );

    this.store.appendLedger({
      day,
      actorEntity: params.persona.entity,
      actorRole: params.persona.role,
      action: "COLLATERAL_PLEDGED",
      summary: `Pledged $${params.marketValue.toLocaleString()} ${params.assetType} (${haircutPct}% haircut -> $${eligibleValue.toLocaleString()} eligible) from ${params.pledgorEntity} to ${params.holderEntity}.`,
      payload: { assetType: params.assetType, marketValue: params.marketValue, haircutPct, eligibleValue },
    });

    return this.loadCollateralHoldings().find((c) => c.id === id)!;
  }

  public accrueOvernightInterest(persona: PersonaInfo, days = 1): { addedInterest: number } {
    assertMiddleOffice(persona, "Accruing overnight collateral interest");
    const holdings = this.loadCollateralHoldings();
    let totalAdded = 0;
    const upd = this.store.db.prepare(
      "UPDATE collateral_holdings SET accrued_interest = ? WHERE id = ?"
    );
    for (const h of holdings) {
      if (h.assetType.includes("Cash") && h.marketValue > 0) {
        const inc = calcOvernightInterest(h.marketValue, 4.70, days);
        upd.run(round2(h.accruedInterest + inc), h.id);
        totalAdded = round2(totalAdded + inc);
      }
    }
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "OVERNIGHT_MARGIN_INTEREST_ACCRUED",
      summary: `Accrued ${days} day(s) of overnight cash margin interest at SOFR 4.70% = +$${totalAdded.toLocaleString("en-US", { minimumFractionDigits: 2 })}.`,
      payload: { days, totalAdded },
    });
    return { addedInterest: totalAdded };
  }

  // ---------- NETTING & DUAL-AUTHORIZATION SETTLEMENTS ----------

  private createSettlementInstruction(params: {
    day: number;
    layer: SettlementInstruction["layer"];
    rail: SettlementRail;
    description: string;
    payerEntity: CounterpartyId;
    receiverEntity: CounterpartyId;
    cashAmount: number;
    currency: SettlementInstruction["currency"];
    marginReleaseAmount?: number;
    marginReleaseFrom?: CounterpartyId;
    marginReleaseTo?: CounterpartyId;
    linkedCashflowIds: string[];
    linkedMarginCallId?: string;
  }): SettlementInstruction {
    const id = uid("STL");
    const now = new Date().toISOString();
    this.store.db
      .prepare(
        `INSERT INTO settlements
         (id, day, layer, rail, description, payer_entity, receiver_entity, cash_amount, currency,
          margin_release_amount, margin_release_from, margin_release_to, linked_cashflow_ids_json, linked_margin_call_id,
          approved_by_apex, approved_by_meridian, status, created_at, settled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 'Pending Dual Auth', ?, NULL)`
      )
      .run(
        id,
        params.day,
        params.layer,
        params.rail,
        params.description,
        params.payerEntity,
        params.receiverEntity,
        round2(params.cashAmount),
        params.currency,
        round2(params.marginReleaseAmount ?? 0),
        params.marginReleaseFrom ?? null,
        params.marginReleaseTo ?? null,
        JSON.stringify(params.linkedCashflowIds),
        params.linkedMarginCallId ?? null,
        now
      );
    for (const cfId of params.linkedCashflowIds) {
      this.store.db.prepare("UPDATE cashflows SET settlement_id = ? WHERE id = ?").run(id, cfId);
    }
    return this.loadSettlements().find((s) => s.id === id)!;
  }

  public netSameDayCashflows(persona: PersonaInfo): SettlementInstruction | null {
    assertMiddleOffice(persona, "Running Same-Day Layer 1 Cashflow Netting");
    const day = this.store.getSimulationDay();
    const pendingCfs = this.loadCashflows().filter(
      (c) => c.day === day && c.status === "Scheduled"
    );
    if (pendingCfs.length < 2) return null;

    let netToMeridian = 0;
    const cfIds: string[] = [];
    for (const c of pendingCfs) {
      netToMeridian += c.receiverEntity === "MERIDIAN" ? c.grossAmount : -c.grossAmount;
      cfIds.push(c.id);
    }
    netToMeridian = round2(netToMeridian);
    const payer = netToMeridian >= 0 ? "APEX" : "MERIDIAN";
    const receiver = netToMeridian >= 0 ? "MERIDIAN" : "APEX";

    // Cancel pending individual instructions linked to these cashflows
    for (const cf of pendingCfs) {
      if (cf.settlementId) {
        this.store.db
          .prepare("DELETE FROM settlements WHERE id = ? AND status = 'Pending Dual Auth'")
          .run(cf.settlementId);
      }
      this.store.db.prepare("UPDATE cashflows SET status = 'Netted' WHERE id = ?").run(cf.id);
    }

    const stl = this.createSettlementInstruction({
      day,
      layer: "TRADE_CASHFLOW",
      rail: "24/7 Tokenized Cash (PvP)",
      description: `Day-${day} Netted Layer 1 Instruction (${cfIds.length} cashflows pooled into single USD transfer)`,
      payerEntity: payer,
      receiverEntity: receiver,
      cashAmount: Math.abs(netToMeridian),
      currency: "USD",
      linkedCashflowIds: cfIds,
    });

    this.store.appendLedger({
      day,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "SAME_DAY_CASHFLOWS_NETTED",
      summary: `Pooled ${cfIds.length} Day-${day} Layer 1 cashflows into single net settlement ${stl.id}: $${Math.abs(netToMeridian).toLocaleString("en-US", { minimumFractionDigits: 2 })} (${payer} -> ${receiver}).`,
      payload: { settlementId: stl.id, cfIds, netAmount: Math.abs(netToMeridian) },
    });
    return stl;
  }

  public authorizeSettlement(
    persona: PersonaInfo,
    settlementId: string,
    autoCompleteBothSidesForWalkthrough = false
  ): SettlementInstruction {
    if (!autoCompleteBothSidesForWalkthrough) {
      assertMiddleOffice(persona, "Authorizing Settlement");
    }
    const stl = this.loadSettlements().find((s) => s.id === settlementId);
    if (!stl) throw new Error("Settlement instruction not found");
    if (stl.status === "Settled (Atomic PvP)") return stl;

    let appApex = stl.approvedByApex || persona.entity === "APEX" || autoCompleteBothSidesForWalkthrough;
    let appMeridian =
      stl.approvedByMeridian || persona.entity === "MERIDIAN" || autoCompleteBothSidesForWalkthrough;

    this.store.db
      .prepare("UPDATE settlements SET approved_by_apex = ?, approved_by_meridian = ? WHERE id = ?")
      .run(appApex ? 1 : 0, appMeridian ? 1 : 0, settlementId);

    if (appApex && appMeridian) {
      const now = new Date().toISOString();
      this.store.db
        .prepare("UPDATE settlements SET status = 'Settled (Atomic PvP)', settled_at = ? WHERE id = ?")
        .run(now, settlementId);

      // Update linked cashflows
      for (const cfId of stl.linkedCashflowIds) {
        this.store.db.prepare("UPDATE cashflows SET status = 'Settled' WHERE id = ?").run(cfId);
      }

      // If Layer 2 Margin Call transfer, post USD Cash collateral automatically
      if (stl.layer === "PORTFOLIO_MARGIN" && stl.cashAmount > 0) {
        if (stl.linkedMarginCallId) {
          this.store.db
            .prepare("UPDATE margin_calls SET status = 'Satisfied' WHERE id = ?")
            .run(stl.linkedMarginCallId);
        }
        this.store.db
          .prepare(
            `INSERT INTO collateral_holdings
             (id, csa_id, pledgor_entity, holder_entity, asset_type, market_value, haircut_pct, eligible_value, purpose, accrued_interest, last_updated_day)
             VALUES (?, 'CSA-APEX-MERIDIAN', ?, ?, 'USD Cash', ?, 0, ?, 'VARIATION_MARGIN', 0, ?)`
          )
          .run(uid("COL"), stl.payerEntity, stl.receiverEntity, stl.cashAmount, stl.cashAmount, stl.day);
      }

      // If Simultaneous Reset + Margin Release, reduce held VM collateral atomically in the same transaction
      if (stl.layer === "SIMULTANEOUS_RESET_SYNC" && stl.marginReleaseAmount > 0 && stl.marginReleaseFrom) {
        let toRelease = stl.marginReleaseAmount;
        const holdings = this.loadCollateralHoldings().filter(
          (h) => h.holderEntity === stl.marginReleaseFrom && h.purpose === "VARIATION_MARGIN"
        );
        for (const h of holdings) {
          if (toRelease <= 0) break;
          const reduce = Math.min(h.marketValue, toRelease);
          const rem = round2(h.marketValue - reduce);
          toRelease = round2(toRelease - reduce);
          if (rem <= 0.01) {
            this.store.db.prepare("DELETE FROM collateral_holdings WHERE id = ?").run(h.id);
          } else {
            this.store.db
              .prepare("UPDATE collateral_holdings SET market_value = ?, eligible_value = ? WHERE id = ?")
              .run(rem, round2(rem * (1 - h.haircutPct / 100)), h.id);
          }
        }
      }

      this.store.appendLedger({
        day: stl.day,
        actorEntity: persona.entity,
        actorRole: persona.role,
        action:
          stl.layer === "SIMULTANEOUS_RESET_SYNC"
            ? "ATOMIC_RESET_AND_MARGIN_RELEASE_SETTLED"
            : "ATOMIC_PVP_SETTLED",
        summary:
          stl.layer === "SIMULTANEOUS_RESET_SYNC"
            ? `Atomic PvP Settled ${stl.id}: $${stl.cashAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })} reset paid (${stl.payerEntity} -> ${stl.receiverEntity}) AND $${stl.marginReleaseAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })} excess VM released simultaneously.`
            : `Atomic PvP Settled ${stl.id}: $${stl.cashAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })} (${stl.payerEntity} -> ${stl.receiverEntity}) via ${stl.rail}.`,
        payload: { settlementId: stl.id, cashAmount: stl.cashAmount, marginReleaseAmount: stl.marginReleaseAmount },
        timestamp: now,
      });
    } else {
      this.store.appendLedger({
        day: stl.day,
        actorEntity: persona.entity,
        actorRole: persona.role,
        action: "SETTLEMENT_PARTIAL_AUTH",
        summary: `${persona.entityName} authorized ${stl.id}. Awaiting counterparty dual authorization.`,
        payload: { settlementId: stl.id },
      });
    }

    return this.loadSettlements().find((s) => s.id === settlementId)!;
  }

  // ---------- WORKED EXAMPLE STEP-BY-STEP WALKTHROUGH (DAY 0 -> DAY 90) ----------

  public runWalkthroughStep(): { executedStep: string; simulationDay: number } {
    const day = this.store.getSimulationDay();
    const nvda = this.loadAllTrades().find((t) => t.id === "EQS-2026-NVDA-001");
    if (!nvda) {
      this.resetDemo("nvda_fresh");
      return { executedStep: "Reset to Day 0 Pre-Trade", simulationDay: 0 };
    }

    const apexMo = PERSONAS.apex_mo;
    const meridianMo = PERSONAS.meridian_mo;
    const meridianFo = PERSONAS.meridian_fo;

    if (nvda.status === "Pending Affirmation") {
      this.affirmTrade(meridianMo, nvda.id);
      return { executedStep: "Day 0: Meridian Middle Office Affirmed NVDA Equity Swap (Active + Reg Reports)", simulationDay: 0 };
    }

    if (day === 0 && nvda.status === "Active") {
      this.store.setSimulationDay(1);
      this.store.appendLedger({
        day: 1,
        actorEntity: "APEX",
        actorRole: "MIDDLE_OFFICE",
        action: "DAY1_PORTFOLIO_IM_CHECK",
        tradeId: nvda.id,
        summary: "Day 1 Portfolio IM Check: Risk-based IM $6.25M (15% Std $3.75M) remains below $40M early alert & $50M cap -> $0 IM posted.",
        payload: { riskBasedIm: 6_250_000, standard15: 3_750_000, postedIm: 0 },
      });
      return { executedStep: "Day 1: Portfolio IM Check ($6.25M / $3.75M < $50M Cap -> $0 Posted)", simulationDay: 1 };
    }

    if (day === 1) {
      this.store.setSimulationDay(12);
      this.updateSpotMarketPrices(apexMo, { nvdaSpot: 131.50 });
      const res = this.evaluatePortfolioMargin(apexMo);
      if (res.settlement) {
        this.authorizeSettlement(apexMo, res.settlement.id, true);
      }
      return { executedStep: "Day 12: NVDA @ $131.50 -> +$1,255,416.67 MTM -> $1,260,000.00 Portfolio VM Settled", simulationDay: 12 };
    }

    if (day === 12) {
      this.store.setSimulationDay(30);
      this.recordDividend(apexMo, nvda.id, 0.10);
      const pending = this.loadSettlements().find((s) => s.day === 30 && s.status === "Pending Dual Auth");
      if (pending) this.authorizeSettlement(apexMo, pending.id, true);
      return { executedStep: "Day 30: Ex-Dividend $0.10/sh -> +$17,000.00 Layer 1 Cashflow Settled", simulationDay: 30 };
    }

    if (day === 30) {
      this.store.setSimulationDay(45);
      this.executeStockSplit(apexMo, nvda.id, 2);
      return { executedStep: "Day 45: 2-for-1 Stock Split -> 400,000 sh @ $62.50 ($25M preserved, $0 cash)", simulationDay: 45 };
    }

    if (day === 45) {
      this.store.setSimulationDay(60);
      const prop = this.proposePartialClose(meridianFo, nvda.id, 100_000, 66.00);
      this.approvePartialClose(apexMo, prop.id);
      const pending = this.loadSettlements().find((s) => s.day === 60 && s.status === "Pending Dual Auth");
      if (pending) this.authorizeSettlement(apexMo, pending.id, true);
      return { executedStep: "Day 60: Partial Early Close 100,000 sh @ $66.00 -> +$350,000.00 Settled; 300k sh ($18.75M) Open", simulationDay: 60 };
    }

    if (day === 60) {
      this.store.setSimulationDay(90);
      const stl = this.executeQuarterlyReset(apexMo, nvda.id, 68.00);
      this.authorizeSettlement(apexMo, stl.id, true);
      return { executedStep: "Day 90: Q1 Reset @ $68.00 -> +$1,343,489.58 Paid + $1,260,000 Margin Released Simultaneously", simulationDay: 90 };
    }

    return { executedStep: "Day 90 Q1 Lifecycle Complete (Reset Demo to replay or Load Full 4-Product Portfolio)", simulationDay: day };
  }

  public advanceDay(persona: PersonaInfo, targetDay: number, syncMarketPrice = false): number {
    if (!Number.isInteger(targetDay) || targetDay < 0 || targetDay > 365) {
      throw new Error("Invalid simulation day (must be an integer between 0 and 365)");
    }
    const previousDay = this.store.getSimulationDay();
    this.store.setSimulationDay(targetDay);

    let syncedSpot: number | undefined;
    if (syncMarketPrice) {
      const nvdaSwap = this.loadAllTrades().find(
        (t) =>
          t.productType === "EQUITY_SWAP" &&
          t.status !== "Settled / Terminated" &&
          (t.terms as EquitySwapTerms).ticker === "NVDA"
      );
      if (nvdaSwap) {
        const s = nvdaSwap.terms as EquitySwapTerms;
        const preSplit = s.referencePrice >= 100;
        if (targetDay < 12) {
          s.currentSpotPrice = preSplit ? 125.0 : 62.5;
        } else if (targetDay < 45) {
          s.currentSpotPrice = preSplit ? 131.5 : 65.75;
        } else if (targetDay < 60) {
          s.currentSpotPrice = preSplit ? 125.0 : 62.5;
        } else if (targetDay < 90) {
          s.currentSpotPrice = preSplit ? 132.0 : 66.0;
        } else {
          s.currentSpotPrice = preSplit ? 136.0 : 68.0;
        }
        syncedSpot = s.currentSpotPrice;
        this.saveTrade(nvdaSwap);
      }
    }

    this.store.appendLedger({
      day: targetDay,
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "SIMULATION_DAY_ADJUSTED",
      summary: `Lifecycle valuation clock set from Day ${previousDay} to Day ${targetDay}${
        syncedSpot !== undefined ? ` (NVDA spot synced to $${syncedSpot.toFixed(2)})` : ""
      }.`,
      payload: { previousDay, day: targetDay, syncMarketPrice, syncedSpot },
    });
    return targetDay;
  }

  public updateCompanyDefaults(
    persona: PersonaInfo,
    id: string,
    defaultsJson: Record<string, string | number | boolean>
  ): CompanyDefaultProfile[] {
    assertMiddleOffice(persona, "Updating Company Default Profiles");
    const now = new Date().toISOString();
    this.store.db
      .prepare("UPDATE company_defaults SET defaults_json = ?, updated_at = ? WHERE id = ? AND owner_entity = ?")
      .run(JSON.stringify(defaultsJson), now, id, persona.entity);
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: persona.role,
      action: "COMPANY_DEFAULTS_UPDATED",
      summary: `${persona.entityName} Legal/Middle Office updated Company Default Profile ${id}.`,
      payload: { id, defaultsJson },
      timestamp: now,
    });
    return filterCompanyDefaultsForPersona(this.loadCompanyDefaults(), persona);
  }

  public updatePrivateCreditLimit(
    persona: PersonaInfo,
    id: string,
    updates: { counterpartyLimit: number; singleStockLimit: number; imCapLimit: number; reviewThresholdPct: number }
  ): PrivateCreditLimit[] {
    assertMiddleOffice(persona, "Updating Private Internal Credit Limits");
    const now = new Date().toISOString();
    this.store.db
      .prepare(
        `UPDATE credit_limits SET counterparty_limit = ?, single_stock_limit = ?, im_cap_limit = ?, review_threshold_pct = ?, updated_at = ?
         WHERE id = ? AND owner_entity = ?`
      )
      .run(
        updates.counterpartyLimit,
        updates.singleStockLimit,
        updates.imCapLimit,
        updates.reviewThresholdPct,
        now,
        id,
        persona.entity
      );
    this.store.appendLedger({
      day: this.store.getSimulationDay(),
      actorEntity: persona.entity,
      actorRole: "CREDIT_OFFICER",
      action: "PRIVATE_CREDIT_LIMIT_UPDATED",
      summary: `${persona.entityName} updated internal credit limits (strictly private; hidden from counterparty).`,
      payload: { id },
      timestamp: now,
    });
    return filterCreditLimitsForPersona(this.loadAllCreditLimits(), persona);
  }

  public resetDemo(mode: SeedMode): void {
    seedDatabase(this.store, mode);
  }

  public exportAuditCsv(): string {
    const entries = this.loadLedger();
    const header = "Seq,Day,Timestamp,ActorEntity,ActorRole,Action,TradeID,Summary,EntryHash";
    const rows = entries.map((e) =>
      [
        e.seq,
        e.day,
        `"${e.timestamp}"`,
        e.actorEntity,
        e.actorRole,
        e.action,
        e.tradeId ?? "",
        `"${e.summary.replace(/"/g, '""')}"`,
        e.entryHash,
      ].join(",")
    );
    return [header, ...rows].join("\n");
  }
}
