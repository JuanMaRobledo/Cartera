import { describe, expect, it } from "vitest";
import { computeNetWorthByCurrency } from "./portfolio";

const TRM = 3530.93;

describe("computeNetWorthByCurrency - cartera en pesos y en dólares por separado", () => {
  // Caso real del 11-dic: trii en pesos; IBKR, Hapi y Binance en dólares con préstamos de margen.
  const positions = [
    { currencyCode: "COP", quantity: 248, marketValueLocal: 10_946_720, marketValueBase: 10_946_720 / TRM },
    { currencyCode: "COP", quantity: 1, marketValueLocal: 15_581_160.7, marketValueBase: 15_581_160.7 / TRM },
    { currencyCode: "USD", quantity: 1, marketValueLocal: 16_789.85, marketValueBase: 16_789.85 },
    { currencyCode: "USD", quantity: 0, marketValueLocal: 0, marketValueBase: 0 },
  ];
  const cash = [
    { currencyCode: "COP", balance: 48_764.73, balanceBase: 48_764.73 / TRM },
    { currencyCode: "USD", balance: -8_567.39, balanceBase: -8_567.39 },
  ];

  it("deja cada moneda en su propia moneda, sin convertir", () => {
    const r = computeNetWorthByCurrency(positions, cash, "USD", TRM);
    expect(r.byCurrency.map((c) => c.currencyCode)).toEqual(["COP", "USD"]);
    const cop = r.byCurrency[0];
    expect(cop.investments).toBeCloseTo(26_527_880.7, 1);
    expect(cop.cash).toBeCloseTo(48_764.73, 2);
    expect(cop.debt).toBe(0);
    expect(cop.netWorth).toBeCloseTo(26_576_645.43, 1);
    const usd = r.byCurrency[1];
    expect(usd.investments).toBeCloseTo(16_789.85, 2);
    expect(usd.debt).toBeCloseTo(8_567.39, 2);
    expect(usd.netWorth).toBeCloseTo(8_222.46, 2);
  });

  it("consolida todo en dólares y en pesos con la TRM", () => {
    const r = computeNetWorthByCurrency(positions, cash, "USD", TRM);
    expect(r.consolidated.USD!.netWorth).toBeCloseTo(26_576_645.43 / TRM + 8_222.46, 2);
    expect(r.consolidated.COP!.netWorth).toBeCloseTo(26_576_645.43 + 8_222.46 * TRM, 0);
    expect(r.consolidated.COP!.debt).toBeCloseTo(8_567.39 * TRM, 0);
  });

  it("sin TRM muestra cada moneda pero no el consolidado", () => {
    const r = computeNetWorthByCurrency(positions, cash, "USD", null);
    expect(r.byCurrency).toHaveLength(2);
    expect(r.consolidated.USD).toBeNull();
    expect(r.consolidated.COP).toBeNull();
  });

  it("solo dólares: el consolidado en USD no necesita TRM", () => {
    const r = computeNetWorthByCurrency([positions[2]], [cash[1]], "USD", null);
    expect(r.consolidated.USD!.netWorth).toBeCloseTo(8_222.46, 2);
    expect(r.consolidated.COP).toBeNull();
  });

  it("otra moneda (EUR) entra al consolidado por la moneda base", () => {
    const r = computeNetWorthByCurrency(
      [{ currencyCode: "EUR", quantity: 1, marketValueLocal: 100, marketValueBase: 110 }],
      [],
      "USD",
      TRM,
    );
    expect(r.consolidated.USD!.investments).toBeCloseTo(110, 6);
    expect(r.consolidated.COP!.investments).toBeCloseTo(110 * TRM, 4);
  });
});
