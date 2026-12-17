import type {
  AppStateSnapshot,
  CollateralAssetType,
  CounterpartyId,
  PersonaId,
  PreTradeCheckResult,
  ProductType,
} from "../shared/types.ts";

export function fmtUsd(n: number, signed = false): string {
  const abs = Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (!signed) return n < 0 ? `-$${abs}` : `$${abs}`;
  if (n > 0) return `+$${abs}`;
  if (n < 0) return `-$${abs}`;
  return `$${abs}`;
}

const ACCESS_KEY = "1ness_access_code";

export function getStoredAccessCode(): string {
  try {
    return sessionStorage.getItem(ACCESS_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setStoredAccessCode(code: string): void {
  try {
    sessionStorage.setItem(ACCESS_KEY, code.trim());
  } catch {
    // ignore storage failures
  }
}

export function clearStoredAccessCode(): void {
  try {
    sessionStorage.removeItem(ACCESS_KEY);
  } catch {
    // ignore storage failures
  }
}

export async function apiFetch<T>(
  path: string,
  persona: PersonaId,
  options?: { method?: string; body?: unknown }
): Promise<T> {
  const res = await fetch(path, {
    method: options?.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      "x-persona": persona,
      "x-access-code": getStoredAccessCode(),
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error ?? `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  verifyAccessCode: async (code: string): Promise<{ ok: boolean }> => {
    const res = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error ?? "Invalid access code");
    }
    return data as { ok: boolean };
  },
  checkAccessStatus: async (): Promise<boolean> => {
    const code = getStoredAccessCode();
    if (!code) return false;
    try {
      const res = await fetch("/api/auth/status", {
        method: "GET",
        headers: { "x-access-code": code },
      });
      return res.ok;
    } catch {
      return false;
    }
  },
  getState: (persona: PersonaId) => apiFetch<AppStateSnapshot>("/api/state", persona),
  runPreTradeCheck: (
    persona: PersonaId,
    body: { productType: ProductType; partyA: CounterpartyId; partyB: CounterpartyId; terms: Record<string, unknown> }
  ) => apiFetch<PreTradeCheckResult>("/api/pretrade-check", persona, { method: "POST", body }),
  bookTrade: (
    persona: PersonaId,
    body: {
      productType: ProductType;
      partyA: CounterpartyId;
      partyB: CounterpartyId;
      asDraft?: boolean;
      terms: Record<string, unknown>;
    }
  ) => apiFetch("/api/trades", persona, { method: "POST", body }),
  submitDraft: (persona: PersonaId, id: string) =>
    apiFetch(`/api/trades/${id}/submit`, persona, { method: "POST", body: {} }),
  requestTradeEdit: (persona: PersonaId, id: string, updates: Record<string, unknown>) =>
    apiFetch(`/api/trades/${id}/request-edit`, persona, { method: "POST", body: updates }),
  cancelPendingTrade: (persona: PersonaId, id: string, reason?: string) =>
    apiFetch(`/api/trades/${id}/cancel`, persona, { method: "POST", body: { reason } }),
  creditDecision: (persona: PersonaId, id: string, approve: boolean, note?: string) =>
    apiFetch(`/api/trades/${id}/credit-decision`, persona, { method: "POST", body: { approve, note } }),
  legalApprove: (persona: PersonaId, id: string) =>
    apiFetch(`/api/trades/${id}/legal-approve`, persona, { method: "POST", body: {} }),
  affirmTrade: (persona: PersonaId, id: string) =>
    apiFetch(`/api/trades/${id}/affirm`, persona, { method: "POST", body: {} }),
  settleUpfrontFee: (persona: PersonaId, id: string) =>
    apiFetch(`/api/trades/${id}/settle-upfront-fee`, persona, { method: "POST", body: {} }),
  escalatePrice: (persona: PersonaId, id: string, reason: string, suggestedPrice?: number) =>
    apiFetch(`/api/trades/${id}/escalate-price`, persona, {
      method: "POST",
      body: { reason, suggestedPrice },
    }),
  resolveEscalation: (persona: PersonaId, escId: string, confirmedPrice: number) =>
    apiFetch(`/api/escalations/${escId}/resolve`, persona, {
      method: "POST",
      body: { confirmedPrice },
    }),
  recordDividend: (persona: PersonaId, id: string, dividendPerShare: number) =>
    apiFetch(`/api/trades/${id}/dividend`, persona, { method: "POST", body: { dividendPerShare } }),
  executeSplit: (persona: PersonaId, id: string, splitRatio: number) =>
    apiFetch(`/api/trades/${id}/split`, persona, { method: "POST", body: { splitRatio } }),
  proposePartialClose: (persona: PersonaId, id: string, closeShares: number, exitPrice: number) =>
    apiFetch(`/api/trades/${id}/partial-close`, persona, {
      method: "POST",
      body: { closeShares, exitPrice },
    }),
  approvePartialClose: (persona: PersonaId, proposalId: string) =>
    apiFetch(`/api/partial-closes/${proposalId}/approve`, persona, { method: "POST", body: {} }),
  executeReset: (persona: PersonaId, id: string, closePrice: number) =>
    apiFetch(`/api/trades/${id}/reset`, persona, { method: "POST", body: { closePrice } }),
  atomicNovate: (persona: PersonaId, id: string, ccp: "LCH SwapClear" | "CME Clearing" | "Eurex") =>
    apiFetch(`/api/trades/${id}/novate`, persona, { method: "POST", body: { ccp } }),
  executeExpiry: (
    persona: PersonaId,
    id: string,
    marketCloseOrRate: number,
    settlementMode?: "Physical" | "Cash"
  ) =>
    apiFetch(`/api/trades/${id}/exercise-expiry`, persona, {
      method: "POST",
      body: { marketCloseOrRate, settlementMode },
    }),
  updateMarket: (
    persona: PersonaId,
    updates: { nvdaSpot?: number; aaplSpot?: number; irsShiftBps?: number; swaptionRatePct?: number }
  ) => apiFetch("/api/market/update", persona, { method: "POST", body: updates }),
  evaluateMargin: (persona: PersonaId, counterpartyOverrideMtm?: number) =>
    apiFetch("/api/margin/evaluate", persona, {
      method: "POST",
      body: counterpartyOverrideMtm !== undefined ? { counterpartyOverrideMtm } : {},
    }),
  resolveDispute: (persona: PersonaId, id: string, agreedMtm: number, note: string) =>
    apiFetch(`/api/disputes/${id}/resolve`, persona, { method: "POST", body: { agreedMtm, note } }),
  pledgeCollateral: (
    persona: PersonaId,
    body: {
      pledgorEntity: CounterpartyId;
      holderEntity: CounterpartyId;
      assetType: CollateralAssetType;
      marketValue: number;
      purpose?: "VARIATION_MARGIN" | "INITIAL_MARGIN";
    }
  ) => apiFetch("/api/collateral/pledge", persona, { method: "POST", body }),
  accrueInterest: (persona: PersonaId, days = 1) =>
    apiFetch("/api/collateral/accrue-interest", persona, { method: "POST", body: { days } }),
  netCashflows: (persona: PersonaId) =>
    apiFetch("/api/settlements/net", persona, { method: "POST", body: {} }),
  authorizeSettlement: (persona: PersonaId, id: string) =>
    apiFetch(`/api/settlements/${id}/authorize`, persona, { method: "POST", body: {} }),
  runCompression: (persona: PersonaId) =>
    apiFetch("/api/compression/run", persona, { method: "POST", body: {} }),
  updateDefaults: (persona: PersonaId, id: string, defaultsJson: Record<string, unknown>) =>
    apiFetch("/api/defaults/update", persona, { method: "POST", body: { id, defaultsJson } }),
  updateCreditLimits: (
    persona: PersonaId,
    id: string,
    updates: { counterpartyLimit: number; singleStockLimit: number; imCapLimit: number; reviewThresholdPct: number }
  ) => apiFetch("/api/credit-limits/update", persona, { method: "POST", body: { id, updates } }),
  advanceClock: (persona: PersonaId, day: number, syncMarketPrice = false) =>
    apiFetch<{ simulationDay: number }>("/api/clock/advance", persona, {
      method: "POST",
      body: { day, syncMarketPrice },
    }),
  walkthroughStep: (persona: PersonaId) =>
    apiFetch<{ executedStep: string; simulationDay: number }>("/api/demo/walkthrough-step", persona, {
      method: "POST",
      body: {},
    }),
  resetDemo: (persona: PersonaId, mode: "nvda_fresh" | "full_portfolio") =>
    apiFetch<AppStateSnapshot>("/api/demo/reset", persona, { method: "POST", body: { mode } }),
};
