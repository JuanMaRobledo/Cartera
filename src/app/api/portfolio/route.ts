import { NextResponse } from "next/server";
import {
  getAssetsMap,
  getBaseCurrency,
  getLatestFxRates,
  getLatestQuotes,
  getLatestTrm,
  getRawTransactions,
} from "@/lib/data";
import { computeCashBalances, computePortfolioSummary, computePositions } from "@/lib/portfolio";
import { computeAccountFunding, isUsdFundedAccount, sumAccountFunding } from "@/lib/funding";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const accountIds = (searchParams.get("accountIds") ?? searchParams.get("accountId") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const [baseCurrency, transactions, assets, quotes, fxRates, latestTrm] = await Promise.all([
    getBaseCurrency(),
    getRawTransactions(accountIds),
    getAssetsMap(),
    getLatestQuotes(),
    getLatestFxRates(),
    getLatestTrm(),
  ]);

  const positions = computePositions(transactions, assets, quotes, fxRates, latestTrm?.value ?? null);
  const cashBalances = computeCashBalances(transactions, fxRates);
  const summary = computePortfolioSummary(positions, cashBalances);

  // Cuentas fondeadas en dólares: lo aportado, el margen y el efecto cambiario por cuenta.
  const byAccount = new Map<string, typeof transactions>();
  for (const tx of transactions) {
    const list = byAccount.get(tx.accountId) ?? [];
    list.push(tx);
    byAccount.set(tx.accountId, list);
  }
  const currentTrm = latestTrm?.value ?? null;
  const fundingAccounts = [...byAccount.entries()]
    .filter(([, txs]) => isUsdFundedAccount(txs))
    .map(([accountId, txs]) => {
      const accountPositions = computePositions(txs, assets, quotes, fxRates, currentTrm);
      const investmentsUsd = accountPositions
        .filter((p) => p.currencyCode === "USD" && p.quantity !== 0)
        .reduce((sum, p) => sum + (p.marketValueLocal ?? 0), 0);
      return computeAccountFunding(accountId, txs, investmentsUsd, currentTrm);
    });
  const usdFunding =
    fundingAccounts.length > 0
      ? { accounts: fundingAccounts, totals: sumAccountFunding(fundingAccounts, currentTrm) }
      : null;

  return NextResponse.json({
    baseCurrency,
    currentTrmToCop: latestTrm?.value ?? null,
    positions,
    cashBalances,
    summary,
    usdFunding,
  });
}
