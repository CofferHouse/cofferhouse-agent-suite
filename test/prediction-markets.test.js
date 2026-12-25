import test from "node:test";
import assert from "node:assert/strict";
import { normalizePredictionMarkets } from "../server/scout/prediction-markets.js";

test("Polymarket snapshots preserve outcome labels and exclude unavailable contracts", () => {
  const observedAt = "2026-12-25T00:00:00Z";
  const market = {
    id: "1", active: true, closed: false, question: "Fed rate cut?",
    outcomes: '["No","Yes"]', outcomePrices: '["0.65","0.35"]',
    endDate: "2027-01-28T04:59:00Z", volume24hr: 100
  };
  const result = normalizePredictionMarkets([{ slug: "fed-decision", markets: [
    market, { ...market, id: "2", closed: true },
    { ...market, id: "3", outcomePrices: '[null,"0.35"]' },
    { ...market, id: "4", endDate: "2026-12-24T00:00:00Z" }
  ] }], observedAt);
  assert.equal(result.length, 1);
  assert.deepEqual([result[0].yesPrice, result[0].noPrice], [0.35, 0.65]);
});
