const endpoint = "https://api.hyperliquid.xyz/info";
const sampleLimit = 10;
const decimal = /^-?\d+(?:\.\d+)?$/;

export function normalizeHyperliquidPerps(payload, observedAt, limit = sampleLimit) {
  const [metadata, contexts] = Array.isArray(payload) ? payload : [];
  const universe = metadata?.universe;
  if (!Array.isArray(universe) || !Array.isArray(contexts) || universe.length !== contexts.length || !universe.length) {
    throw new Error("Invalid Hyperliquid perpetual market snapshot");
  }

  const markets = [];
  const seen = new Set();
  for (const [index, market] of universe.entries()) {
    if (market?.isDelisted === true) continue;
    const context = contexts[index];
    const values = [context?.markPx, context?.funding, context?.openInterest, context?.dayNtlVlm];
    if (typeof market?.name !== "string" || !market.name.trim() || market.name.length > 64 ||
        seen.has(market.name) || !values.every(value => typeof value === "string" &&
          value.length <= 64 && decimal.test(value) && Number.isFinite(Number(value))) ||
        Number(values[0]) <= 0 || Number(values[2]) < 0 || Number(values[3]) < 0) continue;

    seen.add(market.name);
    markets.push({
      symbol: market.name,
      markPrice: context.markPx,
      fundingRate: context.funding,
      openInterestBaseUnits: context.openInterest,
      volume24hNotional: context.dayNtlVlm
    });
  }

  markets.sort((a, b) => Number(b.volume24hNotional) - Number(a.volume24hNotional));
  return {
    source: "Hyperliquid Info API",
    venue: "Hyperliquid",
    marketType: "perpetual",
    scope: "default perpetual DEX",
    observedAt,
    marketCount: markets.length,
    markets: markets.slice(0, limit)
  };
}

async function fetchPerpetualSnapshot(fetcher, now, limit) {
  const upstream = await fetcher(endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    signal: AbortSignal.timeout(10000)
  });
  if (!upstream.ok) throw new Error("Hyperliquid Info API unavailable");
  return normalizeHyperliquidPerps(await upstream.json(), now().toISOString(), limit);
}

export function hyperliquidWatchIdentity(symbol) {
  if (typeof symbol !== "string" || !/^[A-Za-z0-9@._+-]{1,64}$/.test(symbol)) throw new Error("Invalid Hyperliquid market symbol");
  return `hyperliquid:default:perpetual:${symbol}`;
}

export async function fetchHyperliquidPerpetual(symbol, { fetcher = globalThis.fetch, now = () => new Date() } = {}) {
  const id = hyperliquidWatchIdentity(symbol);
  const observation = await fetchPerpetualSnapshot(fetcher, now, Infinity);
  const market = observation.markets.find(candidate => candidate.symbol === symbol);
  if (!market) throw new Error("Hyperliquid market unavailable");
  return { ...market, id, venue: observation.venue, observedAt: observation.observedAt };
}

export function createHyperliquidPerpsHandler({ fetcher = globalThis.fetch, now = () => new Date() } = {}) {
  return async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    if (request.method !== "GET") return response.status(405).json({ ok: false, error: "Method not allowed" });

    try {
      const observation = await fetchPerpetualSnapshot(fetcher, now, sampleLimit);
      if (!observation.marketCount) throw new Error("Hyperliquid returned no valid perpetual markets");
      return response.status(200).json({ ok: true, observation });
    } catch {
      return response.status(502).json({ ok: false, error: "Hyperliquid perpetual market data unavailable" });
    }
  };
}

export default createHyperliquidPerpsHandler();
