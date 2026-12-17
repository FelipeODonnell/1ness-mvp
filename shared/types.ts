export type ParticipantEntityId = "APEX" | "MERIDIAN";
export type CounterpartyId = "APEX" | "MERIDIAN" | "VANGUARD" | "LCH";
export type RoleId = "FRONT_OFFICE" | "MIDDLE_OFFICE" | "ADMIN";
export type PersonaId = "apex_fo" | "apex_mo" | "meridian_fo" | "meridian_mo" | "admin";
export type ThemeId = "classic" | "terminal" | "nordic";

export interface PersonaInfo {
  id: PersonaId;
  entity: ParticipantEntityId | "ADMIN";
  entityName: string;
  role: RoleId;
  roleLabel: string;
  shortLabel: string;
}

export type ProductType = "EQUITY_SWAP" | "EQUITY_OPTION" | "IRS" | "SWAPTION";

export type TradeStatus =
  | "Draft"
  | "Pending Credit Approval"
  | "Pending Affirmation"
  | "Pending Upfront Fee"
  | "Active"
  | "Partial Close Proposed"
  | "Disputed"
  | "Settled / Terminated";

export type CreditStatus = "Pass" | "Review Required" | "Blocked";
export type LegalConfirmMode = "Short-Form" | "Long-Form";
export type Currency = "USD" | "EUR" | "GBP" | "JPY";
export type SettlementRail = "24/7 Tokenized Cash (PvP)" | "Fedwire / Bank Wire";

export type CollateralAssetType =
  | "USD Cash"
  | "EUR Cash"
  | "GBP Cash"
  | "JPY Cash"
  | "US Treasuries 1-5Y"
  | "US Treasuries 5-10Y"
  | "US Treasuries 10Y+"
  | "MSFT Equity"
  | "NVDA Equity"
  | "AAPL Equity"
  | "APEX Equity"
  | "MERIDIAN Equity";

export interface FinancingSegment {
  fromDay: number;
  toDay: number;
  days: number;
  notional: number;
}

export interface DeviationFlag {
  field: string;
  label: string;
  standardDefault: string;
  submittedValue: string;
  approved: boolean;
  approvedBy?: string;
}

export interface GuidedClauseInfo {
  clause: string;
  operationalPurpose: string;
  standardDefault: string;
  marketExample: string;
}

export interface EquitySwapTerms {
  ticker: string;
  exchange: string;
  equityPayer: CounterpartyId;
  equityReceiver: CounterpartyId;
  initialShares: number;
  openShares: number;
  initialPrice: number;
  referencePrice: number;
  valuationMethod: "Agreed Print" | "VWAP" | "Official Exchange Close";
  initialNotional: number;
  openNotional: number;
  currency: Currency;
  effectiveDay: number;
  maturityDays: number;
  resetSchedule: "Monthly" | "Quarterly" | "Semi-Annual" | "Bullet";
  cashSettlementLag: "T+1 Business Day" | "T+2 New York Business Days";
  partialEarlyUnwindAllowed: boolean;
  netDividendPct: number;
  dividendPaymentTiming: "Pay on Ex-Date + Lag" | "Issuer Pay Date" | "Pay at Next Reset";
  specialDividendsRule: "Pass Through at 85% Cash" | "Adjust Reference Price";
  stockSplitRule: "Automatic Proportional Adjust ($0 Cash)";
  calculationAgent: "Apex Bank" | "Joint Calculation Agent" | "Market Standard";
  mergerEvent: "Calculation Agent Adjustment first" | "Modified Adjustment" | "Cancellation & Payment";
  tenderOfferDelisting: "Proportional Adj / Official VWAP Close-Out";
  hedgingDisruption: "Notice Required; 8-Day Close Carry" | "Mutual Mid-Market Close-Out";
  benchmarkRate: "USD SOFR Overnight" | "EUR ESTR" | "GBP SONIA" | "Fixed";
  benchmarkBasePct: number;
  financingSpreadBps: number;
  allInFinancingRatePct: number;
  dayCount: "Actual/360" | "Actual/365";
  businessDayRoll: "Modified Following (USNY)";
  fundSleeveAllocation: string;
  settlementRail: SettlementRail;
  currentSpotPrice: number;
  currentResetStartDay: number;
  completedSegmentsInPeriod: FinancingSegment[];
}

export interface EquityOptionTerms {
  ticker: string;
  exchange: string;
  optionType: "Call" | "Put";
  exerciseStyle: "European" | "American";
  sellerEntity: CounterpartyId;
  buyerEntity: CounterpartyId;
  shares: number;
  strikePrice: number;
  referenceSpotPrice: number;
  strikeNotional: number;
  currency: Currency;
  effectiveDay: number;
  maturityDays: number;
  expirationValuationTime: string;
  feePerShare: number;
  totalUpfrontFee: number;
  feeValueDay: number;
  settlementMethod: "Cash Settlement" | "Physical Delivery";
  autoExerciseThreshold: number;
  marginRule: "Strict One-Way Seller Only";
  currentSpotPrice: number;
  realizedExpiryClose?: number;
  fundSleeveAllocation: string;
  settlementRail: SettlementRail;
}

export interface IrsTerms {
  fixedPayer: CounterpartyId;
  floatingPayer: CounterpartyId;
  notional: number;
  currency: Currency;
  principalExchange: false;
  effectiveDay: number;
  maturityYears: number;
  upfrontFee: number;
  fixedRatePct: number;
  fixedFrequency: "Annual" | "Semi-Annual" | "Quarterly";
  fixedDayCount: "Actual/360" | "30/360";
  businessDayRoll: string;
  floatingBenchmark: "USD SOFR Overnight" | "EUR ESTR" | "GBP SONIA" | "JPY TONA";
  floatingCompounding: string;
  floatingSpreadBps: number;
  floatingFrequency: "Annual" | "Semi-Annual" | "Quarterly";
  currentFloatingRatePct: number;
  currentRateShiftBps: number;
  dv01PerBp: number;
  clearingDestination: "Direct (Bilateral CSA)" | "LCH SwapClear" | "CME Clearing" | "Eurex";
  clearedStatus: "Bilateral" | "Cleared (Atomic Novation)" | "Compressed / Torn Up";
  compressionEligible: boolean;
  fundSleeveAllocation: string;
  settlementRail: SettlementRail;
}

export interface SwaptionTerms {
  sellerEntity: CounterpartyId;
  buyerEntity: CounterpartyId;
  swaptionType: "Payer" | "Receiver";
  exerciseStyle: "European" | "Bermudan";
  optionTenor: string;
  swapTenor: string;
  notional: number;
  currency: Currency;
  strikeRatePct: number;
  expiryDay: number;
  cutoffClock: string;
  settlementStyle: "Physical (Spawn Live 5Y Swap)" | "Cash-Settled";
  feeBps: number;
  totalUpfrontFee: number;
  feeValueDay: number;
  underlyingClearingTarget: "Direct under Bilateral CSA" | "LCH SwapClear" | "CME Clearing";
  annuityFactor: number;
  preExpiryMarginRule: "Strict One-Way Seller Only";
  currentForwardSwapRatePct: number;
  expiryOutcome?: "Physical Swap Spawned" | "Cash Settled" | "Expired OTM";
  spawnedSwapId?: string;
  fundSleeveAllocation: string;
  settlementRail: SettlementRail;
}

export type AnyProductTerms = EquitySwapTerms | EquityOptionTerms | IrsTerms | SwaptionTerms;

export interface TradeRecord {
  id: string;
  productType: ProductType;
  partyA: CounterpartyId;
  partyB: CounterpartyId;
  initiatorEntity: ParticipantEntityId;
  status: TradeStatus;
  creditStatus: CreditStatus;
  creditReason?: string;
  legalMode: LegalConfirmMode;
  legalReference: string;
  companyDefaultProfile: string;
  deviations: DeviationFlag[];
  csaId: string;
  clearedAt?: string;
  terms: AnyProductTerms;
  createdDay: number;
  affirmedDay?: number;
  affirmedBy?: string;
  upfrontFeePaidDay?: number;
  createdAt: string;
  updatedAt: string;
  // Privacy indicator exposed to counterparty without exposing internal limits
  counterpartyCreditReady: boolean | "Pending Credit Approval";
}

export interface CashflowEvent {
  id: string;
  tradeId: string;
  day: number;
  eventType:
    | "UPFRONT_FEE"
    | "DIVIDEND"
    | "PARTIAL_CLOSE"
    | "QUARTERLY_RESET"
    | "OPTION_EXPIRY"
    | "SWAPTION_CASH"
    | "IRS_COUPON";
  description: string;
  payerEntity: CounterpartyId;
  receiverEntity: CounterpartyId;
  grossAmount: number;
  currency: Currency;
  status: "Scheduled" | "Netted" | "Settled";
  settlementId?: string;
  createdAt: string;
}

export interface PartialCloseProposal {
  id: string;
  tradeId: string;
  proposedBy: ParticipantEntityId;
  day: number;
  closeShares: number;
  exitPrice: number;
  realizedCash: number;
  payerEntity: CounterpartyId;
  receiverEntity: CounterpartyId;
  status: "Pending Approval" | "Approved" | "Rejected";
  createdAt: string;
}

export interface MarginCall {
  id: string;
  csaId: string;
  day: number;
  callType: "VARIATION_MARGIN" | "INITIAL_MARGIN";
  portfolioMtmApex: number;
  portfolioMtmCounterparty: number;
  undisputedFloorCall: number;
  contestedVariance: number;
  roundedCallAmount: number;
  payerEntity: CounterpartyId;
  receiverEntity: CounterpartyId;
  status: "Satisfied" | "Pending Transfer" | "Split Settled / Disputed" | "Released";
  breakdown: Array<{ tradeId: string; label: string; mtm: number }>;
  createdAt: string;
}

export interface DisputeCase {
  id: string;
  marginCallId: string;
  day: number;
  apexMarkSummary: string;
  counterpartyMarkSummary: string;
  apexPortfolioMtm: number;
  counterpartyPortfolioMtm: number;
  varianceAmount: number;
  undisputedCashSettled: number;
  status: "Open Morning Dispute" | "Escalated to Trading" | "Resolved";
  resolutionNote?: string;
  createdAt: string;
}

export interface EscalationCase {
  id: string;
  tradeId: string;
  raisedByPersona: PersonaId;
  reason: string;
  suggestedPrice?: number;
  confirmedPrice?: number;
  status: "Open" | "Resolved by Trading";
  createdAt: string;
}

export interface CollateralHolding {
  id: string;
  csaId: string;
  pledgorEntity: CounterpartyId;
  holderEntity: CounterpartyId;
  assetType: CollateralAssetType;
  marketValue: number;
  haircutPct: number;
  eligibleValue: number;
  purpose: "VARIATION_MARGIN" | "INITIAL_MARGIN";
  accruedInterest: number;
  lastUpdatedDay: number;
}

export interface SettlementInstruction {
  id: string;
  day: number;
  layer: "TRADE_CASHFLOW" | "PORTFOLIO_MARGIN" | "SIMULTANEOUS_RESET_SYNC";
  rail: SettlementRail;
  description: string;
  payerEntity: CounterpartyId;
  receiverEntity: CounterpartyId;
  cashAmount: number;
  currency: Currency;
  marginReleaseAmount: number;
  marginReleaseFrom?: CounterpartyId;
  marginReleaseTo?: CounterpartyId;
  linkedCashflowIds: string[];
  linkedMarginCallId?: string;
  approvedByApex: boolean;
  approvedByMeridian: boolean;
  status: "Pending Dual Auth" | "Settled (Atomic PvP)";
  createdAt: string;
  settledAt?: string;
}

export interface RegulatoryReport {
  id: string;
  tradeId: string;
  regime: "CFTC Part 45" | "EMIR Refit";
  uti: string;
  snapshotJson: string;
  generatedAt: string;
}

export interface LegalAgreement {
  id: string;
  partyA: CounterpartyId;
  partyB: CounterpartyId;
  hasIsda: boolean;
  isdaReference: string;
  governingLaw: string;
  threshold: number;
  mta: number;
  rounding: number;
  imAlertLevel: number;
  imRegulatoryCap: number;
}

export interface CompanyDefaultProfile {
  id: string;
  ownerEntity: ParticipantEntityId;
  productType: ProductType;
  profileName: string;
  lockedClauses: string[];
  defaultsJson: Record<string, string | number | boolean>;
  updatedAt: string;
}

export interface PrivateCreditLimit {
  id: string;
  ownerEntity: ParticipantEntityId;
  counterpartyEntity: CounterpartyId;
  counterpartyLimit: number;
  singleStockLimit: number;
  imCapLimit: number;
  clearingBrokerLimit: number;
  reviewThresholdPct: number;
  updatedAt: string;
}

export interface LedgerEntry {
  seq: number;
  day: number;
  actorEntity: string;
  actorRole: string;
  action: string;
  tradeId?: string;
  summary: string;
  payloadJson: string;
  prevHash: string;
  entryHash: string;
  timestamp: string;
}

export interface PreTradeCheckResult {
  creditStatus: CreditStatus;
  reasons: string[];
  legalMode: LegalConfirmMode;
  legalReference: string;
  deviations: DeviationFlag[];
  newTradeNotional: number;
  singleStockExposureAfter: number;
  singleStockLimit: number;
  counterpartyExposureAfter: number;
  counterpartyLimit: number;
  projectedPortfolioIm: number;
  imAlertLevel: number;
  imRegulatoryCap: number;
}

export interface PortfolioSummary {
  day: number;
  csaThreshold: number;
  csaMta: number;
  csaRounding: number;
  imAlertLevel: number;
  imRegulatoryCap: number;
  netPortfolioMtm: number;
  postedVmNetToMeridian: number;
  totalCollateralMarketValue: number;
  totalCollateralEligibleValue: number;
  totalAccruedOvernightInterest: number;
  riskBasedIm: number;
  standard15Im: number;
  postedIm: number;
  imHeadroomToAlert: number;
  imHeadroomToCap: number;
  tradeBreakdown: Array<{
    tradeId: string;
    productType: ProductType;
    label: string;
    status: TradeStatus;
    mtmToMeridian: number;
    imContributionRiskBased: number;
    imContributionStandard: number;
    marginRuleNote: string;
  }>;
}

export interface AppStateSnapshot {
  persona: PersonaInfo;
  simulationDay: number;
  ledgerIntegrity: { valid: boolean; totalEntries: number; brokenSeq?: number };
  trades: TradeRecord[];
  cashflows: CashflowEvent[];
  partialCloseProposals: PartialCloseProposal[];
  marginCalls: MarginCall[];
  disputes: DisputeCase[];
  escalations: EscalationCase[];
  collateralHoldings: CollateralHolding[];
  settlements: SettlementInstruction[];
  regulatoryReports: RegulatoryReport[];
  legalAgreements: LegalAgreement[];
  companyDefaults: CompanyDefaultProfile[];
  privateCreditLimits: PrivateCreditLimit[];
  ledger: LedgerEntry[];
  portfolioSummary: PortfolioSummary;
  guidedClauses: GuidedClauseInfo[];
  counterparties: Array<{ id: CounterpartyId; name: string; shortCode: string }>;
}
