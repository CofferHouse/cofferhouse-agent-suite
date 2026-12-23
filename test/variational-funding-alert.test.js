import test from "node:test";
import assert from "node:assert/strict";
import { createVariationalFundingAlert } from "../server/guardian/variational-funding.js";
import { telegramSubscriptionWantsAlert } from "../packages/agent-modules/telegram-link.js";

test("Omni funding alerts compare signed rates across intervals and require opt-in", () => {
  const observedAt = "2026-12-23T03:17:00.000Z";
  const market = (symbol, fundingIntervalRate, fundingIntervalSeconds) => ({ symbol, fundingIntervalRate, fundingIntervalSeconds });
  const quiet = market("BELOW", "0.0001", 28800);
  const missing = market("MISSING", null, 3600);
  const markets = [quiet, missing, market("HOUR", "0.00005", 3600), market("EIGHT-HOUR", "-0.001", 28800)];
  const alert = createVariationalFundingAlert({ observedAt, markets });
  assert.match(alert.message, /EIGHT-HOUR: -0.1% \/ 28800s · -0.3% \/ 24h equivalent/);
  assert.match(alert.message, /HOUR: \+0.005% \/ 3600s · \+0.12% \/ 24h equivalent/);
  assert.doesNotMatch(alert.message, /BELOW|MISSING/);
  assert.equal(createVariationalFundingAlert({ observedAt, markets: [quiet, missing] }), null);
  assert.equal(alert.fingerprint, createVariationalFundingAlert({ observedAt: "2026-12-23T23:00:00.000Z", markets }).fingerprint);

  const subscription = { schema: "cofferhouse.telegram.subscription.v1", active: true, chatId: "123" };
  assert.equal(telegramSubscriptionWantsAlert(subscription, alert), false);
  assert.equal(telegramSubscriptionWantsAlert({ ...subscription, preferences: { variationalFunding: true } }, alert), true);
});
