import test from "node:test";
import assert from "node:assert/strict";
import { variationalHtml } from "../packages/agent-modules/variational-view.js";
import { normalizeVariationalPerps } from "../server/scout/variational-perps.js";

test("Omni research preserves interval funding, distinguishes missing rates and excludes swaps", () => {
  const btc = { ticker: "BTC-PERP", contract_type: "perpetual", mark_price: "100", volume_24h: "900",
    funding: { interval_seconds: 14400, last: { annualized_rate: "0.1095", interval_rate: "0.000050" } } };
  const result = normalizeVariationalPerps({ listings: [
    { ...btc, ticker: "ETH-PERP", funding: null, volume_24h: "20" },
    { ...btc, ticker: "XAU-SWAP", contract_type: "swap", volume_24h: "9999" },
    btc
  ] }, "2026-12-23T00:00:00Z");
  assert.deepEqual(result.markets.map(m => [m.symbol, m.fundingIntervalRate, m.fundingIntervalSeconds]), [
    ["BTC-PERP", "0.000050", 14400], ["ETH-PERP", null, null]
  ]);
  assert.throws(() => normalizeVariationalPerps({ listings: [] }, "2026-12-23T00:00:00Z"));
});

test("Scout shows signed 24h funding equivalents and preserves missing rates", () => {
  const row = { symbol: "BTC", markPrice: "100", volume24hUsdc: "50", fundingIntervalSeconds: 3600 };
  const markets = [
    { ...row, fundingIntervalRate: "-0.00005" },
    { ...row, symbol: "ETH", fundingIntervalRate: null },
    { ...row, symbol: "SOL", fundingIntervalRate: "0" }
  ];
  const html = variationalHtml({ mode: "ready", observation: { markets } });
  assert.match(html, /Funding equivalent per 24h/);
  assert.match(html, /-0\.12%/);
  assert.match(html, /ETH<\/th><td>100<\/td><td>—<\/td><td>3600<\/td><td>—/);
  assert.match(html, /SOL<\/th><td>100<\/td><td>0%<\/td><td>3600<\/td><td>0%/);
});

test("Scout sorts daily funding in both directions with missing rates last", () => {
  const row = { markPrice: "100", volume24hUsdc: "50", fundingIntervalSeconds: 3600 };
  const observation = { markets: [
    { ...row, symbol: "MISSING", fundingIntervalRate: null },
    { ...row, symbol: "NEGATIVE", fundingIntervalRate: "-0.00005" },
    { ...row, symbol: "POSITIVE", fundingIntervalRate: "0.00005" },
    { ...row, symbol: "ZERO", fundingIntervalRate: "0" }
  ] };
  const symbols = order => [...variationalHtml({ observation, order }).matchAll(/scope="row">([^<]+)/g)].map(match => match[1]);
  assert.deepEqual(symbols(undefined), ["MISSING", "NEGATIVE", "POSITIVE", "ZERO"]);
  assert.deepEqual(symbols("funding-high"), ["POSITIVE", "ZERO", "NEGATIVE", "MISSING"]);
  assert.deepEqual(symbols("funding-low"), ["NEGATIVE", "ZERO", "POSITIVE", "MISSING"]);
});
