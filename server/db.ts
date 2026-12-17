import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export class LedgerStore {
  public db: DatabaseSync;

  constructor(dbPath = "data/1ness.db") {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS counterparties (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        short_code TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS legal_agreements (
        id TEXT PRIMARY KEY,
        party_a TEXT NOT NULL,
        party_b TEXT NOT NULL,
        has_isda INTEGER NOT NULL,
        isda_reference TEXT NOT NULL,
        governing_law TEXT NOT NULL,
        threshold REAL NOT NULL,
        mta REAL NOT NULL,
        rounding REAL NOT NULL,
        im_alert_level REAL NOT NULL,
        im_regulatory_cap REAL NOT NULL
      );
      CREATE TABLE IF NOT EXISTS company_defaults (
        id TEXT PRIMARY KEY,
        owner_entity TEXT NOT NULL,
        product_type TEXT NOT NULL,
        profile_name TEXT NOT NULL,
        locked_clauses_json TEXT NOT NULL,
        defaults_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS credit_limits (
        id TEXT PRIMARY KEY,
        owner_entity TEXT NOT NULL,
        counterparty_entity TEXT NOT NULL,
        counterparty_limit REAL NOT NULL,
        single_stock_limit REAL NOT NULL,
        im_cap_limit REAL NOT NULL,
        clearing_broker_limit REAL NOT NULL,
        review_threshold_pct REAL NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trades (
        id TEXT PRIMARY KEY,
        product_type TEXT NOT NULL,
        party_a TEXT NOT NULL,
        party_b TEXT NOT NULL,
        initiator_entity TEXT NOT NULL,
        status TEXT NOT NULL,
        credit_status TEXT NOT NULL,
        credit_reason TEXT,
        legal_mode TEXT NOT NULL,
        legal_reference TEXT NOT NULL,
        company_default_profile TEXT NOT NULL,
        deviations_json TEXT NOT NULL,
        csa_id TEXT NOT NULL,
        cleared_at TEXT,
        terms_json TEXT NOT NULL,
        created_day INTEGER NOT NULL,
        affirmed_day INTEGER,
        affirmed_by TEXT,
        upfront_fee_paid_day INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cashflows (
        id TEXT PRIMARY KEY,
        trade_id TEXT NOT NULL,
        day INTEGER NOT NULL,
        event_type TEXT NOT NULL,
        description TEXT NOT NULL,
        payer_entity TEXT NOT NULL,
        receiver_entity TEXT NOT NULL,
        gross_amount REAL NOT NULL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL,
        settlement_id TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS partial_closes (
        id TEXT PRIMARY KEY,
        trade_id TEXT NOT NULL,
        proposed_by TEXT NOT NULL,
        day INTEGER NOT NULL,
        close_shares INTEGER NOT NULL,
        exit_price REAL NOT NULL,
        realized_cash REAL NOT NULL,
        payer_entity TEXT NOT NULL,
        receiver_entity TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS margin_calls (
        id TEXT PRIMARY KEY,
        csa_id TEXT NOT NULL,
        day INTEGER NOT NULL,
        call_type TEXT NOT NULL,
        portfolio_mtm_apex REAL NOT NULL,
        portfolio_mtm_counterparty REAL NOT NULL,
        undisputed_floor_call REAL NOT NULL,
        contested_variance REAL NOT NULL,
        rounded_call_amount REAL NOT NULL,
        payer_entity TEXT NOT NULL,
        receiver_entity TEXT NOT NULL,
        status TEXT NOT NULL,
        breakdown_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS disputes (
        id TEXT PRIMARY KEY,
        margin_call_id TEXT NOT NULL,
        day INTEGER NOT NULL,
        apex_mark_summary TEXT NOT NULL,
        counterparty_mark_summary TEXT NOT NULL,
        apex_portfolio_mtm REAL NOT NULL,
        counterparty_portfolio_mtm REAL NOT NULL,
        variance_amount REAL NOT NULL,
        undisputed_cash_settled REAL NOT NULL,
        status TEXT NOT NULL,
        resolution_note TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS escalations (
        id TEXT PRIMARY KEY,
        trade_id TEXT NOT NULL,
        raised_by_persona TEXT NOT NULL,
        reason TEXT NOT NULL,
        suggested_price REAL,
        confirmed_price REAL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS collateral_holdings (
        id TEXT PRIMARY KEY,
        csa_id TEXT NOT NULL,
        pledgor_entity TEXT NOT NULL,
        holder_entity TEXT NOT NULL,
        asset_type TEXT NOT NULL,
        market_value REAL NOT NULL,
        haircut_pct REAL NOT NULL,
        eligible_value REAL NOT NULL,
        purpose TEXT NOT NULL,
        accrued_interest REAL NOT NULL,
        last_updated_day INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settlements (
        id TEXT PRIMARY KEY,
        day INTEGER NOT NULL,
        layer TEXT NOT NULL,
        rail TEXT NOT NULL,
        description TEXT NOT NULL,
        payer_entity TEXT NOT NULL,
        receiver_entity TEXT NOT NULL,
        cash_amount REAL NOT NULL,
        currency TEXT NOT NULL,
        margin_release_amount REAL NOT NULL,
        margin_release_from TEXT,
        margin_release_to TEXT,
        linked_cashflow_ids_json TEXT NOT NULL,
        linked_margin_call_id TEXT,
        approved_by_apex INTEGER NOT NULL,
        approved_by_meridian INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        settled_at TEXT
      );
      CREATE TABLE IF NOT EXISTS regulatory_reports (
        id TEXT PRIMARY KEY,
        trade_id TEXT NOT NULL,
        regime TEXT NOT NULL,
        uti TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        generated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ledger_entries (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        day INTEGER NOT NULL,
        actor_entity TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        trade_id TEXT,
        summary TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL,
        timestamp TEXT NOT NULL
      );
    `);
  }

  public clearAllTables(): void {
    this.db.exec(`
      DELETE FROM meta;
      DELETE FROM counterparties;
      DELETE FROM legal_agreements;
      DELETE FROM company_defaults;
      DELETE FROM credit_limits;
      DELETE FROM trades;
      DELETE FROM cashflows;
      DELETE FROM partial_closes;
      DELETE FROM margin_calls;
      DELETE FROM disputes;
      DELETE FROM escalations;
      DELETE FROM collateral_holdings;
      DELETE FROM settlements;
      DELETE FROM regulatory_reports;
      DELETE FROM ledger_entries;
      DELETE FROM sqlite_sequence WHERE name='ledger_entries';
    `);
  }

  public getSimulationDay(): number {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = 'simulation_day'").get() as
      | { value: string }
      | undefined;
    return row ? Number(row.value) : 0;
  }

  public setSimulationDay(day: number): void {
    this.db
      .prepare(
        "INSERT INTO meta (key, value) VALUES ('simulation_day', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(String(day));
  }

  public appendLedger(params: {
    day: number;
    actorEntity: string;
    actorRole: string;
    action: string;
    tradeId?: string;
    summary: string;
    payload: unknown;
    timestamp?: string;
  }): { seq: number; entryHash: string } {
    const last = this.db
      .prepare("SELECT entry_hash FROM ledger_entries ORDER BY seq DESC LIMIT 1")
      .get() as { entry_hash: string } | undefined;
    const prevHash = last ? last.entry_hash : "GENESIS_00000000000000000000000000000000";
    const ts = params.timestamp ?? new Date().toISOString();
    const payloadJson = JSON.stringify(params.payload);
    const canonical = JSON.stringify({
      day: params.day,
      actorEntity: params.actorEntity,
      actorRole: params.actorRole,
      action: params.action,
      tradeId: params.tradeId ?? null,
      summary: params.summary,
      payloadJson,
      prevHash,
      ts,
    });
    const entryHash = createHash("sha256").update(canonical).digest("hex");

    const info = this.db
      .prepare(
        `INSERT INTO ledger_entries
         (day, actor_entity, actor_role, action, trade_id, summary, payload_json, prev_hash, entry_hash, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.day,
        params.actorEntity,
        params.actorRole,
        params.action,
        params.tradeId ?? null,
        params.summary,
        payloadJson,
        prevHash,
        entryHash,
        ts
      );

    return { seq: Number(info.lastInsertRowid), entryHash };
  }

  public verifyLedgerChain(): { valid: boolean; totalEntries: number; brokenSeq?: number } {
    const rows = this.db
      .prepare("SELECT * FROM ledger_entries ORDER BY seq ASC")
      .all() as Array<{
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

    let expectedPrev = "GENESIS_00000000000000000000000000000000";
    for (const r of rows) {
      if (r.prev_hash !== expectedPrev) {
        return { valid: false, totalEntries: rows.length, brokenSeq: r.seq };
      }
      const canonical = JSON.stringify({
        day: r.day,
        actorEntity: r.actor_entity,
        actorRole: r.actor_role,
        action: r.action,
        tradeId: r.trade_id,
        summary: r.summary,
        payloadJson: r.payload_json,
        prevHash: r.prev_hash,
        ts: r.timestamp,
      });
      const recomputed = createHash("sha256").update(canonical).digest("hex");
      if (recomputed !== r.entry_hash) {
        return { valid: false, totalEntries: rows.length, brokenSeq: r.seq };
      }
      expectedPrev = r.entry_hash;
    }
    return { valid: true, totalEntries: rows.length };
  }
}
