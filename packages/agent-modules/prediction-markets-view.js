import { escapeHtml as h } from "../shared/index.js";

const topics = [["fed", "Federal Reserve"], ["inflation", "Inflation"], ["bitcoin", "Bitcoin"], ["ethereum", "Ethereum"]];
const price = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });

const changeFormat = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
const formatChange = value => Number.isFinite(value) ? `${changeFormat.format(value * 100)} pp` : "—";

export function predictionMarketsHtml({ mode, topic, observation }) {
  return `<section class="gateway-panel" aria-labelledby="prediction-markets-title">
    <h3 id="prediction-markets-title">Polymarket · Prediction markets</h3>
    <form class="prediction-markets-form public-venue-form">
      <label>Topic <select name="topic">${topics.map(([id, label]) => `<option value="${id}" ${topic === id ? "selected" : ""}>${label}</option>`).join("")}</select></label>
      <button type="submit" ${mode === "loading" ? "disabled" : ""}>Read prediction markets</button>
    </form>
    <p role="status">${mode === "loading" ? "Reading Polymarket…" : mode === "error" ? "Polymarket data is unavailable." : ""}</p>
    ${observation ? `<p>Observed at <time datetime="${h(observation.observedAt)}">${h(observation.observedAt)}</time></p>
      ${observation.markets.length ? `<div class="vault-exposure-scroll"><table>
        <thead><tr><th scope="col">Market and rules</th><th scope="col">Yes price</th><th scope="col">No price</th><th scope="col">24h price change</th><th scope="col">End date (UTC)</th></tr></thead>
        <tbody>${observation.markets.map(market => `<tr>
          <th scope="row"><a href="https://polymarket.com/event/${encodeURIComponent(market.eventSlug)}" target="_blank" rel="noopener noreferrer">${h(market.question)}</a></th>
          <td>${price.format(market.yesPrice)}</td><td>${price.format(market.noPrice)}</td><td>${formatChange(market.priceChange24h)}</td><td>${h(market.endAt)}</td>
        </tr>`).join("")}</tbody></table></div>
        <p>Polymarket reports the 24h price change. Missing changes appear as —.</p>` : "<p>No open binary markets found in this sample.</p>"}` : ""}
  </section>`;
}

export function mountPredictionMarkets(panel, state, { fetcher, redraw }) {
  panel.querySelector(".prediction-markets-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (state.mode === "loading") return;
    const topic = new FormData(event.currentTarget).get("topic");
    Object.assign(state, { topic, mode: "loading", observation: null });
    redraw();
    try {
      const response = await fetcher("/api/scout/prediction-markets?" + new URLSearchParams({ topic }), {
        cache: "no-store", signal: AbortSignal.timeout(15000)
      });
      const body = await response.json();
      const observation = body?.observation;
      if (!response.ok || body?.ok !== true || observation?.source !== "Polymarket" ||
          observation.topic !== topic || !Array.isArray(observation.markets)) throw new Error("Invalid Polymarket snapshot");
      Object.assign(state, { mode: "ready", observation });
    } catch {
      state.mode = "error";
    }
    redraw();
  });
}
