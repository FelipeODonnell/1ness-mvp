import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAppServer } from "../server/index.ts";
import type { AppStateSnapshot, EquitySwapTerms } from "../shared/types.ts";

let baseUrl = "";
let closeServer: () => Promise<void>;

async function req<T = any>(
  path: string,
  persona: string,
  method = "GET",
  body?: unknown,
  accessCode: string | null = "1230"
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { "Content-Type": "application/json", "x-persona": persona };
  if (accessCode !== null) headers["x-access-code"] = accessCode;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

beforeAll(async () => {
  const { server } = createAppServer(":memory:");
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
  closeServer = () => new Promise((resolve) => server.close(() => resolve()));
});

afterAll(async () => {
  await closeServer();
});

describe("1ness Full-Stack API & Workflow Integration", () => {
  it("enforces strict bilateral credit privacy isolation & role boundaries", async () => {
    const apexView = await req<AppStateSnapshot>("/api/state", "apex_mo");
    const meridianView = await req<AppStateSnapshot>("/api/state", "meridian_mo");

    expect(apexView.data.privateCreditLimits.every((l) => l.ownerEntity === "APEX")).toBe(true);
    expect(meridianView.data.privateCreditLimits.every((l) => l.ownerEntity === "MERIDIAN")).toBe(true);

    // Meridian must NOT see Apex's internal credit reason on APEX-initiated trade
    const nvdaMeridian = meridianView.data.trades.find((t) => t.id === "EQS-2026-NVDA-001")!;
    expect(nvdaMeridian.creditReason).toBeUndefined();

    // Front Office cannot affirm trades
    const foAffirm = await req("/api/trades/EQS-2026-NVDA-001/affirm", "meridian_fo", "POST", {});
    expect(foAffirm.status).toBe(400);

    // Middle Office cannot originate new trade tickets
    const moBook = await req("/api/trades", "apex_mo", "POST", {
      productType: "EQUITY_SWAP",
      partyA: "APEX",
      partyB: "MERIDIAN",
      terms: {},
    });
    expect(moBook.status).toBe(400);
  });

  it("executes the complete Day 0 -> Day 90 NVDA Equity Swap worked example & simultaneous margin release", async () => {
    // 1. Affirm (Day 0)
    await req("/api/demo/walkthrough-step", "meridian_mo", "POST", {});
    // 2. IM Check (Day 1)
    await req("/api/demo/walkthrough-step", "apex_mo", "POST", {});
    // 3. VM Margin Call $1,260,000 (Day 12)
    await req("/api/demo/walkthrough-step", "apex_mo", "POST", {});

    let state = (await req<AppStateSnapshot>("/api/state", "apex_mo")).data;
    expect(state.simulationDay).toBe(12);
    expect(state.portfolioSummary.postedVmNetToMeridian).toBe(1_260_000);

    // 4. Dividend $17,000 (Day 30)
    await req("/api/demo/walkthrough-step", "apex_mo", "POST", {});
    // 5. Split 2:1 (Day 45)
    await req("/api/demo/walkthrough-step", "apex_mo", "POST", {});
    // 6. Partial Early Close 100k @ $66 (Day 60)
    await req("/api/demo/walkthrough-step", "apex_mo", "POST", {});
    // 7. Quarterly Reset + Simultaneous Margin Release (Day 90)
    await req("/api/demo/walkthrough-step", "apex_mo", "POST", {});

    state = (await req<AppStateSnapshot>("/api/state", "apex_mo")).data;
    expect(state.simulationDay).toBe(90);
    expect(state.ledgerIntegrity.valid).toBe(true);

    const nvda = state.trades.find((t) => t.id === "EQS-2026-NVDA-001")!;
    const terms = nvda.terms as EquitySwapTerms;
    expect(terms.openShares).toBe(300_000);
    expect(terms.referencePrice).toBe(68);
    expect(terms.openNotional).toBe(20_400_000);

    // Verify Layer 1 Cashflows
    const divCf = state.cashflows.find((c) => c.eventType === "DIVIDEND")!;
    const pcCf = state.cashflows.find((c) => c.eventType === "PARTIAL_CLOSE")!;
    const rstCf = state.cashflows.find((c) => c.eventType === "QUARTERLY_RESET")!;
    expect(divCf.grossAmount).toBe(17_000);
    expect(pcCf.grossAmount).toBe(350_000);
    expect(rstCf.grossAmount).toBe(1_343_489.58);
    expect(rstCf.status).toBe("Settled");

    // Verify Simultaneous Reset Margin Release emptied excess held VM to $0
    expect(state.portfolioSummary.postedVmNetToMeridian).toBe(0);
    expect(state.portfolioSummary.netPortfolioMtm).toBe(0);
  });

  it("enforces Company Default deviation approval, Long-Form path, Wrong-Way Risk rejection, and Split Disputes", async () => {
    await req("/api/demo/reset", "apex_fo", "POST", { mode: "nvda_fresh" });

    // Book Long-Form trade with Vanguard & deviated dividend rate 80%
    const booked = await req("/api/trades", "apex_fo", "POST", {
      productType: "EQUITY_SWAP",
      partyA: "APEX",
      partyB: "VANGUARD",
      terms: { ticker: "MSFT", netDividendPct: 80, initialShares: 50_000, initialPrice: 400 },
    });
    expect(booked.status).toBe(201);
    expect(booked.data.legalMode).toBe("Long-Form");
    expect(booked.data.deviations.length).toBeGreaterThan(0);

    // Affirm must fail until Legal Deviation approved
    const failAffirm = await req(`/api/trades/${booked.data.id}/affirm`, "apex_mo", "POST", {});
    expect(failAffirm.status).toBe(400);

    // Load full 4-product portfolio to test WWR, Split Dispute, Novation, Option, Swaption
    await req("/api/demo/reset", "apex_mo", "POST", { mode: "full_portfolio" });

    // Wrong-Way Risk: pledging NVDA Equity must fail with 400
    const wwrFail = await req("/api/collateral/pledge", "apex_mo", "POST", {
      pledgorEntity: "APEX",
      holderEntity: "MERIDIAN",
      assetType: "NVDA Equity",
      marketValue: 500_000,
    });
    expect(wwrFail.status).toBe(400);
    expect(wwrFail.data.error).toContain("Wrong-Way Risk");

    // Split Dispute simulation
    const splitRes = await req("/api/margin/evaluate", "apex_mo", "POST", {
      counterpartyOverrideMtm: 4_500_000,
    });
    expect(splitRes.status).toBe(200);
    expect(splitRes.data.dispute).toBeDefined();

    // Atomic Clearing Novation of IRS to LCH SwapClear
    const novateRes = await req("/api/trades/IRS-2026-SOFR-003/novate", "apex_mo", "POST", {
      ccp: "LCH SwapClear",
    });
    expect(novateRes.status).toBe(200);
    expect(novateRes.data.length).toBe(2);

    // Swaption Physical 5Y Swap Spawn at 4.70%
    const swpExp = await req("/api/trades/SWP-2026-1YX5Y-004/exercise-expiry", "apex_mo", "POST", {
      marketCloseOrRate: 4.7,
      settlementMode: "Physical",
    });
    expect(swpExp.status).toBe(200);
    expect(swpExp.data.terms.expiryOutcome).toBe("Physical Swap Spawned");

    // Verify full ledger integrity
    const verify = await req("/api/ledger/verify", "apex_mo");
    expect(verify.data.valid).toBe(true);
  });

  it("grants Admin persona omniscient read visibility across all counterparties while keeping bilateral desks isolated", async () => {
    const adminView = await req<AppStateSnapshot>("/api/state", "admin");
    expect(adminView.data.persona.role).toBe("ADMIN");
    expect(adminView.data.privateCreditLimits.some((l) => l.ownerEntity === "APEX")).toBe(true);
    expect(adminView.data.privateCreditLimits.some((l) => l.ownerEntity === "MERIDIAN")).toBe(true);
    expect(adminView.data.trades.length).toBeGreaterThanOrEqual(4);

    // Confirm Meridian still cannot see Apex limits even when Admin exists
    const merView = await req<AppStateSnapshot>("/api/state", "meridian_mo");
    expect(merView.data.privateCreditLimits.every((l) => l.ownerEntity === "MERIDIAN")).toBe(true);
  });

  it("supports Front Office edit & cancellation on Pending Affirmation trades and bi-directional day adjustments", async () => {
    await req("/api/demo/reset", "apex_fo", "POST", { mode: "nvda_fresh" });

    // Middle Office cannot request front-office trade edit or cancellation
    const moEdit = await req("/api/trades/EQS-2026-NVDA-001/request-edit", "apex_mo", "POST", {
      initialShares: 210_000,
    });
    expect(moEdit.status).toBe(400);

    // Originating Front Office (apex_fo) can edit Pending Affirmation terms cleanly
    const foEdit = await req("/api/trades/EQS-2026-NVDA-001/request-edit", "apex_fo", "POST", {
      initialShares: 210_000,
      financingSpreadBps: 75,
      editNote: "Upsized to 210k shares at 75 bps spread",
    });
    expect(foEdit.status).toBe(200);
    expect((foEdit.data.terms as EquitySwapTerms).openShares).toBe(210_000);
    expect((foEdit.data.terms as EquitySwapTerms).initialNotional).toBe(26_250_000);
    expect((foEdit.data.terms as EquitySwapTerms).allInFinancingRatePct).toBe(5.45);

    // Book a secondary trade & cancel it prior to affirmation
    const booked = await req("/api/trades", "apex_fo", "POST", {
      productType: "EQUITY_SWAP",
      partyA: "APEX",
      partyB: "MERIDIAN",
      terms: { ticker: "AAPL", initialShares: 20_000, initialPrice: 225 },
    });
    expect(booked.status).toBe(201);

    const cancelRes = await req(`/api/trades/${booked.data.id}/cancel`, "apex_fo", "POST", {
      reason: "Client pulled order prior to Middle Office affirmation",
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.status).toBe("Settled / Terminated");

    // Advance clock forward to Day 12 with synced spot price, then back to Day 0
    const day12 = await req<{ simulationDay: number }>("/api/clock/advance", "apex_fo", "POST", {
      day: 12,
      syncMarketPrice: true,
    });
    expect(day12.status).toBe(200);
    expect(day12.data.simulationDay).toBe(12);

    const day0 = await req<{ simulationDay: number }>("/api/clock/advance", "apex_fo", "POST", {
      day: 0,
      syncMarketPrice: true,
    });
    expect(day0.status).toBe(200);
    expect(day0.data.simulationDay).toBe(0);
  });

  it("enforces access code 1230 across API routes and /api/auth/verify", async () => {
    const unauthState = await req("/api/state", "apex_fo", "GET", undefined, null);
    expect(unauthState.status).toBe(401);

    const wrongCode = await req("/api/auth/verify", "apex_fo", "POST", { code: "9999" }, null);
    expect(wrongCode.status).toBe(401);

    const rightCode = await req<{ ok: boolean }>("/api/auth/verify", "apex_fo", "POST", { code: "1230" }, null);
    expect(rightCode.status).toBe(200);
    expect(rightCode.data.ok).toBe(true);

    const authedState = await req<AppStateSnapshot>("/api/state", "apex_fo", "GET", undefined, "1230");
    expect(authedState.status).toBe(200);
    expect(authedState.data.trades.length).toBeGreaterThanOrEqual(1);
  });
});
