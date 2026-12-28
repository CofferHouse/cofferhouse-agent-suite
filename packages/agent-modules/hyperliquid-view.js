import { escapeHtml as h } from "../shared/index.js";
import { formatFundingPercent, guardianWatchControls, mountScoutNetworkWatches } from "./scout-discovery-view.js";

function watchForm(symbol) {
  return `<details><summary>Watch with Guardian</summary>
    <form class="scout-network-watch" data-hyperliquid-symbol="${h(symbol)}" method="post">
      <label>Maximum absolute funding (%) <input name="funding" type="number" min="0" step="any" required></label>
      <label>Minimum open interest (base units) <input name="openInterest" type="number" min="0" step="any" required></label>
      ${guardianWatchControls()}
    </form>
  </details>`;
}

export function hyperliquidHtml(state) {
  const { mode, observation } = state;
  return `<section class="gateway-panel hyperliquid-research" aria-labelledby="hyperliquid-research-title">
    <h3 id="hyperliquid-research-title">Hyperliquid · Perpetual markets</h3>
    <p>Top 10 markets by 24h volume on the default perpetual venue.</p>
    <button class="hyperliquid-refresh" type="button" ${mode === "loading" ? "disabled" : ""}>Refresh Hyperliquid markets</button>
    <p role="status">${mode === "loading" ? "Checking Hyperliquid…" : mode === "error" ? "Hyperliquid market data is unavailable." : ""}</p>
    ${observation ? `<p><span>Source</span> Hyperliquid Info API · <span>Observed at</span> <time datetime="${h(observation.observedAt)}" data-no-translate>${h(observation.observedAt)}</time></p>
    <div class="vault-exposure-scroll">
      <table><thead><tr><th>Market</th><th>Mark price</th><th>Funding rate (%)</th><th>Open interest (base units)</th><th>24h notional volume</th><th>Guardian</th></tr></thead>
      <tbody>${observation.markets.map(market => `<tr><th scope="row" data-no-translate>${h(market.symbol)}</th><td data-no-translate>${h(market.markPrice)}</td><td data-no-translate>${h(formatFundingPercent(market.fundingRate))}</td><td data-no-translate>${h(market.openInterestBaseUnits)}</td><td data-no-translate>${h(market.volume24hNotional)}</td><td>${watchForm(market.symbol)}</td></tr>`).join("")}</tbody></table>
    </div>` : ""}
  </section>`;
}

export function mountHyperliquid(panel, state, { fetcher, redraw }) {
  mountScoutNetworkWatches(panel.querySelector(".hyperliquid-research"), fetcher);
  panel.querySelector(".hyperliquid-refresh").addEventListener("click", async () => {
    if (state.mode === "loading") return;
    Object.assign(state, { mode: "loading", observation: null });
    redraw();
    try {
      const response = await fetcher("/api/scout/hyperliquid-perps", {
        cache: "no-store", signal: AbortSignal.timeout(15000)
      });
      const payload = await response.json();
      const observation = payload?.observation;
      if (!response.ok || payload?.ok !== true || observation?.venue !== "Hyperliquid" ||
          observation.marketType !== "perpetual" || !Number.isFinite(Date.parse(observation.observedAt)) ||
          !Array.isArray(observation.markets) || !observation.markets.length || observation.markets.length > 10 ||
          !observation.markets.every(market => market &&
            [market.symbol, market.markPrice, market.fundingRate, market.openInterestBaseUnits, market.volume24hNotional]
              .every(value => typeof value === "string"))) throw new Error("Invalid Hyperliquid snapshot");
      Object.assign(state, { mode: "ready", observation });
    } catch {
      state.mode = "error";
    }
    redraw();
  });
}
