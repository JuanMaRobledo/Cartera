// Aportes propios, margen y efecto cambiario de las cuentas en dólares.
//
// Una cuenta en dólares (IBKR, Hapi, Binance) se fondea pasando pesos a
// dólares. En la app eso se registra el mismo día en la misma cuenta como:
//   - un depósito en COP y un retiro en COP por el mismo monto (los pesos que
//     entraron y salieron convertidos), y
//   - un depósito en USD (los dólares que llegaron).
// De ahí sale la TRM a la que realmente se compraron esos dólares.
//
// Con eso se separan tres cosas:
//   - Lo aportado: dólares propios que entraron a la cuenta y los pesos que costaron.
//   - El margen: lo prestado por el bróker (saldo negativo de efectivo). No es
//     pérdida: se resta del patrimonio, pero compró activos que siguen en la
//     cuenta. Solo los intereses que se pagan por él afectan el resultado.
//   - El resultado: por precio (patrimonio en USD − aportado en USD) y por tipo
//     de cambio (aportado en USD × TRM actual − pesos pagados).

import type { RawTransaction } from "./portfolio";

export type FundingSource =
  /** Se registraron los pesos pagados (depósito y retiro en COP el mismo día). */
  | "CONVERSION"
  /** No hay pesos registrados: se usa la TRM oficial de ese día. */
  | "OFFICIAL_TRM";

export interface FundingEvent {
  date: string;
  /** Dólares que entraron (positivo) o salieron (negativo) de la cuenta. */
  usd: number;
  /** Pesos que costaron o que se devolvieron. null si falta la TRM de ese día. */
  cop: number | null;
  trm: number | null;
  source: FundingSource;
}

export interface AccountFunding {
  accountId: string;
  /** Dólares propios aportados, netos de retiros. */
  fundedUsd: number;
  /** Pesos que costaron esos dólares. null si falta la TRM de algún aporte. */
  fundedCop: number | null;
  /** TRM promedio a la que se fondeó la cuenta. */
  avgFundingTrm: number | null;
  /** Aportes en USD sin pesos registrados, valorados con la TRM oficial del día. */
  officialTrmEvents: number;
  events: FundingEvent[];

  /** Valor de mercado de las posiciones en USD de la cuenta. */
  investmentsUsd: number;
  /** Efectivo positivo en USD. */
  cashUsd: number;
  /** Préstamo de margen (efectivo negativo en USD), como importe positivo. */
  marginUsd: number;
  /** Patrimonio de la cuenta: inversiones + efectivo − margen. */
  equityUsd: number;

  /** Ganancia o pérdida en USD: patrimonio − aportado. El margen no entra como pérdida. */
  priceResultUsd: number;
  currentTrm: number | null;
  equityCop: number | null;
  /** Resultado por precio llevado a pesos con la TRM actual. */
  priceResultCop: number | null;
  /** Efecto cambiario: aportado en USD × TRM actual − pesos pagados. */
  fxEffectCop: number | null;
  /** Resultado total en pesos: patrimonio en COP − pesos pagados. */
  totalResultCop: number | null;
}

const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** True si la cuenta recibió dólares en algún momento (cuenta fondeada en USD). */
export function isUsdFundedAccount(transactions: RawTransaction[]): boolean {
  return transactions.some((t) => t.type === "DEPOSIT" && t.currencyCode === "USD");
}

/** Saldo de efectivo en USD de la cuenta (positivo = disponible, negativo = margen). */
export function usdCashBalance(transactions: RawTransaction[]): number {
  let balance = 0;
  for (const tx of transactions) {
    // Igual que computeCashBalances: la comisión se descuenta en la moneda de la operación.
    const commission = tx.commission ?? 0;
    if (tx.type === "FX_CONVERT") {
      if (tx.fxFromCurrency === "USD" && tx.fxFromAmount != null) balance -= tx.fxFromAmount;
      if (tx.fxToCurrency === "USD" && tx.fxToAmount != null) balance += tx.fxToAmount;
      continue;
    }
    if (tx.currencyCode !== "USD") continue;
    switch (tx.type) {
      case "DEPOSIT":
        balance += tx.amount ?? 0;
        break;
      case "WITHDRAWAL":
        balance -= tx.amount ?? 0;
        break;
      case "BUY":
        balance -= (tx.quantity ?? 0) * (tx.price ?? 0) + commission;
        break;
      case "SELL":
        balance += (tx.quantity ?? 0) * (tx.price ?? 0) - commission;
        break;
      case "DIVIDEND":
      case "INTEREST":
        balance += (tx.amount ?? (tx.quantity ?? 0) * (tx.price ?? 0)) - commission;
        break;
      case "FEE":
        balance -= tx.amount ?? commission;
        break;
    }
  }
  return balance;
}

/**
 * Aportes propios en USD de una cuenta y los pesos que costaron. Cada día se
 * agrupa: los dólares netos que entraron, y los pesos convertidos (el menor
 * entre los depósitos y los retiros en COP de ese día, que es el dinero que
 * entró en pesos y salió convertido). Un cambio de moneda COP→USD dentro de
 * la cuenta también cuenta como conversión.
 */
export function computeFundingEvents(transactions: RawTransaction[]): FundingEvent[] {
  const days = new Map<
    string,
    { usdIn: number; usdOut: number; copIn: number; copOut: number; fxCop: number; fxUsd: number; trm: number | null }
  >();
  const day = (tx: RawTransaction) => {
    const key = dayKey(tx.date);
    let d = days.get(key);
    if (!d) {
      d = { usdIn: 0, usdOut: 0, copIn: 0, copOut: 0, fxCop: 0, fxUsd: 0, trm: null };
      days.set(key, d);
    }
    if (d.trm == null && tx.trmToCop != null && tx.trmToCop > 0) d.trm = tx.trmToCop;
    return d;
  };

  for (const tx of transactions) {
    if (tx.type === "DEPOSIT" || tx.type === "WITHDRAWAL") {
      const amount = tx.amount ?? 0;
      if (amount === 0) continue;
      const d = day(tx);
      if (tx.currencyCode === "USD") {
        if (tx.type === "DEPOSIT") d.usdIn += amount;
        else d.usdOut += amount;
      } else if (tx.currencyCode === "COP") {
        if (tx.type === "DEPOSIT") d.copIn += amount;
        else d.copOut += amount;
      }
    } else if (
      tx.type === "FX_CONVERT" &&
      tx.fxFromCurrency === "COP" &&
      tx.fxToCurrency === "USD" &&
      tx.fxFromAmount != null &&
      tx.fxToAmount != null
    ) {
      const d = day(tx);
      d.fxCop += tx.fxFromAmount;
      d.fxUsd += tx.fxToAmount;
    }
  }

  const events: FundingEvent[] = [];
  for (const [date, d] of [...days.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    // Conversión dentro de la cuenta (cambio de moneda registrado como tal).
    if (d.fxUsd > 0) {
      events.push({ date, usd: d.fxUsd, cop: d.fxCop, trm: d.fxCop / d.fxUsd, source: "CONVERSION" });
    }
    const usdNet = d.usdIn - d.usdOut;
    if (usdNet === 0) continue;
    const copConverted = Math.min(d.copIn, d.copOut);
    if (usdNet > 0 && copConverted > 0) {
      events.push({ date, usd: usdNet, cop: copConverted, trm: copConverted / usdNet, source: "CONVERSION" });
    } else {
      events.push({
        date,
        usd: usdNet,
        cop: d.trm != null ? usdNet * d.trm : null,
        trm: d.trm,
        source: "OFFICIAL_TRM",
      });
    }
  }
  return events;
}

export function computeAccountFunding(
  accountId: string,
  transactions: RawTransaction[],
  investmentsUsd: number,
  currentTrm: number | null,
): AccountFunding {
  const events = computeFundingEvents(transactions);

  // Costo promedio: un retiro de dólares saca pesos a la TRM promedio de lo aportado.
  let fundedUsd = 0;
  let fundedCop: number | null = 0;
  for (const e of events) {
    if (e.usd > 0) {
      fundedUsd += e.usd;
      fundedCop = fundedCop != null && e.cop != null ? fundedCop + e.cop : null;
    } else {
      const share = fundedUsd > 0 ? Math.min(-e.usd / fundedUsd, 1) : 0;
      if (fundedCop != null) fundedCop -= fundedCop * share;
      fundedUsd += e.usd;
    }
  }

  const cash = usdCashBalance(transactions);
  const cashUsd = Math.max(cash, 0);
  const marginUsd = Math.max(-cash, 0);
  const equityUsd = investmentsUsd + cashUsd - marginUsd;
  const priceResultUsd = equityUsd - fundedUsd;
  const trmOk = currentTrm != null && currentTrm > 0;
  const equityCop = trmOk ? equityUsd * currentTrm : null;

  return {
    accountId,
    fundedUsd,
    fundedCop,
    avgFundingTrm: fundedCop != null && fundedUsd > 0 ? fundedCop / fundedUsd : null,
    officialTrmEvents: events.filter((e) => e.usd > 0 && e.source === "OFFICIAL_TRM").length,
    events,
    investmentsUsd,
    cashUsd,
    marginUsd,
    equityUsd,
    priceResultUsd,
    currentTrm: trmOk ? currentTrm : null,
    equityCop,
    priceResultCop: trmOk ? priceResultUsd * currentTrm : null,
    fxEffectCop: trmOk && fundedCop != null ? fundedUsd * currentTrm - fundedCop : null,
    totalResultCop: equityCop != null && fundedCop != null ? equityCop - fundedCop : null,
  };
}

export interface FundingTotals {
  fundedUsd: number;
  fundedCop: number | null;
  avgFundingTrm: number | null;
  investmentsUsd: number;
  cashUsd: number;
  marginUsd: number;
  equityUsd: number;
  priceResultUsd: number;
  currentTrm: number | null;
  priceResultCop: number | null;
  fxEffectCop: number | null;
  totalResultCop: number | null;
  officialTrmEvents: number;
}

export function sumAccountFunding(accounts: AccountFunding[], currentTrm: number | null): FundingTotals {
  const sum = (pick: (a: AccountFunding) => number) => accounts.reduce((s, a) => s + pick(a), 0);
  const sumNullable = (pick: (a: AccountFunding) => number | null) =>
    accounts.every((a) => pick(a) != null) ? accounts.reduce((s, a) => s + (pick(a) ?? 0), 0) : null;
  const fundedUsd = sum((a) => a.fundedUsd);
  const fundedCop = sumNullable((a) => a.fundedCop);
  return {
    fundedUsd,
    fundedCop,
    avgFundingTrm: fundedCop != null && fundedUsd > 0 ? fundedCop / fundedUsd : null,
    investmentsUsd: sum((a) => a.investmentsUsd),
    cashUsd: sum((a) => a.cashUsd),
    marginUsd: sum((a) => a.marginUsd),
    equityUsd: sum((a) => a.equityUsd),
    priceResultUsd: sum((a) => a.priceResultUsd),
    currentTrm: currentTrm != null && currentTrm > 0 ? currentTrm : null,
    priceResultCop: sumNullable((a) => a.priceResultCop),
    fxEffectCop: sumNullable((a) => a.fxEffectCop),
    totalResultCop: sumNullable((a) => a.totalResultCop),
    officialTrmEvents: sum((a) => a.officialTrmEvents),
  };
}
