import assert from "node:assert/strict";
import test from "node:test";
import { createHyperliquidPerpsHandler, normalizeHyperliquidPerps } from "../server/scout/hyperliquid-perps.js";

const context = { markPx: "501.10", funding: "-0.0000125", openInterest: "232.40", dayNtlVlm: "42.1" };
const snapshot = [{ universe: [{ name: "BTC" }, { name: "ETH" }, { name: "OLD", isDelisted: true }] },
  [context, { ...context, dayNtlVlm: "100.20" }, context]];
const time = "2026-12-21T00:00:00.000Z";

test("Hyperliquid snapshot preserves decimal strings and ranks only active markets by volume", () => {
  const result = normalizeHyperliquidPerps(snapshot, time);
  assert.deepEqual(result.markets.map(market => market.symbol), ["ETH", "BTC"]);
  assert.equal(result.markets[0].fundingRate, "-0.0000125");
  assert.equal(result.markets[0].openInterestBaseUnits, "232.40");
  assert.equal(result.observedAt, time);
  assert.throws(() => normalizeHyperliquidPerps([snapshot[0], [context]], time));
});

test("Scout uses the fixed read-only Hyperliquid request and rejects mutation methods", async () => {
  let calls = 0;
  const handler = createHyperliquidPerpsHandler({
    now: () => new Date(time),
    fetcher: async (url, options) => {
      calls++;
      assert.equal(url, "https://api.hyperliquid.xyz/info");
      assert.deepEqual(JSON.parse(options.body), { type: "metaAndAssetCtxs" });
      return { ok: true, json: async () => snapshot };
    }
  });
  const response = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ method: "GET" }, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.observation.marketCount, 2);
  await handler({ method: "POST" }, response);
  assert.equal(response.code, 405);
  assert.equal(calls, 1);
});
