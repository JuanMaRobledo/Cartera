import { describe, expect, it } from "vitest";
import type { RawTransaction } from "./portfolio";
import { computeAccountFunding, computeFundingEvents, sumAccountFunding } from "./funding";

let seq = 0;
function tx(
  date: string,
  type: RawTransaction["type"],
  currencyCode: string,
  amount: number,
  extra: Partial<RawTransaction> = {},
): RawTransaction {
  return {
    id: String(seq++),
    accountId: "acc",
    assetId: null,
    type,
    date: new Date(`${date}T12:00:00Z`),
    quantity: null,
    price: null,
    currencyCode,
    fxRateToBase: 1,
    amount,
    commission: 0,
    commissionCurrency: null,
    trmToCop: null,
    ...extra,
  };
}

// Fondeo real de Hapi en la app: pesos que entran y salen convertidos, y los dólares que llegan.
const hapiFunding = [
  tx("2025-11-27", "DEPOSIT", "COP", 772_506),
  tx("2025-11-27", "WITHDRAWAL", "COP", 772_506),
  tx("2025-11-27", "DEPOSIT", "USD", 200),
  tx("2025-11-28", "DEPOSIT", "COP", 3_072_782),
  tx("2025-11-28", "WITHDRAWAL", "COP", 3_072_782),
  tx("2025-11-28", "DEPOSIT", "USD", 800),
  tx("2025-12-03", "DEPOSIT", "COP", 779_740),
  tx("2025-12-03", "WITHDRAWAL", "COP", 779_740),
  tx("2025-12-03", "DEPOSIT", "USD", 203.6),
];

describe("computeFundingEvents", () => {
  it("toma la TRM real de cada fondeo a partir de los pesos convertidos", () => {
    const events = computeFundingEvents(hapiFunding);
    expect(events).toHaveLength(3);
    expect(events.every((e) => e.source === "CONVERSION")).toBe(true);
    expect(events[0].trm).toBeCloseTo(3_862.53, 2);
    expect(events[1].trm).toBeCloseTo(3_840.98, 2);
  });

  it("agrupa dos fondeos del mismo día", () => {
    const events = computeFundingEvents([
      tx("2026-02-24", "DEPOSIT", "COP", 2_214_600),
      tx("2026-02-24", "WITHDRAWAL", "COP", 2_214_600),
      tx("2026-02-24", "DEPOSIT", "USD", 597.01),
      tx("2026-02-24", "DEPOSIT", "COP", 2_992_678),
      tx("2026-02-24", "WITHDRAWAL", "COP", 2_992_678),
      tx("2026-02-24", "DEPOSIT", "USD", 803.01),
    ]);
    expect(events).toHaveLength(1);
    expect(events[0].usd).toBeCloseTo(1_400.02, 2);
    expect(events[0].cop).toBe(5_207_278);
  });

  it("usa la TRM oficial cuando no hay pesos registrados", () => {
    const events = computeFundingEvents([tx("2026-09-14", "DEPOSIT", "USD", 37.18, { trmToCop: 3_900 })]);
    expect(events[0].source).toBe("OFFICIAL_TRM");
    expect(events[0].cop).toBeCloseTo(145_002, 0);
  });

  it("cuenta un cambio de moneda COP→USD dentro de la cuenta como fondeo", () => {
    const events = computeFundingEvents([
      tx("2026-01-10", "DEPOSIT", "COP", 4_000_000),
      tx("2026-01-10", "FX_CONVERT", "COP", 0, {
        amount: null,
        fxFromCurrency: "COP",
        fxFromAmount: 4_000_000,
        fxToCurrency: "USD",
        fxToAmount: 1_000,
      }),
    ]);
    expect(events).toEqual([{ date: "2026-01-10", usd: 1_000, cop: 4_000_000, trm: 4_000, source: "CONVERSION" }]);
  });
});

describe("computeAccountFunding - el margen no es pérdida", () => {
  it("separa lo aportado del margen y no cuenta el préstamo como pérdida", () => {
    // Aporta 1.000 USD a TRM 4.000, pide 1.000 USD prestados y compra 2.000 USD de acciones que siguen valiendo lo mismo.
    const txs = [
      tx("2026-01-10", "DEPOSIT", "COP", 4_000_000),
      tx("2026-01-10", "WITHDRAWAL", "COP", 4_000_000),
      tx("2026-01-10", "DEPOSIT", "USD", 1_000),
      tx("2026-01-11", "BUY", "USD", 0, { amount: null, assetId: "x", quantity: 20, price: 100 }),
    ];
    const r = computeAccountFunding("acc", txs, 2_000, 3_500);
    expect(r.fundedUsd).toBe(1_000);
    expect(r.fundedCop).toBe(4_000_000);
    expect(r.marginUsd).toBe(1_000);
    expect(r.equityUsd).toBe(1_000);
    expect(r.priceResultUsd).toBe(0);
    // Solo el dólar movió el resultado: 1.000 × (3.500 − 4.000).
    expect(r.fxEffectCop).toBe(-500_000);
    expect(r.totalResultCop).toBe(-500_000);
  });

  it("un retiro de dólares saca pesos a la TRM promedio de lo aportado", () => {
    const txs = [...hapiFunding, tx("2026-03-01", "WITHDRAWAL", "USD", 601.8)];
    const r = computeAccountFunding("acc", txs, 0, 3_500);
    expect(r.fundedUsd).toBeCloseTo(601.8, 6);
    expect(r.fundedCop).toBeCloseTo(4_625_028 / 2, 0);
    expect(r.avgFundingTrm).toBeCloseTo(3_842.66, 2);
  });

  it("suma las cuentas", () => {
    const a = computeAccountFunding("a", hapiFunding, 1_000, 3_500);
    const b = computeAccountFunding("b", hapiFunding, 1_500, 3_500);
    const t = sumAccountFunding([a, b], 3_500);
    expect(t.fundedUsd).toBeCloseTo(2_407.2, 6);
    expect(t.equityUsd).toBeCloseTo(a.equityUsd + b.equityUsd, 6);
    expect(t.fxEffectCop).toBeCloseTo((a.fxEffectCop ?? 0) + (b.fxEffectCop ?? 0), 6);
  });
});
