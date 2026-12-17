import {
  DEFAULT_EQUITY_OPTION_TERMS,
  DEFAULT_EQUITY_SWAP_TERMS,
  DEFAULT_IRS_TERMS,
  DEFAULT_SWAPTION_TERMS,
} from "../shared/defaults.ts";
import { round2 } from "../shared/math.ts";
import type { LedgerStore } from "./db.ts";

export type SeedMode = "nvda_fresh" | "full_portfolio";

export function seedDatabase(store: LedgerStore, mode: SeedMode = "nvda_fresh"): void {
  store.clearAllTables();
  const now = new Date().toISOString();
  store.setSimulationDay(0);

  // 1. Counterparties
  const insertCp = store.db.prepare(
    "INSERT INTO counterparties (id, name, short_code) VALUES (?, ?, ?)"
  );
  insertCp.run("APEX", "Apex Bank N.A.", "APEX");
  insertCp.run("MERIDIAN", "Meridian Multi-Strategy Fund", "MERIDIAN");
  insertCp.run("VANGUARD", "Vanguard Institutional (No ISDA)", "VANGUARD");
  insertCp.run("LCH", "LCH SwapClear (CCP)", "LCH");

  // 2. Legal Agreements (ISDA 2002 + VM CSA vs Long-Form)
  const insertLeg = store.db.prepare(
    `INSERT INTO legal_agreements
     (id, party_a, party_b, has_isda, isda_reference, governing_law, threshold, mta, rounding, im_alert_level, im_regulatory_cap)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertLeg.run(
    "CSA-APEX-MERIDIAN",
    "APEX",
    "MERIDIAN",
    1,
    "ISDA 2002 Master Agreement + VM CSA (LIVE)",
    "New York Law",
    0,
    250_000,
    10_000,
    40_000_000,
    50_000_000
  );
  insertLeg.run(
    "LONGFORM-APEX-VANGUARD",
    "APEX",
    "VANGUARD",
    0,
    "Long-Form Confirmation Required (No Standing ISDA)",
    "New York Law",
    0,
    250_000,
    10_000,
    40_000_000,
    50_000_000
  );
  insertLeg.run(
    "CCP-LCH-SWAPCLEAR",
    "APEX",
    "LCH",
    1,
    "LCH SwapClear Cleared Derivatives Rulebook",
    "English Law",
    0,
    100_000,
    10_000,
    40_000_000,
    50_000_000
  );

  // 3. Private Internal Credit Limits (strictly isolated per owner_entity)
  const insertLimit = store.db.prepare(
    `INSERT INTO credit_limits
     (id, owner_entity, counterparty_entity, counterparty_limit, single_stock_limit, im_cap_limit, clearing_broker_limit, review_threshold_pct, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  // Apex internal credit limits
  insertLimit.run("LIM-APEX-MER", "APEX", "MERIDIAN", 75_000_000, 40_000_000, 50_000_000, 250_000_000, 80, now);
  insertLimit.run("LIM-APEX-VAN", "APEX", "VANGUARD", 60_000_000, 35_000_000, 50_000_000, 200_000_000, 80, now);
  // Meridian internal counterparty credit limits (completely separate)
  insertLimit.run("LIM-MER-APEX", "MERIDIAN", "APEX", 90_000_000, 45_000_000, 50_000_000, 250_000_000, 80, now);

  // 4. Company Default Profiles
  const insertDef = store.db.prepare(
    `INSERT INTO company_defaults
     (id, owner_entity, product_type, profile_name, locked_clauses_json, defaults_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const eqDefaults = {
    calculationAgent: "Apex Bank",
    mergerEvent: "Calculation Agent Adjustment first",
    tenderOfferDelisting: "Proportional Adj / Official VWAP Close-Out",
    hedgingDisruption: "Notice Required; 8-Day Close Carry",
    dayCount: "Actual/360",
    cashSettlementLag: "T+2 New York Business Days",
    netDividendPct: 85,
    partialEarlyUnwindAllowed: true,
    governingLaw: "New York Law",
    definitions: "2002 ISDA Equity Derivatives Definitions",
  };
  for (const entity of ["APEX", "MERIDIAN"] as const) {
    insertDef.run(
      `DEF-${entity}-EQS`,
      entity,
      "EQUITY_SWAP",
      `${entity === "APEX" ? "Apex" : "Meridian"} Standard US Equities Profile`,
      JSON.stringify(["governingLaw", "definitions"]),
      JSON.stringify(eqDefaults),
      now
    );
    insertDef.run(
      `DEF-${entity}-OPT`,
      entity,
      "EQUITY_OPTION",
      "Standard European Option Defaults",
      JSON.stringify(["governingLaw", "definitions"]),
      JSON.stringify({ settlementMethod: "Cash Settlement", autoExerciseThreshold: 0.01 }),
      now
    );
    insertDef.run(
      `DEF-${entity}-IRS`,
      entity,
      "IRS",
      "ISDA 2002 + 2021 IR Definitions",
      JSON.stringify(["governingLaw", "definitions"]),
      JSON.stringify({ fixedDayCount: "Actual/360", businessDayRoll: "Modified Following (USNY / GBLO)" }),
      now
    );
    insertDef.run(
      `DEF-${entity}-SWP`,
      entity,
      "SWAPTION",
      "ISDA 2002 + 2021 IR Definitions (Swaption)",
      JSON.stringify(["governingLaw", "definitions"]),
      JSON.stringify({ cutoffClock: "11:00 AM New York Time", annuityFactor: 4.42 }),
      now
    );
  }

  // 5. Initial Trade(s)
  const insertTrade = store.db.prepare(
    `INSERT INTO trades
     (id, product_type, party_a, party_b, initiator_entity, status, credit_status, credit_reason,
      legal_mode, legal_reference, company_default_profile, deviations_json, csa_id, cleared_at,
      terms_json, created_day, affirmed_day, affirmed_by, upfront_fee_paid_day, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  if (mode === "nvda_fresh") {
    insertTrade.run(
      "EQS-2026-NVDA-001",
      "EQUITY_SWAP",
      "APEX",
      "MERIDIAN",
      "APEX",
      "Pending Affirmation",
      "Pass",
      "Internal Credit Check Passed: Meridian ($25M/$75M), NVDA ($25M/$40M), IM ($6.25M/$50M cap).",
      "Short-Form",
      "ISDA 2002 Master Agreement + VM CSA (LIVE)",
      "Apex Standard US Equities Profile",
      "[]",
      "CSA-APEX-MERIDIAN",
      null,
      JSON.stringify(DEFAULT_EQUITY_SWAP_TERMS),
      0,
      null,
      null,
      null,
      now,
      now
    );

    store.appendLedger({
      day: 0,
      actorEntity: "APEX",
      actorRole: "FRONT_OFFICE",
      action: "TRADE_BOOKED",
      tradeId: "EQS-2026-NVDA-001",
      summary: "Apex Trading booked 200,000 NVDA @ $125.00 ($25.0M) Equity Swap (ISDA 2002 Short-Form). Pending Meridian Affirmation.",
      payload: { ticker: "NVDA", shares: 200_000, price: 125, notional: 25_000_000, financingRate: 5.35, netDivPct: 85 },
      timestamp: now,
    });
    return;
  }

  // Full 4-Product Institutional Portfolio Mode
  store.setSimulationDay(12);
  const nvdaDay12 = { ...DEFAULT_EQUITY_SWAP_TERMS, currentSpotPrice: 131.50 };
  insertTrade.run(
    "EQS-2026-NVDA-001",
    "EQUITY_SWAP",
    "APEX",
    "MERIDIAN",
    "APEX",
    "Active",
    "Pass",
    "Internal Credit Check Passed: $25M NVDA within $40M single-stock limit.",
    "Short-Form",
    "ISDA 2002 Master Agreement + VM CSA (LIVE)",
    "Apex Standard US Equities Profile",
    "[]",
    "CSA-APEX-MERIDIAN",
    null,
    JSON.stringify(nvdaDay12),
    0,
    0,
    "Meridian Middle Office",
    null,
    now,
    now
  );

  const optDay12 = { ...DEFAULT_EQUITY_OPTION_TERMS, currentSpotPrice: 242.0 };
  insertTrade.run(
    "OPT-2026-AAPL-002",
    "EQUITY_OPTION",
    "APEX",
    "MERIDIAN",
    "APEX",
    "Active",
    "Pass",
    "Internal Credit Check Passed: AAPL Option Writer line within cap.",
    "Short-Form",
    "ISDA 2002 Master Agreement + VM CSA (LIVE)",
    "Standard European Option Defaults",
    "[]",
    "CSA-APEX-MERIDIAN",
    null,
    JSON.stringify(optDay12),
    0,
    0,
    "Meridian Middle Office",
    2,
    now,
    now
  );

  const irsDay12 = { ...DEFAULT_IRS_TERMS, currentRateShiftBps: 15, currentFloatingRatePct: 4.45 };
  insertTrade.run(
    "IRS-2026-SOFR-003",
    "IRS",
    "APEX",
    "MERIDIAN",
    "APEX",
    "Active",
    "Pass",
    "Internal Credit & Clearing Broker Limit Passed ($100M within $250M cap).",
    "Short-Form",
    "ISDA 2002 + 2021 IR Definitions LIVE",
    "ISDA 2002 + 2021 IR Definitions",
    "[]",
    "CSA-APEX-MERIDIAN",
    null,
    JSON.stringify(irsDay12),
    0,
    0,
    "Meridian Middle Office",
    null,
    now,
    now
  );

  const swpDay12 = { ...DEFAULT_SWAPTION_TERMS, currentForwardSwapRatePct: 4.52 };
  insertTrade.run(
    "SWP-2026-1YX5Y-004",
    "SWAPTION",
    "APEX",
    "MERIDIAN",
    "APEX",
    "Active",
    "Pass",
    "Pre-Trade Credit & Future 5Y Clearing Account Verified.",
    "Short-Form",
    "ISDA 2002 + 2021 IR Definitions LIVE",
    "ISDA 2002 + 2021 IR Definitions (Swaption)",
    "[]",
    "CSA-APEX-MERIDIAN",
    null,
    JSON.stringify(swpDay12),
    0,
    0,
    "Meridian Middle Office",
    2,
    now,
    now
  );

  // Record Day-2 settled option/swaption upfront fees in Layer 1
  const insCf = store.db.prepare(
    `INSERT INTO cashflows
     (id, trade_id, day, event_type, description, payer_entity, receiver_entity, gross_amount, currency, status, settlement_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insCf.run(
    "CF-OPT-FEE-002",
    "OPT-2026-AAPL-002",
    2,
    "UPFRONT_FEE",
    "AAPL 6M $230 Call Upfront Option Fee ($11.40 x 100,000 sh)",
    "MERIDIAN",
    "APEX",
    1_140_000,
    "USD",
    "Settled",
    "SET-FEE-002",
    now
  );
  insCf.run(
    "CF-SWP-FEE-004",
    "SWP-2026-1YX5Y-004",
    2,
    "UPFRONT_FEE",
    "1Y x 5Y 4.25% Payer Swaption Upfront Fee (168 bps on $100M)",
    "MERIDIAN",
    "APEX",
    1_680_000,
    "USD",
    "Settled",
    "SET-FEE-004",
    now
  );

  // Identical single-source Regulatory Reports
  const insReg = store.db.prepare(
    `INSERT INTO regulatory_reports (id, trade_id, regime, uti, snapshot_json, generated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const tid of ["EQS-2026-NVDA-001", "OPT-2026-AAPL-002", "IRS-2026-SOFR-003", "SWP-2026-1YX5Y-004"]) {
    insReg.run(`REG-CFTC-${tid}`, tid, "CFTC Part 45", `UTI-1NESS-${tid}`, JSON.stringify({ tradeId: tid, source: "Single Shared Contract" }), now);
    insReg.run(`REG-EMIR-${tid}`, tid, "EMIR Refit", `UTI-1NESS-${tid}`, JSON.stringify({ tradeId: tid, source: "Single Shared Contract" }), now);
  }

  // Initial cash margin pool reflecting Day 12 across portfolio before newest evaluation
  store.db
    .prepare(
      `INSERT INTO collateral_holdings
       (id, csa_id, pledgor_entity, holder_entity, asset_type, market_value, haircut_pct, eligible_value, purpose, accrued_interest, last_updated_day)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      "COL-SEED-USD",
      "CSA-APEX-MERIDIAN",
      "APEX",
      "MERIDIAN",
      "USD Cash",
      round2(1_260_000),
      0,
      round2(1_260_000),
      "VARIATION_MARGIN",
      round2((1_260_000 * 0.047) / 360),
      12
    );

  store.appendLedger({
    day: 12,
    actorEntity: "1NESS_SYSTEM",
    actorRole: "PROTOCOL",
    action: "FULL_PORTFOLIO_SEEDED",
    summary: "Loaded all 4 affirmed OTC products ($25M NVDA Eq Swap, $23M AAPL Call Option, $100M 5Y IRS, $100M 1Y x 5Y Swaption) into shared CSA pool.",
    payload: { trades: 4, day: 12 },
    timestamp: now,
  });
}
