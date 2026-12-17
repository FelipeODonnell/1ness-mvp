import { existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LedgerStore } from "./db.ts";
import { PlatformEngine, resolvePersona } from "./engine.ts";
import { seedDatabase } from "./seed.ts";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const DIST_DIR = resolve(__dirname, "../dist");
const REQUIRED_ACCESS_CODE = (process.env.ACCESS_CODE ?? "1230").trim();

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function json(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, x-persona, x-access-code",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  });
  res.end(JSON.stringify(data));
}

async function readBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const ch of req) {
    chunks.push(typeof ch === "string" ? Buffer.from(ch) : ch);
  }
  const raw = Buffer.concat(chunks).toString("utf-8").trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export function createAppServer(
  dbPath = process.env.DB_PATH || resolve(__dirname, "../data/1ness.db")
): {
  server: Server;
  store: LedgerStore;
  engine: PlatformEngine;
} {
  const store = new LedgerStore(dbPath);
  const existingCount = (
    store.db.prepare("SELECT COUNT(*) as c FROM counterparties").get() as { c: number }
  ).c;
  if (existingCount === 0) {
    seedDatabase(store, "nvda_fresh");
  }

  const engine = new PlatformEngine(store);

  const server = createServer(async (req, res) => {
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type, x-persona, x-access-code",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        });
        res.end();
        return;
      }

      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const path = url.pathname;

      if (req.method === "POST" && path === "/api/auth/verify") {
        const body = await readBody<{ code?: string }>(req);
        const supplied = String(body.code ?? "").trim();
        if (supplied === REQUIRED_ACCESS_CODE) {
          return json(res, 200, { ok: true });
        }
        return json(res, 401, { ok: false, error: "Invalid access code. Please try again." });
      }

      if (req.method === "GET" && path === "/api/auth/status") {
        const supplied = String(
          (req.headers["x-access-code"] as string | undefined) ?? url.searchParams.get("code") ?? ""
        ).trim();
        if (supplied === REQUIRED_ACCESS_CODE) {
          return json(res, 200, { authorized: true });
        }
        return json(res, 401, { authorized: false });
      }

      if (path.startsWith("/api/")) {
        const suppliedCode = String(
          (req.headers["x-access-code"] as string | undefined) ?? url.searchParams.get("code") ?? ""
        ).trim();
        if (suppliedCode !== REQUIRED_ACCESS_CODE) {
          return json(res, 401, { error: "Access code required" });
        }
      }

      const personaHeader = (req.headers["x-persona"] as string | undefined) ?? url.searchParams.get("persona") ?? "apex_fo";
      const persona = resolvePersona(personaHeader);

      if (req.method === "GET" && path === "/api/state") {
        return json(res, 200, engine.getStateSnapshot(persona));
      }

      if (req.method === "GET" && path === "/api/ledger/verify") {
        return json(res, 200, store.verifyLedgerChain());
      }

      if (req.method === "GET" && path === "/api/export/audit.csv") {
        const csv = engine.exportAuditCsv();
        res.writeHead(200, {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="1ness-audit-ledger.csv"',
        });
        res.end(csv);
        return;
      }

      if (req.method === "POST" && path === "/api/pretrade-check") {
        const body = await readBody<{
          productType: any;
          partyA: any;
          partyB: any;
          terms: any;
        }>(req);
        return json(res, 200, engine.runPreTradeCheck({ persona, ...body }));
      }

      if (req.method === "POST" && path === "/api/trades") {
        const body = await readBody<{
          productType: any;
          partyA: any;
          partyB: any;
          asDraft?: boolean;
          terms: any;
        }>(req);
        return json(res, 201, engine.bookTrade({ persona, ...body }));
      }

      // Trade-scoped actions
      const tradeMatch = path.match(/^\/api\/trades\/([^/]+)\/([^/]+)$/);
      if (req.method === "POST" && tradeMatch) {
        const tradeId = decodeURIComponent(tradeMatch[1]);
        const action = tradeMatch[2];
        const body = await readBody<any>(req);

        if (action === "submit") {
          return json(res, 200, engine.submitDraftTrade(persona, tradeId));
        }
        if (action === "request-edit") {
          return json(res, 200, engine.editPendingTrade(persona, tradeId, body));
        }
        if (action === "cancel") {
          return json(res, 200, engine.cancelPendingTrade(persona, tradeId, body.reason));
        }
        if (action === "credit-decision") {
          return json(res, 200, engine.creditOfficerDecision(persona, tradeId, Boolean(body.approve), body.note));
        }
        if (action === "legal-approve") {
          return json(res, 200, engine.approveLegalDeviations(persona, tradeId));
        }
        if (action === "affirm") {
          return json(res, 200, engine.affirmTrade(persona, tradeId));
        }
        if (action === "settle-upfront-fee") {
          return json(res, 200, engine.settleUpfrontFee(persona, tradeId));
        }
        if (action === "escalate-price") {
          return json(res, 200, engine.escalatePriceToTrader(persona, tradeId, body.reason ?? "Price check", body.suggestedPrice));
        }
        if (action === "dividend") {
          return json(res, 200, engine.recordDividend(persona, tradeId, Number(body.dividendPerShare ?? 0.10)));
        }
        if (action === "split") {
          return json(res, 200, engine.executeStockSplit(persona, tradeId, Number(body.splitRatio ?? 2)));
        }
        if (action === "partial-close") {
          return json(res, 200, engine.proposePartialClose(persona, tradeId, Number(body.closeShares), Number(body.exitPrice)));
        }
        if (action === "reset") {
          return json(res, 200, engine.executeQuarterlyReset(persona, tradeId, Number(body.closePrice)));
        }
        if (action === "novate") {
          return json(res, 200, engine.atomicNovateIrs(persona, tradeId, body.ccp ?? "LCH SwapClear"));
        }
        if (action === "exercise-expiry") {
          return json(res, 200, engine.executeExpiryOrCoupon(persona, tradeId, body));
        }
      }

      const pcMatch = path.match(/^\/api\/partial-closes\/([^/]+)\/approve$/);
      if (req.method === "POST" && pcMatch) {
        return json(res, 200, engine.approvePartialClose(persona, decodeURIComponent(pcMatch[1])));
      }

      const escMatch = path.match(/^\/api\/escalations\/([^/]+)\/resolve$/);
      if (req.method === "POST" && escMatch) {
        const body = await readBody<{ confirmedPrice: number }>(req);
        return json(res, 200, engine.resolveTraderEscalation(persona, decodeURIComponent(escMatch[1]), Number(body.confirmedPrice)));
      }

      if (req.method === "POST" && path === "/api/market/update") {
        const body = await readBody<any>(req);
        return json(res, 200, engine.updateSpotMarketPrices(persona, body));
      }

      if (req.method === "POST" && path === "/api/margin/evaluate") {
        const body = await readBody<{ counterpartyOverrideMtm?: number }>(req);
        return json(res, 200, engine.evaluatePortfolioMargin(persona, body.counterpartyOverrideMtm));
      }

      const dspMatch = path.match(/^\/api\/disputes\/([^/]+)\/resolve$/);
      if (req.method === "POST" && dspMatch) {
        const body = await readBody<{ agreedMtm: number; note?: string }>(req);
        return json(res, 200, engine.resolveDispute(persona, decodeURIComponent(dspMatch[1]), Number(body.agreedMtm), body.note ?? "Agreed"));
      }

      if (req.method === "POST" && path === "/api/collateral/pledge") {
        const body = await readBody<any>(req);
        return json(res, 200, engine.pledgeCollateral({ persona, ...body }));
      }

      if (req.method === "POST" && path === "/api/collateral/accrue-interest") {
        const body = await readBody<{ days?: number }>(req);
        return json(res, 200, engine.accrueOvernightInterest(persona, Number(body.days ?? 1)));
      }

      if (req.method === "POST" && path === "/api/settlements/net") {
        return json(res, 200, { netted: engine.netSameDayCashflows(persona) });
      }

      const stlMatch = path.match(/^\/api\/settlements\/([^/]+)\/authorize$/);
      if (req.method === "POST" && stlMatch) {
        return json(res, 200, engine.authorizeSettlement(persona, decodeURIComponent(stlMatch[1])));
      }

      if (req.method === "POST" && path === "/api/compression/run") {
        return json(res, 200, engine.runIrsCompression(persona));
      }

      if (req.method === "POST" && path === "/api/defaults/update") {
        const body = await readBody<{ id: string; defaultsJson: Record<string, any> }>(req);
        return json(res, 200, engine.updateCompanyDefaults(persona, body.id, body.defaultsJson));
      }

      if (req.method === "POST" && path === "/api/credit-limits/update") {
        const body = await readBody<{ id: string; updates: any }>(req);
        return json(res, 200, engine.updatePrivateCreditLimit(persona, body.id, body.updates));
      }

      if (req.method === "POST" && path === "/api/clock/advance") {
        const body = await readBody<{ day: number; syncMarketPrice?: boolean }>(req);
        return json(res, 200, {
          simulationDay: engine.advanceDay(persona, Number(body.day), Boolean(body.syncMarketPrice)),
        });
      }

      if (req.method === "POST" && path === "/api/demo/walkthrough-step") {
        return json(res, 200, engine.runWalkthroughStep());
      }

      if (req.method === "POST" && path === "/api/demo/reset") {
        const body = await readBody<{ mode?: "nvda_fresh" | "full_portfolio" }>(req);
        engine.resetDemo(body.mode ?? "nvda_fresh");
        return json(res, 200, engine.getStateSnapshot(persona));
      }

      if (path.startsWith("/api/")) {
        return json(res, 404, { error: `Unknown API route: ${req.method} ${path}` });
      }

      // Serve static built SPA assets from dist/ if present
      if (existsSync(DIST_DIR)) {
        const cleanPath = path === "/" ? "/index.html" : path;
        const target = resolve(DIST_DIR, "." + cleanPath);
        const fileToServe = existsSync(target) && target.startsWith(DIST_DIR)
          ? target
          : join(DIST_DIR, "index.html");
        const content = readFileSync(fileToServe);
        const ext = extname(fileToServe);
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream" });
        res.end(content);
        return;
      }

      return json(res, 404, { error: "Frontend build not found. Run npm run dev or npm run build." });
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      const isPolicyOrValidation =
        msg.includes("Role isolation") ||
        msg.includes("Wrong-Way Risk") ||
        msg.includes("Blocked") ||
        msg.includes("Company Default") ||
        msg.includes("Invalid") ||
        msg.includes("Only the originating") ||
        msg.includes("Cannot edit") ||
        msg.includes("Cannot cancel") ||
        msg.includes("not found");
      return json(res, isPolicyOrValidation ? 400 : 500, { error: msg });
    }
  });

  return { server, store, engine };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const port = Number(process.env.PORT ?? 3100);
  const host = process.env.HOST ?? "0.0.0.0";
  const { server } = createAppServer();
  server.listen(port, host, () => {
    console.log(`1ness MVP server listening on http://${host}:${port}`);
  });
}
