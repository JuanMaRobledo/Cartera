// Motor de cálculo de cartera: costo promedio ponderado, ganancias/pérdidas
// realizadas y no realizadas, y la descomposición de la rentabilidad en
// "desempeño del activo en su moneda" vs. "efecto del tipo de cambio".
//
// Convención de tipo de cambio: fxRateToBase significa que 1 unidad de la
// moneda de la transacción equivale a `fxRateToBase` unidades de la moneda
// base de la cartera (ej. si la base es USD y currencyCode es EUR con
// fxRateToBase=1.08, entonces 1 EUR = 1.08 USD ese día).
//
// Posiciones cortas: `quantity` es una cantidad con signo. Una serie de
// BUY/SELL que cruza cero se interpreta como cerrar la posición existente y
// abrir una en la dirección contraria (vender más de lo que se tiene abre o
// extiende un corto; comprar más de lo que se debe lo cierra y puede dejar
// una posición larga). `avgCostLocal`/`avgCostBase` son siempre magnitudes
// positivas (el precio promedio al que se abrió la posición actual, larga o
// corta); `costBasisLocal`/`costBasisBase` son `|quantity| * avgCost`.

import type { TransactionType } from "./enums";

export interface RawTransaction {
  id: string;
  accountId: string;
  assetId: string | null;
  type: TransactionType;
  date: Date;
  quantity: number | null;
  price: number | null;
  currencyCode: string;
  fxRateToBase: number;
  amount: number | null;
  commission: number | null;
  commissionCurrency: string | null;
  fxFromCurrency?: string | null;
  fxFromAmount?: number | null;
  fxToCurrency?: string | null;
  fxToAmount?: number | null;
  /** TRM oficial vigente en la fecha: pesos colombianos por 1 USD. */
  trmToCop?: number | null;
}

export interface AssetInfo {
  id: string;
  ticker: string;
  name: string;
  assetType: string;
  currencyCode: string;
}

export interface LatestQuote {
  price: number;
  date: Date;
}

export interface RealizedLot {
  transactionId: string;
  date: Date;
  quantity: number;
  proceedsLocal: number;
  costLocal: number;
  realizedPnLLocal: number;
  proceedsBase: number;
  costBase: number;
  realizedPnLBase: number;
  localPerformanceBase: number;
  fxEffectBase: number;
}

export interface AssetPosition {
  assetId: string;
  ticker: string;
  name: string;
  assetType: string;
  currencyCode: string;

  quantity: number;
  avgCostLocal: number;
  avgCostBase: number;
  costBasisLocal: number;
  costBasisBase: number;
  /** Costo abierto de posiciones USD, convertido con la TRM de cada compra. */
  costBasisCop: number | null;
  /** TRM histórica promedio ponderada del costo que sigue abierto. */
  avgPurchaseTrm: number | null;

  currentPriceLocal: number | null;
  currentFxRate: number | null;
  priceAsOf: Date | null;
  marketValueLocal: number | null;
  marketValueBase: number | null;
  marketValueCop: number | null;
  currentTrmToCop: number | null;

  unrealizedPnLLocal: number | null;
  unrealizedPnLBase: number | null;
  unrealizedLocalPerformanceBase: number | null;
  unrealizedFxEffectBase: number | null;

  realizedPnLLocal: number;
  realizedPnLBase: number;
  realizedLocalPerformanceBase: number;
  realizedFxEffectBase: number;

  /** Efecto exclusivo USD/COP: movimiento del dólar, separado del desempeño del activo. */
  unrealizedFxPnLCop: number | null;
  realizedFxPnLCop: number | null;
  totalFxPnLCop: number | null;
  trmCoverageComplete: boolean;

  dividendsLocal: number;
  dividendsBase: number;
  feesLocal: number;
  feesBase: number;

  // Capital total puesto en este activo alguna vez (suma de todo lo que se
  // agregó al costo al comprar/abrir, sin restar al cerrar) — a diferencia
  // de costBasisLocal/Base (que baja a 0 al liquidar), esto no se pierde al
  // vender, así que sirve de denominador para el retorno % tanto de
  // posiciones abiertas como cerradas.
  totalInvestedLocal: number;
  totalInvestedBase: number;

  totalReturnLocal: number;
  totalReturnBase: number;
  totalReturnLocalPerformanceBase: number;
  totalReturnFxEffectBase: number;
  /** totalReturnLocal / totalInvestedLocal: retorno del activo en la moneda en que cotiza/se compró, sin efecto cambiario. */
  returnPctLocal: number | null;
  /** totalReturnBase / totalInvestedBase, o null si nunca se invirtió nada (p. ej. solo dividendos). */
  returnPct: number | null;

  /**
   * Flujos del inversor ya convertidos a USD y COP en la fecha de cada
   * movimiento. Incluyen una valuación terminal para las posiciones abiertas
   * y permiten calcular XIRR de cualquier selección de activos.
   */
  cashFlowsUsd: PositionCashFlow[] | null;
  cashFlowsCop: PositionCashFlow[] | null;

  lots: RealizedLot[];
}

export interface PositionCashFlow extends CashFlow {
  isTerminal: boolean;
}

function emptyPosition(asset: AssetInfo): AssetPosition {
  return {
    assetId: asset.id,
    ticker: asset.ticker,
    name: asset.name,
    assetType: asset.assetType,
    currencyCode: asset.currencyCode,
    quantity: 0,
    avgCostLocal: 0,
    avgCostBase: 0,
    costBasisLocal: 0,
    costBasisBase: 0,
    costBasisCop: asset.currencyCode === "USD" ? 0 : null,
    avgPurchaseTrm: null,
    currentPriceLocal: null,
    currentFxRate: null,
    priceAsOf: null,
    marketValueLocal: null,
    marketValueBase: null,
    marketValueCop: null,
    currentTrmToCop: null,
    unrealizedPnLLocal: null,
    unrealizedPnLBase: null,
    unrealizedLocalPerformanceBase: null,
    unrealizedFxEffectBase: null,
    realizedPnLLocal: 0,
    realizedPnLBase: 0,
    realizedLocalPerformanceBase: 0,
    realizedFxEffectBase: 0,
    unrealizedFxPnLCop: null,
    realizedFxPnLCop: asset.currencyCode === "USD" ? 0 : null,
    totalFxPnLCop: null,
    trmCoverageComplete: true,
    dividendsLocal: 0,
    dividendsBase: 0,
    feesLocal: 0,
    feesBase: 0,
    totalInvestedLocal: 0,
    totalInvestedBase: 0,
    totalReturnLocal: 0,
    totalReturnBase: 0,
    totalReturnLocalPerformanceBase: 0,
    totalReturnFxEffectBase: 0,
    returnPctLocal: null,
    returnPct: null,
    cashFlowsUsd: asset.currencyCode === "USD" ? [] : null,
    cashFlowsCop: asset.currencyCode === "COP" ? [] : null,
    lots: [],
  };
}

function transactionCashFlowLocal(tx: RawTransaction): number | null {
  const commission = tx.commission ?? 0;
  switch (tx.type) {
    case "BUY":
      return -((tx.quantity ?? 0) * (tx.price ?? 0) + commission);
    case "SELL":
      return (tx.quantity ?? 0) * (tx.price ?? 0) - commission;
    case "DIVIDEND":
      return (tx.amount ?? (tx.quantity ?? 0) * (tx.price ?? 0)) - commission;
    case "FEE":
      return -(tx.amount ?? commission);
    default:
      return null;
  }
}

/**
 * Calcula la posición de cada activo aplicando costo promedio ponderado
 * (promediación de costos) y separando, en cada venta y en la valuación
 * abierta, cuánto del resultado en moneda base proviene del desempeño del
 * activo en su propia moneda y cuánto del movimiento del tipo de cambio.
 */
export function computePositions(
  transactions: RawTransaction[],
  assets: Map<string, AssetInfo>,
  latestQuotes: Map<string, LatestQuote>,
  latestFxRates: Map<string, number>,
  currentTrmToCop: number | null = null,
): AssetPosition[] {
  const positions = new Map<string, AssetPosition>();
  const byAsset = new Map<string, RawTransaction[]>();

  for (const tx of transactions) {
    if (!tx.assetId) continue;
    if (tx.type !== "BUY" && tx.type !== "SELL" && tx.type !== "DIVIDEND" && tx.type !== "FEE") continue;
    if (!byAsset.has(tx.assetId)) byAsset.set(tx.assetId, []);
    byAsset.get(tx.assetId)!.push(tx);
  }

  for (const [assetId, txs] of byAsset) {
    const asset = assets.get(assetId);
    if (!asset) continue;
    const sorted = [...txs].sort((a, b) => a.date.getTime() - b.date.getTime());
    const position = emptyPosition(asset);
    const cashFlowsUsd: PositionCashFlow[] = [];
    const cashFlowsCop: PositionCashFlow[] = [];
    let usdCashFlowsComplete = asset.currencyCode === "USD" || asset.currencyCode === "COP";
    let copCashFlowsComplete = usdCashFlowsComplete;

    for (const tx of sorted) {
      const commission = tx.commission ?? 0;
      const localCashFlow = transactionCashFlowLocal(tx);
      if (localCashFlow != null && localCashFlow !== 0) {
        if (asset.currencyCode === "USD") {
          cashFlowsUsd.push({ date: tx.date, amount: localCashFlow, isTerminal: false });
          if (tx.trmToCop != null) {
            cashFlowsCop.push({ date: tx.date, amount: localCashFlow * tx.trmToCop, isTerminal: false });
          } else {
            copCashFlowsComplete = false;
          }
        } else if (asset.currencyCode === "COP") {
          cashFlowsCop.push({ date: tx.date, amount: localCashFlow, isTerminal: false });
          if (tx.trmToCop != null && tx.trmToCop > 0) {
            cashFlowsUsd.push({ date: tx.date, amount: localCashFlow / tx.trmToCop, isTerminal: false });
          } else {
            usdCashFlowsComplete = false;
          }
        } else {
          usdCashFlowsComplete = false;
          copCashFlowsComplete = false;
        }
      }

      if (tx.type === "BUY" || tx.type === "SELL") {
        const tradeQty = tx.quantity ?? 0;
        const price = tx.price ?? 0;
        if (tradeQty <= 0) continue;

        const qtyBefore = position.quantity;
        const dirBefore = Math.sign(qtyBefore);
        const dirTrade = tx.type === "BUY" ? 1 : -1;

        // Si la operación va en contra de la posición existente, primero
        // cierra hasta `|qtyBefore|` unidades; lo que sobre abre/extiende
        // una posición nueva en la dirección de la operación (posiblemente
        // cruzando de largo a corto o viceversa en una sola transacción).
        let closingQty = 0;
        let openingQty = tradeQty;
        if (dirBefore !== 0 && dirBefore !== dirTrade) {
          closingQty = Math.min(tradeQty, Math.abs(qtyBefore));
          openingQty = tradeQty - closingQty;
          // Cuando qtyBefore ya venía con arrastre de coma flotante de ventas
          // parciales anteriores, un cierre "exacto" puede dejar un resto
          // ínfimo en openingQty (p. ej. 1.77e-15) que de otro modo abriría
          // una posición fantasma en la dirección de la operación.
          if (openingQty <= 1e-9) openingQty = 0;
        }

        if (closingQty > 0) {
          const closingCommission = commission * (closingQty / tradeQty);
          const S = dirBefore; // dirección que se cierra: +1 posición larga, -1 corta
          const realizedPnLLocal = S * closingQty * (price - position.avgCostLocal) - closingCommission;
          const realizedPnLBase =
            S * closingQty * (price * tx.fxRateToBase - position.avgCostBase) - closingCommission * tx.fxRateToBase;
          const localPerformanceBase = realizedPnLLocal * tx.fxRateToBase;
          const fxEffectBase = realizedPnLBase - localPerformanceBase;

          // proceedsLocal/costLocal son solo para el detalle informativo del lote.
          const proceedsLocal = S > 0 ? closingQty * price - closingCommission : closingQty * position.avgCostLocal;
          const costLocal = S > 0 ? closingQty * position.avgCostLocal : closingQty * price + closingCommission;

          if (asset.currencyCode === "USD") {
            const transactionTrm = tx.trmToCop;
            const absQtyBefore = Math.abs(qtyBefore);
            const avgCostCop =
              position.costBasisCop != null && absQtyBefore > 0 ? position.costBasisCop / absQtyBefore : null;
            if (
              transactionTrm != null &&
              avgCostCop != null &&
              position.costBasisCop != null &&
              position.realizedFxPnLCop != null
            ) {
              const realizedPnLCop =
                S * closingQty * (price * transactionTrm - avgCostCop) - closingCommission * transactionTrm;
              const localPerformanceCop = realizedPnLLocal * transactionTrm;
              position.realizedFxPnLCop += realizedPnLCop - localPerformanceCop;
              position.costBasisCop -= closingQty * avgCostCop;
            } else {
              position.costBasisCop = null;
              position.realizedFxPnLCop = null;
              position.trmCoverageComplete = false;
            }
          }

          position.quantity += S > 0 ? -closingQty : closingQty;
          position.costBasisLocal -= closingQty * position.avgCostLocal;
          position.costBasisBase -= closingQty * position.avgCostBase;
          if (Math.abs(position.quantity) <= 1e-9) {
            position.quantity = 0;
            position.costBasisLocal = 0;
            position.costBasisBase = 0;
          }

          position.realizedPnLLocal += realizedPnLLocal;
          position.realizedPnLBase += realizedPnLBase;
          position.realizedLocalPerformanceBase += localPerformanceBase;
          position.realizedFxEffectBase += fxEffectBase;

          position.lots.push({
            transactionId: tx.id,
            date: tx.date,
            quantity: closingQty,
            proceedsLocal,
            costLocal,
            realizedPnLLocal,
            proceedsBase: proceedsLocal * tx.fxRateToBase,
            costBase: costLocal * tx.fxRateToBase,
            realizedPnLBase,
            localPerformanceBase,
            fxEffectBase,
          });
        }

        if (openingQty > 0) {
          const openingCommission = commission * (openingQty / tradeQty);
          // Al comprar (abrir/extender un largo) la comisión suma al costo;
          // al vender (abrir/extender un corto) reduce lo efectivamente
          // recibido, así que baja el precio de equilibrio para recomprar.
          const addedBasisLocal =
            dirTrade > 0 ? openingQty * price + openingCommission : openingQty * price - openingCommission;
          position.quantity += dirTrade * openingQty;
          position.costBasisLocal += addedBasisLocal;
          position.costBasisBase += addedBasisLocal * tx.fxRateToBase;
          position.totalInvestedLocal += addedBasisLocal;
          position.totalInvestedBase += addedBasisLocal * tx.fxRateToBase;
          if (asset.currencyCode === "USD") {
            if (tx.trmToCop != null && position.costBasisCop != null) {
              position.costBasisCop += addedBasisLocal * tx.trmToCop;
            } else {
              position.costBasisCop = null;
              position.realizedFxPnLCop = null;
              position.trmCoverageComplete = false;
            }
          }
        }

        if (Math.abs(position.quantity) <= 1e-9) {
          position.quantity = 0;
          position.costBasisLocal = 0;
          position.costBasisBase = 0;
          if (position.costBasisCop != null) position.costBasisCop = 0;
        }

        const absQty = Math.abs(position.quantity);
        position.avgCostLocal = absQty > 0 ? position.costBasisLocal / absQty : 0;
        position.avgCostBase = absQty > 0 ? position.costBasisBase / absQty : 0;
        position.avgPurchaseTrm =
          asset.currencyCode === "USD" && position.costBasisCop != null && position.costBasisLocal > 0
            ? position.costBasisCop / position.costBasisLocal
            : null;
      } else if (tx.type === "DIVIDEND") {
        const gross = tx.amount ?? (tx.quantity ?? 0) * (tx.price ?? 0);
        const dividendLocal = gross - commission;
        position.dividendsLocal += dividendLocal;
        position.dividendsBase += dividendLocal * tx.fxRateToBase;
      } else if (tx.type === "FEE") {
        const feeLocal = tx.amount ?? commission;
        position.feesLocal += feeLocal;
        position.feesBase += feeLocal * tx.fxRateToBase;
      }
    }

    const quote = latestQuotes.get(assetId);
    const fxRate = latestFxRates.get(asset.currencyCode);
    if (asset.currencyCode === "USD") position.currentTrmToCop = currentTrmToCop;
    if (quote && fxRate !== undefined && position.quantity !== 0) {
      position.currentPriceLocal = quote.price;
      position.currentFxRate = fxRate;
      position.priceAsOf = quote.date;
      position.marketValueLocal = position.quantity * quote.price;
      position.marketValueBase = position.marketValueLocal * fxRate;
      // Generalizado para posiciones cortas (quantity < 0): cuando el precio
      // baja por debajo del promedio al que se abrió el corto, la ganancia
      // es positiva.
      position.unrealizedPnLLocal = position.quantity * (quote.price - position.avgCostLocal);
      position.unrealizedPnLBase = position.quantity * (quote.price * fxRate - position.avgCostBase);
      position.unrealizedLocalPerformanceBase = position.unrealizedPnLLocal * fxRate;
      position.unrealizedFxEffectBase = position.unrealizedPnLBase - position.unrealizedLocalPerformanceBase;

      if (asset.currencyCode === "USD") {
        const absQty = Math.abs(position.quantity);
        const avgCostCop =
          position.costBasisCop != null && absQty > 0 ? position.costBasisCop / absQty : null;
        if (currentTrmToCop != null && avgCostCop != null) {
          position.marketValueCop = position.marketValueLocal * currentTrmToCop;
          const unrealizedPnLCop =
            position.quantity * (quote.price * currentTrmToCop - avgCostCop);
          const localPerformanceCop = position.unrealizedPnLLocal * currentTrmToCop;
          position.unrealizedFxPnLCop = unrealizedPnLCop - localPerformanceCop;
        } else {
          position.trmCoverageComplete = false;
        }
      }

      const terminalDate = quote.date;
      if (position.marketValueLocal != null) {
        if (asset.currencyCode === "USD") {
          cashFlowsUsd.push({ date: terminalDate, amount: position.marketValueLocal, isTerminal: true });
          if (currentTrmToCop != null) {
            cashFlowsCop.push({
              date: terminalDate,
              amount: position.marketValueLocal * currentTrmToCop,
              isTerminal: true,
            });
          } else {
            copCashFlowsComplete = false;
          }
        } else if (asset.currencyCode === "COP") {
          cashFlowsCop.push({ date: terminalDate, amount: position.marketValueLocal, isTerminal: true });
          if (currentTrmToCop != null && currentTrmToCop > 0) {
            cashFlowsUsd.push({
              date: terminalDate,
              amount: position.marketValueLocal / currentTrmToCop,
              isTerminal: true,
            });
          } else {
            usdCashFlowsComplete = false;
          }
        }
      }
    }

    position.totalReturnLocal =
      position.realizedPnLLocal + (position.unrealizedPnLLocal ?? 0) + position.dividendsLocal - position.feesLocal;
    position.totalReturnBase =
      position.realizedPnLBase + (position.unrealizedPnLBase ?? 0) + position.dividendsBase - position.feesBase;
    position.totalReturnLocalPerformanceBase =
      position.realizedLocalPerformanceBase +
      (position.unrealizedLocalPerformanceBase ?? 0) +
      position.dividendsBase -
      position.feesBase;
    position.totalReturnFxEffectBase = position.realizedFxEffectBase + (position.unrealizedFxEffectBase ?? 0);
    position.returnPctLocal =
      position.totalInvestedLocal > 0 ? position.totalReturnLocal / position.totalInvestedLocal : null;
    position.returnPct = position.totalInvestedBase > 0 ? position.totalReturnBase / position.totalInvestedBase : null;
    if (asset.currencyCode === "USD" && position.realizedFxPnLCop != null) {
      const openFx = position.quantity === 0 ? 0 : position.unrealizedFxPnLCop;
      position.totalFxPnLCop = openFx != null ? position.realizedFxPnLCop + openFx : null;
    }
    position.cashFlowsUsd = usdCashFlowsComplete ? cashFlowsUsd : null;
    position.cashFlowsCop = copCashFlowsComplete ? cashFlowsCop : null;

    positions.set(assetId, position);
  }

  return [...positions.values()].sort((a, b) => a.ticker.localeCompare(b.ticker));
}

export interface CashBalance {
  currencyCode: string;
  balance: number;
  balanceBase: number | null;
}

/** Ledger simple de efectivo por moneda a partir de depósitos, retiros, compras/ventas, dividendos, intereses, comisiones y cambios de moneda. */
export function computeCashBalances(
  transactions: RawTransaction[],
  latestFxRates: Map<string, number>,
): CashBalance[] {
  const balances = new Map<string, number>();
  const add = (ccy: string, amt: number) => balances.set(ccy, (balances.get(ccy) ?? 0) + amt);

  for (const tx of transactions) {
    const commission = tx.commission ?? 0;
    switch (tx.type) {
      case "DEPOSIT":
        add(tx.currencyCode, tx.amount ?? 0);
        break;
      case "WITHDRAWAL":
        add(tx.currencyCode, -(tx.amount ?? 0));
        break;
      case "BUY":
        add(tx.currencyCode, -((tx.quantity ?? 0) * (tx.price ?? 0) + commission));
        break;
      case "SELL":
        add(tx.currencyCode, (tx.quantity ?? 0) * (tx.price ?? 0) - commission);
        break;
      case "DIVIDEND":
      case "INTEREST":
        add(tx.currencyCode, (tx.amount ?? (tx.quantity ?? 0) * (tx.price ?? 0)) - commission);
        break;
      case "FEE":
        add(tx.currencyCode, -(tx.amount ?? commission));
        break;
      case "FX_CONVERT":
        if (tx.fxFromCurrency && tx.fxFromAmount != null) add(tx.fxFromCurrency, -tx.fxFromAmount);
        if (tx.fxToCurrency && tx.fxToAmount != null) add(tx.fxToCurrency, tx.fxToAmount);
        break;
    }
  }

  return [...balances.entries()]
    .map(([currencyCode, balance]) => {
      const rate = latestFxRates.get(currencyCode);
      return { currencyCode, balance, balanceBase: rate !== undefined ? balance * rate : null };
    })
    .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));
}

export interface CurrencyReturn {
  currencyCode: string;
  marketValueLocal: number;
  costBasisLocal: number;
  totalInvestedLocal: number;
  unrealizedPnLLocal: number;
  realizedPnLLocal: number;
  dividendsLocal: number;
  feesLocal: number;
  totalReturnLocal: number;
  /** totalReturnLocal / totalInvestedLocal: cuánto rindieron en su propia moneda los activos de esta moneda, sin efecto cambiario. */
  returnPct: number | null;
}

export interface UsdCopFxSummary {
  currentTrmToCop: number | null;
  avgPurchaseTrm: number | null;
  openCostUsd: number;
  openCostCop: number | null;
  marketValueCop: number | null;
  unrealizedFxPnLCop: number | null;
  realizedFxPnLCop: number | null;
  totalFxPnLCop: number | null;
  usdPositions: number;
  missingTrmPositions: number;
}

export interface PortfolioSummary {
  totalMarketValueBase: number;
  totalCostBase: number;
  totalInvestedBase: number;
  totalUnrealizedBase: number;
  totalRealizedBase: number;
  totalDividendsBase: number;
  totalFeesBase: number;
  /** Efectivo disponible. Los saldos negativos se presentan aparte como deuda. */
  totalCashBase: number;
  /** Obligaciones de efectivo (margen/deuda), expresadas como importe positivo. */
  totalDebtBase: number;
  totalReturnBase: number;
  totalReturnLocalPerformanceBase: number;
  totalReturnFxEffectBase: number;
  /** totalReturnBase / totalInvestedBase: retorno % de toda la cartera en moneda base. */
  totalReturnPct: number | null;
  /** Retorno % en su propia moneda de cada grupo de activos (p. ej. USD, COP), sin efecto cambiario. */
  returnByCurrency: CurrencyReturn[];
  /** Ganancia/pérdida por la variación USD/COP, usando la TRM histórica de cada lote. */
  usdCopFx: UsdCopFxSummary | null;
  positionsMissingPrice: number;
}

export function computePortfolioSummary(positions: AssetPosition[], cashBalances: CashBalance[]): PortfolioSummary {
  let totalMarketValueBase = 0;
  let totalCostBase = 0;
  let totalInvestedBase = 0;
  let totalUnrealizedBase = 0;
  let totalRealizedBase = 0;
  let totalDividendsBase = 0;
  let totalFeesBase = 0;
  let totalReturnBase = 0;
  let totalReturnLocalPerformanceBase = 0;
  let totalReturnFxEffectBase = 0;
  let positionsMissingPrice = 0;

  const byCurrency = new Map<
    string,
    {
      marketValueLocal: number;
      costBasisLocal: number;
      totalInvestedLocal: number;
      unrealizedPnLLocal: number;
      realizedPnLLocal: number;
      dividendsLocal: number;
      feesLocal: number;
      totalReturnLocal: number;
    }
  >();

  for (const p of positions) {
    if (p.quantity !== 0 && p.marketValueBase == null) positionsMissingPrice += 1;
    totalMarketValueBase += p.marketValueBase ?? 0;
    totalCostBase += p.costBasisBase;
    totalInvestedBase += p.totalInvestedBase;
    totalUnrealizedBase += p.unrealizedPnLBase ?? 0;
    totalRealizedBase += p.realizedPnLBase;
    totalDividendsBase += p.dividendsBase;
    totalFeesBase += p.feesBase;
    totalReturnBase += p.totalReturnBase;
    totalReturnLocalPerformanceBase += p.totalReturnLocalPerformanceBase;
    totalReturnFxEffectBase += p.totalReturnFxEffectBase;

    const entry = byCurrency.get(p.currencyCode) ?? {
      marketValueLocal: 0,
      costBasisLocal: 0,
      totalInvestedLocal: 0,
      unrealizedPnLLocal: 0,
      realizedPnLLocal: 0,
      dividendsLocal: 0,
      feesLocal: 0,
      totalReturnLocal: 0,
    };
    entry.marketValueLocal += p.marketValueLocal ?? 0;
    entry.costBasisLocal += p.costBasisLocal;
    entry.totalInvestedLocal += p.totalInvestedLocal;
    entry.unrealizedPnLLocal += p.unrealizedPnLLocal ?? 0;
    entry.realizedPnLLocal += p.realizedPnLLocal;
    entry.dividendsLocal += p.dividendsLocal;
    entry.feesLocal += p.feesLocal;
    entry.totalReturnLocal += p.totalReturnLocal;
    byCurrency.set(p.currencyCode, entry);
  }

  // Un saldo negativo no es "efectivo negativo" ni parte del precio de
  // coste de los activos: es una obligación financiera. Separamos ambos
  // conceptos para que la interfaz muestre la deuda explícitamente y la
  // reste una sola vez al calcular el patrimonio neto.
  const totalCashBase = cashBalances.reduce(
    (sum, c) => sum + Math.max(c.balanceBase ?? 0, 0),
    0,
  );
  const totalDebtBase = cashBalances.reduce(
    (sum, c) => sum + Math.max(-(c.balanceBase ?? 0), 0),
    0,
  );

  const returnByCurrency: CurrencyReturn[] = [...byCurrency.entries()]
    .map(([currencyCode, totals]) => ({
      currencyCode,
      ...totals,
      returnPct:
        totals.totalInvestedLocal > 0 ? totals.totalReturnLocal / totals.totalInvestedLocal : null,
    }))
    .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));

  const usdPositions = positions.filter((p) => p.currencyCode === "USD");
  const openUsdPositions = usdPositions.filter((p) => p.quantity !== 0);
  const allOpenCostsKnown = openUsdPositions.every((p) => p.costBasisCop != null);
  const allOpenValuesKnown = openUsdPositions.every((p) => p.marketValueCop != null);
  const allOpenFxKnown = openUsdPositions.every((p) => p.unrealizedFxPnLCop != null);
  const allRealizedFxKnown = usdPositions.every((p) => p.realizedFxPnLCop != null);
  const openCostUsd = openUsdPositions.reduce((sum, p) => sum + p.costBasisLocal, 0);
  const openCostCop = allOpenCostsKnown
    ? openUsdPositions.reduce((sum, p) => sum + (p.costBasisCop ?? 0), 0)
    : null;
  const unrealizedFxPnLCop = allOpenFxKnown
    ? openUsdPositions.reduce((sum, p) => sum + (p.unrealizedFxPnLCop ?? 0), 0)
    : null;
  const realizedFxPnLCop = allRealizedFxKnown
    ? usdPositions.reduce((sum, p) => sum + (p.realizedFxPnLCop ?? 0), 0)
    : null;
  const usdCopFx: UsdCopFxSummary | null =
    usdPositions.length === 0
      ? null
      : {
          currentTrmToCop: usdPositions.find((p) => p.currentTrmToCop != null)?.currentTrmToCop ?? null,
          avgPurchaseTrm: openCostCop != null && openCostUsd > 0 ? openCostCop / openCostUsd : null,
          openCostUsd,
          openCostCop,
          marketValueCop: allOpenValuesKnown
            ? openUsdPositions.reduce((sum, p) => sum + (p.marketValueCop ?? 0), 0)
            : null,
          unrealizedFxPnLCop,
          realizedFxPnLCop,
          totalFxPnLCop:
            unrealizedFxPnLCop != null && realizedFxPnLCop != null
              ? unrealizedFxPnLCop + realizedFxPnLCop
              : null,
          usdPositions: usdPositions.length,
          missingTrmPositions: usdPositions.filter((p) => !p.trmCoverageComplete).length,
        };

  return {
    totalMarketValueBase,
    totalCostBase,
    totalInvestedBase,
    totalUnrealizedBase,
    totalRealizedBase,
    totalDividendsBase,
    totalFeesBase,
    totalCashBase,
    totalDebtBase,
    totalReturnBase,
    totalReturnLocalPerformanceBase,
    totalReturnFxEffectBase,
    totalReturnPct: totalInvestedBase > 0 ? totalReturnBase / totalInvestedBase : null,
    returnByCurrency,
    usdCopFx,
    positionsMissingPrice,
  };
}

export interface CashFlow {
  date: Date;
  amount: number; // negativo = dinero que sale del bolsillo del inversor hacia la cartera
}

/** TIR (XIRR) por Newton-Raphson con respaldo de bisección. Devuelve tasa anualizada o null si no converge. */
export function xirr(cashFlows: CashFlow[], guess = 0.1): number | null {
  const flows = [...cashFlows].sort((a, b) => a.date.getTime() - b.date.getTime());
  if (flows.length < 2) return null;
  if (!flows.some((flow) => flow.amount < 0) || !flows.some((flow) => flow.amount > 0)) return null;
  const t0 = flows[0].date.getTime();
  if (flows.at(-1)!.date.getTime() === t0) return null;
  const years = flows.map((f) => (f.date.getTime() - t0) / (365 * 24 * 3600 * 1000));

  const npv = (rate: number) => flows.reduce((sum, f, i) => sum + f.amount / Math.pow(1 + rate, years[i]), 0);
  const dnpv = (rate: number) =>
    flows.reduce((sum, f, i) => (years[i] === 0 ? sum : sum - (years[i] * f.amount) / Math.pow(1 + rate, years[i] + 1)), 0);

  let rate = guess;
  for (let i = 0; i < 100; i++) {
    const value = npv(rate);
    const deriv = dnpv(rate);
    if (Math.abs(deriv) < 1e-12) break;
    const next = rate - value / deriv;
    if (!Number.isFinite(next) || next <= -0.999999) break;
    if (Math.abs(next - rate) < 1e-7 && Math.abs(npv(next)) < 1e-5) return next;
    rate = next;
  }

  // Respaldo: bisección en un rango amplio.
  let lo = -0.999;
  let hi = 10;
  let fLo = npv(lo);
  const fHi = npv(hi);
  if (Number.isNaN(fLo) || Number.isNaN(fHi) || fLo * fHi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fLo * fMid < 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

/** Patrimonio neto: mercado + efectivo disponible - deuda (margen/saldos negativos). */
export function computeNetWorthBase(
  summary: Pick<PortfolioSummary, "totalMarketValueBase" | "totalCashBase" | "totalDebtBase">,
): number {
  return summary.totalMarketValueBase + summary.totalCashBase - summary.totalDebtBase;
}

/** Totales de una cartera: inversiones, efectivo, deuda y patrimonio neto en una misma moneda. */
export interface NetWorthTotals {
  investments: number;
  cash: number;
  debt: number;
  netWorth: number;
}

export interface CurrencyNetWorth extends NetWorthTotals {
  currencyCode: string;
}

export interface NetWorthByCurrency {
  /** Una cartera por moneda, cada una en su propia moneda (sin convertir). */
  byCurrency: CurrencyNetWorth[];
  /** Todo junto, en dólares y en pesos. null si falta la TRM para convertir. */
  consolidated: { USD: NetWorthTotals | null; COP: NetWorthTotals | null };
  trm: number | null;
}

interface MoneyItem {
  currencyCode: string;
  local: number;
  base: number | null;
}

/** Convierte un importe a USD o COP. COP↔USD usa la TRM; otras monedas pasan por la moneda base. */
function convertToTarget(
  item: MoneyItem,
  target: "USD" | "COP",
  baseCurrency: string,
  trm: number | null,
): number | null {
  const viaTrm = (amount: number, from: string): number | null => {
    if (from === target) return amount;
    if (trm == null || trm <= 0) return null;
    if (from === "USD" && target === "COP") return amount * trm;
    if (from === "COP" && target === "USD") return amount / trm;
    return null;
  };
  if (item.currencyCode === target) return item.local;
  if (item.currencyCode === "USD" || item.currencyCode === "COP") return viaTrm(item.local, item.currencyCode);
  if (item.base == null) return null;
  return viaTrm(item.base, baseCurrency);
}

/**
 * Separa la cartera por moneda (pesos aparte, dólares aparte) y la consolida en USD y en COP.
 * Un saldo de efectivo negativo cuenta como deuda (préstamo de margen).
 */
export function computeNetWorthByCurrency(
  positions: Array<{ currencyCode: string; quantity: number; marketValueLocal: number | null; marketValueBase: number | null }>,
  cashBalances: CashBalance[],
  baseCurrency: string,
  trm: number | null,
): NetWorthByCurrency {
  const buckets = new Map<string, { investments: MoneyItem[]; cash: MoneyItem[]; debt: MoneyItem[] }>();
  const bucket = (ccy: string) => {
    let b = buckets.get(ccy);
    if (!b) {
      b = { investments: [], cash: [], debt: [] };
      buckets.set(ccy, b);
    }
    return b;
  };

  for (const p of positions) {
    if (p.quantity === 0 || p.marketValueLocal == null) continue; // sin precio: no se puede valorar
    bucket(p.currencyCode).investments.push({ currencyCode: p.currencyCode, local: p.marketValueLocal, base: p.marketValueBase });
  }
  for (const c of cashBalances) {
    if (c.balance === 0) continue;
    const item = { currencyCode: c.currencyCode, local: Math.abs(c.balance), base: c.balanceBase != null ? Math.abs(c.balanceBase) : null };
    if (c.balance > 0) bucket(c.currencyCode).cash.push(item);
    else bucket(c.currencyCode).debt.push(item);
  }

  const order = (ccy: string) => (ccy === "COP" ? 0 : ccy === "USD" ? 1 : 2);
  const sumLocal = (items: MoneyItem[]) => items.reduce((s, i) => s + i.local, 0);
  const byCurrency: CurrencyNetWorth[] = [...buckets.entries()]
    .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
    .map(([currencyCode, b]) => {
      const investments = sumLocal(b.investments);
      const cash = sumLocal(b.cash);
      const debt = sumLocal(b.debt);
      return { currencyCode, investments, cash, debt, netWorth: investments + cash - debt };
    });

  const consolidate = (target: "USD" | "COP"): NetWorthTotals | null => {
    const sum = (items: MoneyItem[]) => {
      let total = 0;
      for (const i of items) {
        const v = convertToTarget(i, target, baseCurrency, trm);
        if (v == null) return null;
        total += v;
      }
      return total;
    };
    const all = [...buckets.values()];
    const investments = sum(all.flatMap((b) => b.investments));
    const cash = sum(all.flatMap((b) => b.cash));
    const debt = sum(all.flatMap((b) => b.debt));
    if (investments == null || cash == null || debt == null) return null;
    return { investments, cash, debt, netWorth: investments + cash - debt };
  };

  return { byCurrency, consolidated: { USD: consolidate("USD"), COP: consolidate("COP") }, trm };
}
