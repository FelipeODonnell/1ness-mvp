import { describe, expect, it } from "vitest";
import {
  calcCollateralHaircut,
  calcDividendCashflow,
  calcIrsAnnualNetCoupon,
  calcIrsMtmShift,
  calcOptionExpiryPayout,
  calcOptionSellerLiabilityMtm,
  calcOptionUpfrontFee,
  calcOvernightInterest,
  calcPartialClose,
  calcPortfolioMarginCall,
  calcQuarterlyReset,
  calcSplitDispute,
  calcStockSplit,
  calcSwapAccruedFinancing,
  calcSwapMtm,
  calcSwaptionFee,
  calcSwaptionSettlementValue,
  checkWrongWayRisk,
} from "../shared/math.ts";
import { DEFAULT_EQUITY_SWAP_TERMS } from "../shared/defaults.ts";
import type { TradeRecord } from "../shared/types.ts";

describe("1ness Quantitative Financial Engine", () => {
  it("computes Equity Swap Day 12 accrued financing, MTM, and Portfolio CSA VM call to the exact cent", () => {
    const fin = calcSwapAccruedFinancing([{ fromDay: 0, toDay: 12, days: 12, notional: 25_000_000 }], 5.35, 360);
    expect(fin).toBe(44_583.33);

    const mtm = calcSwapMtm({
      openShares: 200_000,
      referencePrice: 125,
      spotPrice: 131.5,
      segments: [{ fromDay: 0, toDay: 12, days: 12, notional: 25_000_000 }],
      annualRatePct: 5.35,
    });
    expect(mtm.equityPnl).toBe(1_300_000);
    expect(mtm.financingAccrued).toBe(44_583.33);
    expect(mtm.netMtm).toBe(1_255_416.67);

    const call = calcPortfolioMarginCall({
      netPortfolioMtmToMeridian: mtm.netMtm,
      postedVmNetToMeridian: 0,
      threshold: 0,
      mta: 250_000,
      rounding: 10_000,
    });
    expect(call.meetsMta).toBe(true);
    expect(call.roundedCallAmount).toBe(1_260_000);
    expect(call.payerEntity).toBe("APEX");
    expect(call.receiverEntity).toBe("MERIDIAN");
  });

  it("computes Day 30 Dividend, Day 45 2:1 Split, Day 60 Partial Close, and Day 90 Piecewise Quarterly Reset", () => {
    const div = calcDividendCashflow(200_000, 0.1, 85);
    expect(div).toBe(17_000);

    const split = calcStockSplit(200_000, 125, 2);
    expect(split.newShares).toBe(400_000);
    expect(split.newReferencePrice).toBe(62.5);
    expect(split.notionalPreserved).toBe(25_000_000);

    const partial = calcPartialClose({
      closeShares: 100_000,
      referencePrice: 62.5,
      exitPrice: 66.0,
      currentOpenShares: 400_000,
    });
    expect(partial.realizedCash).toBe(350_000);
    expect(partial.remainingShares).toBe(300_000);
    expect(partial.remainingNotional).toBe(18_750_000);

    const reset = calcQuarterlyReset({
      openShares: 300_000,
      referencePrice: 62.5,
      closePrice: 68.0,
      segments: [
        { fromDay: 0, toDay: 60, days: 60, notional: 25_000_000 },
        { fromDay: 60, toDay: 90, days: 30, notional: 18_750_000 },
      ],
      annualRatePct: 5.35,
    });
    expect(reset.equityGain).toBe(1_650_000);
    expect(reset.financingTotal).toBe(306_510.42);
    expect(reset.netCash).toBe(1_343_489.58);
    expect(reset.newReferencePrice).toBe(68.0);
    expect(reset.newNotional).toBe(20_400_000);
  });

  it("computes Vanilla Equity Option fee, one-way liability MTM, and auto-exercise payout", () => {
    expect(calcOptionUpfrontFee(100_000, 11.4)).toBe(1_140_000);
    expect(
      calcOptionSellerLiabilityMtm({ optionType: "Call", shares: 100_000, strikePrice: 230, spotPrice: 242 })
    ).toBe(1_820_000);
    const exp = calcOptionExpiryPayout({
      optionType: "Call",
      shares: 100_000,
      strikePrice: 230,
      closePrice: 248.5,
    });
    expect(exp.exercised).toBe(true);
    expect(exp.grossPayout).toBe(1_850_000);
  });

  it("computes IRS MTM shift and Annual Net Coupon", () => {
    expect(calcIrsMtmShift(15, 44_666.6667)).toBe(670_000);
    const coupon = calcIrsAnnualNetCoupon({
      notional: 100_000_000,
      fixedRatePct: 4.1,
      floatingRatePct: 4.45,
      days: 365,
    });
    expect(coupon.netAmount).toBe(354_861.11);
    expect(coupon.payerRole).toBe("FLOATING_PAYER");
  });

  it("computes Interest Rate Swaption fee and annuity cash payout", () => {
    expect(calcSwaptionFee(100_000_000, 168)).toBe(1_680_000);
    const cash = calcSwaptionSettlementValue({
      swaptionType: "Payer",
      notional: 100_000_000,
      strikeRatePct: 4.25,
      marketRatePct: 4.7,
      annuityFactor: 4.42,
    });
    expect(cash.inTheMoney).toBe(true);
    expect(cash.cashValue).toBe(1_989_000);
  });

  it("computes Split Dispute safe floor vs contested gap, Collateral Haircuts, Overnight Interest, and WWR guards", () => {
    const split = calcSplitDispute({
      apexPortfolioMtm: 1_255_416.67,
      counterpartyPortfolioMtm: 1_455_416.67,
      postedVmNetToMeridian: 0,
      tolerance: 50_000,
    });
    expect(split.isDisputed).toBe(true);
    expect(split.variance).toBe(200_000);
    expect(split.safeFloorCall).toBe(1_260_000);
    expect(split.contestedVariance).toBe(200_000);

    expect(calcCollateralHaircut("USD Cash", 1_000_000)).toEqual({ haircutPct: 0, eligibleValue: 1_000_000 });
    expect(calcCollateralHaircut("EUR Cash", 1_000_000)).toEqual({ haircutPct: 8, eligibleValue: 920_000 });
    expect(calcCollateralHaircut("US Treasuries 10Y+", 1_000_000)).toEqual({ haircutPct: 4, eligibleValue: 960_000 });
    expect(calcOvernightInterest(1_260_000, 4.7, 1)).toBe(164.5);

    const openNvda: TradeRecord[] = [
      {
        id: "EQS-1",
        productType: "EQUITY_SWAP",
        partyA: "APEX",
        partyB: "MERIDIAN",
        initiatorEntity: "APEX",
        status: "Active",
        creditStatus: "Pass",
        legalMode: "Short-Form",
        legalReference: "ISDA 2002",
        companyDefaultProfile: "Apex",
        deviations: [],
        csaId: "CSA-1",
        terms: DEFAULT_EQUITY_SWAP_TERMS,
        createdDay: 0,
        createdAt: "",
        updatedAt: "",
        counterpartyCreditReady: true,
      },
    ];
    expect(checkWrongWayRisk("NVDA Equity", "APEX", openNvda).blocked).toBe(true);
    expect(checkWrongWayRisk("APEX Equity", "APEX", openNvda).blocked).toBe(true);
    expect(checkWrongWayRisk("US Treasuries 1-5Y", "APEX", openNvda).blocked).toBe(false);
  });
});
