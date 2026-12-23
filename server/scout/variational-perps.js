const endpoint = "https://omni-client-api.prod.ap-northeast-1.variational.io/metadata/v2/stats";
const decimal = /^-?\d+(?:\.\d+)?$/;

function rate(value) {
  return typeof value === "string" && value.length <= 64 && decimal.test(value) && Number.isFinite(Number(value)) ? value : null;
}

export function normalizeVariationalPerps(payload, observedAt) {
  if (!Array.isArray(payload?.listings)) throw new Error("Invalid Omni market snapshot");
  const markets = [];
  const seen = new Set();
  for (const row of payload.listings) {
    if (row?.contract_type !== "perpetual" || typeof row.ticker !== "string" ||
        !/^[A-Za-z0-9._-]{1,64}$/.test(row.ticker) || seen.has(row.ticker)) continue;
    const markPrice = rate(row.mark_price);
    const volume24hUsdc = rate(row.volume_24h);
    if (markPrice === null || Number(markPrice) <= 0 || volume24hUsdc === null || Number(volume24hUsdc) < 0) continue;
    seen.add(row.ticker);
    const interval = row.funding?.interval_seconds;
    const fundingIntervalSeconds = Number.isSafeInteger(interval) && interval > 0 ? interval : null;
    markets.push({
      symbol: row.ticker, markPrice, volume24hUsdc, fundingIntervalSeconds,
      fundingIntervalRate: fundingIntervalSeconds === null ? null : rate(row.funding?.last?.interval_rate)
    });
  }
  markets.sort((a, b) => Number(b.volume24hUsdc) - Number(a.volume24hUsdc));
  if (!markets.length) throw new Error("No valid Omni perpetual markets");
  return { venue: "Variational Omni", marketType: "perpetual", observedAt, marketCount: markets.length, markets: markets.slice(0, 10) };
}

export async function fetchVariationalPerps({ fetcher = globalThis.fetch, now = () => new Date() } = {}) {
  const upstream = await fetcher(endpoint, { redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!upstream.ok) throw new Error("Omni API unavailable");
  const payload = await upstream.json();
  return normalizeVariationalPerps(payload, now().toISOString());
}

export function createVariationalPerpsHandler({ fetcher = globalThis.fetch, now = () => new Date() } = {}) {
  return async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    if (request.method !== "GET") return response.status(405).json({ ok: false, error: "Method not allowed" });
    try {
      const observation = await fetchVariationalPerps({ fetcher, now });
      return response.status(200).json({ ok: true, observation });
    } catch {
      return response.status(502).json({ ok: false, error: "Variational Omni market data unavailable" });
    }
  };
}
export default createVariationalPerpsHandler();
