import { telegramConfigured } from "../_notify.js";
import { deliverSubscriberAlert, loadTelegramSubscriptions } from "../_subscriber-alerts.js";
import { fetchVariationalPerps } from "../scout/variational-perps.js";

const secondsPerDay = 86400;
const threshold = 0.001;
const formatPercent = new Intl.NumberFormat("en-US", {
  style: "percent", maximumSignificantDigits: 6, signDisplay: "exceptZero"
});

export function createVariationalFundingAlert(observation) {
  const matches = observation.markets.flatMap(({ symbol, fundingIntervalSeconds, fundingIntervalRate }) => {
    if (fundingIntervalRate === null || fundingIntervalSeconds === null) return [];
    const intervalRate = Number(fundingIntervalRate);
    const dailyRate = intervalRate * secondsPerDay / fundingIntervalSeconds;
    return Math.abs(dailyRate) >= threshold ? [{ symbol, fundingIntervalSeconds, intervalRate, dailyRate }] : [];
  }).sort((a, b) => Math.abs(b.dailyRate) - Math.abs(a.dailyRate));
  if (!matches.length) return null;

  return {
    schema: "cofferhouse.guardian.variational-funding.v1",
    fingerprint: `variational-funding-${observation.observedAt.slice(0, 10)}`,
    createdAt: observation.observedAt,
    severity: "REVIEW",
    title: "Guardian · Variational Omni funding",
    message: [
      "Top 10 perpetuals by 24h volume · threshold ±0.10% per 24h",
      ...matches.map(({ symbol, fundingIntervalSeconds, intervalRate, dailyRate }) =>
        `${symbol}: ${formatPercent.format(intervalRate)} / ${fundingIntervalSeconds}s · ${formatPercent.format(dailyRate)} / 24h equivalent`),
      "24h equivalent extrapolates the last published interval rate.",
      `Observed: ${observation.observedAt}`
    ].join("\n"),
    policyVersion: "variational-funding-v1"
  };
}

export async function runVariationalFundingWatch() {
  if (!telegramConfigured()) return { status: "telegram-not-configured" };
  const subscriptions = await loadTelegramSubscriptions();
  if (!subscriptions.some(subscription => subscription.preferences?.variationalFunding === true)) {
    return { status: "no-opted-in-subscribers" };
  }

  const observation = await fetchVariationalPerps();
  const alert = createVariationalFundingAlert(observation);
  if (!alert) return { status: "below-threshold", observedAt: observation.observedAt };
  const { delivered, failed } = await deliverSubscriberAlert(alert);
  return { status: failed ? "delivery-incomplete" : "checked", observedAt: observation.observedAt, delivered, failed };
}
