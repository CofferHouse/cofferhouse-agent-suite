const endpoint = "https://gamma-api.polymarket.com/events";
const topics = new Set(["fed", "inflation", "bitcoin", "ethereum"]);

function readArray(value) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readPrice(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(\.\d+)?$/.test(value))) return null;
  const price = Number(value);
  return price >= 0 && price <= 1 ? price : null;
}

export function normalizePredictionMarkets(events, observedAt) {
  if (!Array.isArray(events)) throw new Error("Invalid Polymarket event feed");
  const markets = new Map();
  for (const event of events) {
    if (!/^[a-z0-9-]{1,240}$/.test(event?.slug ?? "") || !Array.isArray(event.markets)) continue;
    for (const market of event.markets) {
      if (market?.active !== true || market.closed !== false || market.archived ||
          typeof market.id !== "string" || markets.has(market.id) ||
          typeof market.question !== "string" || !market.question.trim()) continue;
      const labels = readArray(market.outcomes);
      const prices = readArray(market.outcomePrices).map(readPrice);
      const yes = labels.indexOf("Yes");
      const no = labels.indexOf("No");
      if (labels.length !== 2 || prices.length !== 2 || yes < 0 || no < 0 || prices.some(price => price === null)) continue;
      const end = Date.parse(market.endDate);
      if (!Number.isFinite(end) || end <= Date.parse(observedAt)) continue;
      const volume = Number(market.volume24hr);
      const change = market.oneDayPriceChange;
      markets.set(market.id, {
        question: market.question, eventSlug: event.slug,
        yesPrice: prices[yes], noPrice: prices[no], endAt: new Date(end).toISOString(),
        priceChange24h: Number.isFinite(change) && Math.abs(change) <= 1 ? change : null,
        volume24h: Number.isFinite(volume) && volume >= 0 ? volume : 0
      });
    }
  }
  return [...markets.values()].sort((a, b) => b.volume24h - a.volume24h).slice(0, 10);
}

export function createPredictionMarketsHandler({ fetcher = globalThis.fetch, now = () => new Date() } = {}) {
  return async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    if (request.method !== "GET") return response.status(405).json({ ok: false, error: "Method not allowed" });
    const topic = request.query?.topic ?? "fed";
    if (!topics.has(topic)) return response.status(400).json({ ok: false, error: "Unknown topic" });
    try {
      const query = new URLSearchParams({ tag_slug: topic, active: "true", closed: "false", limit: "20", order: "volume24hr", ascending: "false" });
      const upstream = await fetcher(`${endpoint}?${query}`, { redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!upstream.ok) throw new Error("Polymarket unavailable");
      const events = await upstream.json();
      const observedAt = now().toISOString();
      const markets = normalizePredictionMarkets(events, observedAt);
      return response.status(200).json({ ok: true, observation: { source: "Polymarket", topic, observedAt, markets } });
    } catch {
      return response.status(502).json({ ok: false, error: "Polymarket market data unavailable" });
    }
  };
}

export default createPredictionMarketsHandler();
