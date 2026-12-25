import predictionMarketsHandler from "../server/scout/prediction-markets.js";
import arcPortfolioHandler from "../server/agent/arc-portfolio.js";
import aiControlsHandler from "../server/agent/ai-controls.js";
import lighterSizeHandler from "../server/strategy/lighter-size.js";
import variationalPerpsHandler from "../server/scout/variational-perps.js";
import hyperliquidPerpsHandler from "../server/scout/hyperliquid-perps.js";
import lighterRobinhoodHandler from "../server/scout/lighter-robinhood.js";
import gatewayMeteoraHandler from "../server/scout/gateway-meteora.js";
import solanaFeeHandler from "../server/scout/solana-transaction-fees.js";
import meteoraHistoryHandler from "../server/scout/meteora-history.js";
import liquidityCashflowsHandler from "../server/strategy/liquidity-cashflows.js";
import meteoraComparisonHandler from "../server/scout/meteora-comparison.js";
import researchCapabilitiesHandler from "../server/agent/capabilities.js";
import researchOpenApiHandler from "../server/agent/openapi.js";
import liquidityScenarioHandler from "../server/strategy/liquidity-scenario.js";
import solanaDiscoveryHandler from "../server/scout/solana.js";
import meteoraHandler from "../server/scout/meteora.js";
import meteoraPositionHandler from "../server/scout/meteora-position.js";
import networkWatchHandler from "../server/guardian/network-watch.js";
import scoutDiscoveryHandler from "../server/scout/discovery.js";
import vaultWatchHandler from "../server/guardian/vault-watch.js";
import coinbaseMarketHandler from '../server/coinbase/market.js';
import handler0 from "../server/agent/acknowledge.js";
import handler1 from "../server/agent/run.js";
import handler2 from "../server/agent/status.js";
import handler3 from "../server/alerts/telegram/challenge.js";
import handler4 from "../server/alerts/telegram/link.js";
import handler5 from "../server/alerts/telegram/status.js";
import handler6 from "../server/alerts/telegram/webhook.js";
import handler16 from "../server/alerts/telegram/manage.js";
import handler7 from "../server/app-kits/borrow.js";
import handler8 from "../server/app-kits/earn.js";
import handler9 from "../server/app-kits/onramp.js";
import handler10 from "../server/dex/pools.js";
import handler11 from "../server/dex/quote.js";
import handler12 from "../server/guardian/watch.js";
import handler13 from "../server/health.js";
import handler14 from "../server/interop/observe.js";
import handler15 from "../server/receipt/verify.js";

import loanHealthHandler from "../server/guardian/loan-health.js";

import budgetHandler from "../server/bots/budget.js";
import gatewayHandler from "../server/app-kits/gateway.js";
import vaultExposureHandler from "../server/app-kits/vault-exposure.js";

const routes = new Map([
  ["/api/agent/ai-controls", aiControlsHandler],
  ["/api/agent/arc-portfolio", arcPortfolioHandler],
  ["/api/strategy/lighter-size", lighterSizeHandler],
  ["/api/scout/lighter-robinhood", lighterRobinhoodHandler],
  ["/api/scout/hyperliquid-perps", hyperliquidPerpsHandler],
  ["/api/scout/variational-perps", variationalPerpsHandler],
  ["/api/scout/prediction-markets", predictionMarketsHandler],
  ["/api/scout/gateway-meteora", gatewayMeteoraHandler],
  ["/api/scout/solana-transaction-fees", solanaFeeHandler],
  ["/api/scout/meteora-history", meteoraHistoryHandler],
  ["/api/strategy/liquidity-cashflows", liquidityCashflowsHandler],
  ["/api/scout/meteora-comparison", meteoraComparisonHandler],
  ["/api/agent/capabilities", researchCapabilitiesHandler],
  ["/api/agent/openapi", researchOpenApiHandler],
  ["/api/strategy/liquidity-scenario", liquidityScenarioHandler],
  ["/api/scout/meteora-position", meteoraPositionHandler],
  ["/api/scout/meteora", meteoraHandler],
  ["/api/scout/solana", solanaDiscoveryHandler],
  ["/api/guardian/network-watch", networkWatchHandler],
  ["/api/scout/discovery", scoutDiscoveryHandler],
  ["/api/guardian/vault-watch", vaultWatchHandler],
  ["/api/coinbase/market", coinbaseMarketHandler],
  ["/api/app-kits/gateway", gatewayHandler],
  ["/api/app-kits/vault-exposure", vaultExposureHandler],
  ["/api/bots/budget", budgetHandler],
  ["/api/guardian/loan-health", loanHealthHandler],
  ["/api/agent/acknowledge", handler0],
  ["/api/agent/run", handler1],
  ["/api/agent/status", handler2],
  ["/api/alerts/telegram/challenge", handler3],
  ["/api/alerts/telegram/link", handler4],
  ["/api/alerts/telegram/status", handler5],
  ["/api/alerts/telegram/webhook", handler6],
  ["/api/alerts/telegram/manage", handler16],
  ["/api/app-kits/borrow", handler7],
  ["/api/app-kits/earn", handler8],
  ["/api/app-kits/onramp", handler9],
  ["/api/dex/pools", handler10],
  ["/api/dex/quote", handler11],
  ["/api/guardian/watch", handler12],
  ["/api/health", handler13],
  ["/api/interop/observe", handler14],
  ["/api/receipt/verify", handler15],
]);

export default async function handler(request, response) {
  const url = new URL(request.url, "https://cofferhouse.invalid");
  const rewrittenPath = request.query?.endpoint ?? url.searchParams.get("endpoint");
  const pathname = rewrittenPath ? `/api/${rewrittenPath}` : url.pathname;
  const endpoint = routes.get(pathname);
  if (!endpoint) return response.status(404).json({ error: "Unknown API endpoint" });
  return endpoint(request, response);
}
