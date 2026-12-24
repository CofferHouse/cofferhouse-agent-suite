import { escapeHtml as h } from "../shared/index.js";
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumSignificantDigits: 15 });
const formatFundingPercent = value => value !== null && Number.isFinite(Number(value))
  ? percent.format(Number(value)) : "—";

export function variationalFunding24h(rate, intervalSeconds) {
  if (typeof rate !== "string" || !rate.trim() || !Number.isFinite(Number(rate)) ||
      !Number.isSafeInteger(intervalSeconds) || intervalSeconds <= 0) return null;
  const dailyRate = Number(rate) * (86400 / intervalSeconds);
  return Number.isFinite(dailyRate) ? dailyRate : null;
}

const marketOrders = [
  ["volume", "24h volume (highest first)"],
  ["funding-high", "24h funding (highest first)"],
  ["funding-low", "24h funding (lowest first)"]
];

export function variationalHtml(state) {
  const { observation, order = "volume" } = state;
  const markets = observation?.markets.map(market => ({
    ...market,
    funding24h: variationalFunding24h(market.fundingIntervalRate, market.fundingIntervalSeconds)
  }));
  if (markets && order !== "volume") {
    const descending = order === "funding-high";
    markets.sort((a, b) => {
      if (a.funding24h === null || b.funding24h === null) {
        return Number(a.funding24h === null) - Number(b.funding24h === null);
      }
      return descending ? b.funding24h - a.funding24h : a.funding24h - b.funding24h;
    });
  }
  return `<section class="gateway-panel variational-research" aria-labelledby="variational-title">
    <h3 id="variational-title">Variational Omni</h3>
    <button type="button" class="variational-refresh" ${state.mode === "loading" ? "disabled" : ""}>Refresh Omni perpetual markets</button>
    <p role="status">${state.mode === "loading" ? "Checking Omni…" : state.mode === "error" ? "Omni market data is unavailable." : ""}</p>
    ${observation ? `<p><span>Source</span> Variational Omni API · <span>Observed at</span> <time data-no-translate>${h(observation.observedAt)}</time></p>
    <label>Sort markets <select class="variational-order">${marketOrders.map(([value, label]) =>
      `<option value="${value}" ${order === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
    <div class="vault-exposure-scroll"><table><thead><tr><th>Market</th><th>Mark price</th><th>Funding per interval</th><th>Funding interval (seconds)</th><th>Funding equivalent per 24h</th><th>24h volume (USDC)</th></tr></thead>
    <tbody>${markets.map(m => `<tr data-no-translate><th scope="row">${h(m.symbol)}</th><td>${h(m.markPrice)}</td><td>${h(formatFundingPercent(m.fundingIntervalRate))}</td><td>${h(m.fundingIntervalSeconds ?? "—")}</td><td>${h(formatFundingPercent(m.funding24h))}</td><td>${h(m.volume24hUsdc)}</td></tr>`).join("")}</tbody></table></div><p>The 24h equivalent assumes the last published funding rate stays constant.</p>` : ""}
  </section>`;
}

export function mountVariational(panel, state, { fetcher, redraw }) {
  panel.querySelector(".variational-order")?.addEventListener("change", event => {
    state.order = event.currentTarget.value;
    redraw();
    panel.ownerDocument.querySelector(".variational-order")?.focus();
  });
  panel.querySelector(".variational-refresh").addEventListener("click", async () => {
    if (state.mode === "loading") return;
    Object.assign(state, { mode: "loading", observation: null });
    redraw();
    try {
      const response = await fetcher("/api/scout/variational-perps", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      const body = await response.json();
      const observation = body?.observation;
      if (!response.ok || body?.ok !== true || observation?.venue !== "Variational Omni" ||
          observation.marketType !== "perpetual" || !Number.isFinite(Date.parse(observation.observedAt)) ||
          !Array.isArray(observation.markets) || !observation.markets.length || observation.markets.length > 10 ||
          !observation.markets.every(m => m && typeof m.symbol === "string")) throw new Error("Invalid Omni snapshot");
      Object.assign(state, { mode: "ready", observation });
    } catch {
      state.mode = "error";
    }
    redraw();
  });
}
