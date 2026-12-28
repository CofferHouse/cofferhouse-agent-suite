import { escapeHtml as h } from "../shared/index.js";
import { downloadScoutReceipt, verifyReceiptDocument } from "../evidence/index.js";
import { discoveryNetworks } from "../arc-data/morpho-discovery.js";

const labels = { FOUND: "Markets found", NO_MATCH: "No match in the scanned markets", UNAVAILABLE: "Data source unavailable" };
const watchStatus = {
  "REVIEW": "Requires review",
  "WITHIN_LIMITS": "Within configured limits",
  "UNAVAILABLE": "Source unavailable",
  "INCOMPLETE": "Incomplete reading"
};
const watchReason = {
  FUNDING_ABOVE_MAXIMUM: "Absolute funding rate above maximum",
  OPEN_INTEREST_BELOW_MINIMUM: "Open interest below minimum",
  "POOL_TVL_BELOW_MINIMUM": "Pool TVL below minimum",
  "POOL_VOLUME_BELOW_MINIMUM": "Pool volume below minimum",
  "POOL_BLACKLISTED_BY_PROVIDER": "Pool flagged by provider",
  "POOL_TOKEN_IDENTITY_CHANGED": "Pool tokens changed",
  "LIQUIDITY_BELOW_MINIMUM": "Liquidity below minimum",
  "UTILIZATION_ABOVE_MAXIMUM": "Utilization above maximum",
  "LISTING_REQUIRES_REVIEW": "Market listing requires review",
  "ASSET_IDENTITY_CHANGED": "Market assets changed"
};
const number = (value, suffix = "") => Number.isFinite(value) ? value.toLocaleString(undefined, {maximumFractionDigits: 2}) + suffix : "—";

export function formatFundingPercent(value) {
  const rate = value == null || value === "" ? NaN : Number(value);
  return Number.isFinite(rate)
    ? new Intl.NumberFormat("en-US", { style: "percent", maximumSignificantDigits: 15 }).format(rate)
    : "—";
}

function networkWatchForm(network, market) {
  if (!/^0x[0-9a-f]{64}$/i.test(market.marketId ?? "") || market.chainId !== network.id ||
      !Number.isFinite(market.liquidityUsd) || !Number.isFinite(market.utilizationPct)) return "";
  return `<form class="scout-network-watch" data-chain="${h(network.id)}" data-market="${h(market.marketId)}">
    <label>Minimum liquidity (USD) <input name="liquidity" type="number" required min="0" step="any"></label>
    <label>Maximum utilization (%) <input name="utilization" type="number" required min="0" max="100" step="any"></label>
    ${guardianWatchControls()}
  </form>`;
}

export function guardianWatchControls() {
  return `<label>Operator token <input name="operatorToken" type="password" autocomplete="off" required></label>
    <label><input name="approveBaseline" type="checkbox" required> Approve Guardian to capture a monitoring baseline</label>
    <button type="submit">Register Guardian watch</button>
    <p role="status"></p>`;
}

export function mountScoutNetworkWatches(root, fetcher = globalThis.fetch) {
  const listForm = root.querySelector(".scout-watch-list");
  const filter = listForm?.querySelector(".scout-watch-filter");
  const applyWatchFilter = () => {
    for (const item of listForm.querySelectorAll("ul > li")) {
      item.hidden = filter.value === "attention" && !["REVIEW", "INCOMPLETE", "UNAVAILABLE"].includes(item.dataset.watchStatus);
    }
    const empty = listForm.querySelector(".scout-watch-filter-empty");
    const items = listForm.querySelectorAll("ul > li");
    empty.hidden = !items.length || [...items].some(item => !item.hidden);
  };
  filter?.addEventListener("change", applyWatchFilter);
  listForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const button = listForm.querySelector("button");
    const status = listForm.querySelector('[role="status"]');
    const output = listForm.querySelector("ul");
    if (button.disabled) return;
    const tokenField = listForm.elements.namedItem("operatorToken");
    const token = tokenField.value.trim();
    tokenField.value = "";
    output.replaceChildren();
    applyWatchFilter();
    if (!token) {
      status.textContent = "Enter the operator token.";
      return;
    }
    button.disabled = true;
    status.textContent = "Loading Guardian watches…";
    try {
      const response = await fetcher("/api/guardian/network-watch", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(15000)
      });
      const result = await response.json();
      if (!response.ok || result?.ok !== true || !Array.isArray(result.watches)) throw Error("Watch list unavailable");
      status.textContent = result.watches.length ? "" : "No Guardian watches registered.";
      for (const watch of result.watches) {
        const item = output.ownerDocument.createElement("li");
        const network = watch.kind === "hyperliquid" ? "Hyperliquid" : watch.kind === "meteora" ? "Solana" : discoveryNetworks.find(entry => entry.id === watch.chainId)?.name ?? "Unknown network";
        const latest = watch.latest;
        item.dataset.watchStatus = latest?.status ?? "";
        item.append(`${network} · ${watch.id} · `, latest ? watchStatus[latest.status] ?? "Unknown review status" : "Awaiting first review");
        if (latest?.generatedAt) item.append(` · ${latest.generatedAt}`);
        for (const reason of latest?.reasons ?? []) item.append(" · ", watchReason[reason] ?? "Review reason unavailable");
        const limits = watch.limits ?? {};
        const observed = watch.latest?.current;
        const baseline = watch.baseline;
        const metrics = watch.kind === "hyperliquid"
          ? [["Absolute funding rate (%)", formatFundingPercent(observed?.fundingRate?.replace(/^-/, "")), formatFundingPercent(baseline?.fundingRate?.replace(/^-/, "")), formatFundingPercent(limits.maxAbsFundingRate), "", "Maximum"],
            ["Open interest (base units)", observed?.openInterestBaseUnits, baseline?.openInterestBaseUnits, limits.minOpenInterestBaseUnits, "", "Minimum"]]
          : watch.kind === "meteora"
          ? [["TVL", observed?.tvlUsd, baseline?.tvlUsd, limits.minTvlUsd, " USD", "Minimum"],
            ["24h volume", observed?.volume24hUsd, baseline?.volume24hUsd, limits.minVolume24hUsd, " USD", "Minimum"]]
          : [["Available liquidity", observed?.liquidityUsd, baseline?.liquidityUsd, limits.minLiquidityUsd, " USD", "Minimum"],
            ["Utilization", observed?.utilizationPct, baseline?.utilizationPct, limits.maxUtilizationPct, "%", "Maximum"]];
        const readings = output.ownerDocument.createElement("dl");
        for (const [label, value, initial, limit, unit, bound] of metrics) {
          const term = output.ownerDocument.createElement("dt");
          const detail = output.ownerDocument.createElement("dd");
          term.textContent = label;
          const format = unit ? amount => number(amount, unit) : amount => amount == null ? "—" : String(amount);
          detail.append("Observed", `: ${format(value)} · `, bound, `: ${format(limit)} · `, "Initial reading", `: ${format(initial)}`);
          readings.append(term, detail);
        }
        item.append(readings);
        if (latest?.schema === "cofferhouse.guardian.network-watch-receipt.v1" &&
            latest.target === watch.id && verifyReceiptDocument(latest).valid) {
          const download = output.ownerDocument.createElement("button");
          download.type = "button";
          download.textContent = "Download Guardian review receipt";
          download.addEventListener("click", () => downloadScoutReceipt(latest));
          item.append(download);
        }
        output.append(item);
      }
      applyWatchFilter();
    } catch {
      output.replaceChildren();
      status.textContent = "Could not load Guardian watches. Check the operator token and retry.";
    } finally {
      button.disabled = false;
    }
  });

  for (const form of root.querySelectorAll(".scout-network-watch")) {
    const submit = form.querySelector('button[type="submit"]');
    const status = form.querySelector('[role="status"]');
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || !form.reportValidity()) return;
      const fields = new FormData(form);
      const token = String(fields.get("operatorToken")).trim();
      form.elements.namedItem("operatorToken").value = "";
      if (!token) {
        status.textContent = "Enter the operator token.";
        return;
      }

      const target = form.dataset.hyperliquidSymbol
        ? { hyperliquidSymbol: form.dataset.hyperliquidSymbol, limits: {
          maxAbsFundingRate: Number(fields.get("funding")) / 100,
          minOpenInterestBaseUnits: Number(fields.get("openInterest"))
        } }
        : form.dataset.pool
        ? { poolAddress: form.dataset.pool, limits: {
          minTvlUsd: Number(fields.get("minTvlUsd")),
          minVolume24hUsd: Number(fields.get("minVolume24hUsd"))
        } }
        : { chainId: Number(form.dataset.chain), marketId: form.dataset.market, limits: {
          minLiquidityUsd: Number(fields.get("liquidity")),
          maxUtilizationPct: Number(fields.get("utilization"))
        } };
      submit.disabled = true;
      status.textContent = "Registering Guardian watch…";
      try {
        const response = await fetcher("/api/guardian/network-watch", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ...target, approveBaseline: fields.has("approveBaseline") }),
          signal: AbortSignal.timeout(15000)
        });
        const result = await response.json();
        status.textContent = response.ok && result?.ok === true
          ? "Guardian watch registered."
          : "Could not register the watch. Check authorization, limits and market availability.";
      } catch {
        status.textContent = "Registration could not be confirmed. Check the watch list before retrying.";
      } finally {
        submit.disabled = false;
      }
    };
  }
}

export function scoutDiscoveryHtml(state, solanaResearchLoading = false) {
  return `<section class="gateway-panel scout-discovery" aria-labelledby="scout-discovery-title">
    <h3 id="scout-discovery-title">Scout · lending across networks</h3>
    <p>Research only. Scout scans up to 20 listed Morpho markets per selected network, then applies your filters.</p>
    <p>Markets with missing data do not pass a filter on that metric.</p>
    <form class="scout-discovery-form">
      <fieldset><legend>Networks</legend>${discoveryNetworks.map(n => `<label><input type="checkbox" name="chain" value="${n.id}" ${state.chains.includes(n.id) ? "checked" : ""}> ${n.name}</label>`).join("")}</fieldset>
      <label><span>Loan asset symbol or contract address</span><input name="asset" maxlength="42" value="${h(state.asset)}"></label>
      <label><span>Minimum available liquidity (USD)</span><input name="minLiquidityUsd" type="number" min="0" max="9007199254740991" step="0.01" value="${h(state.minLiquidityUsd ?? "")}"></label>
      <label><span>Maximum utilization (%)</span><input name="maxUtilizationPct" type="number" min="0" max="100" step="0.01" value="${h(state.maxUtilizationPct ?? "")}"></label>
      <button type="submit" ${state.mode === "loading" ? "disabled" : ""}>SEARCH LENDING MARKETS</button>
      <button class="scout-discovery-all" type="button" ${state.mode === "loading" || solanaResearchLoading ? "disabled" : ""}>SEARCH ALL FIVE NETWORKS</button>
    </form>
    <p>The lending filters apply to Morpho. Solana results appear in Jupiter Lend and Meteora below.</p>
    <p role="status">${state.mode === "loading" ? "Checking markets…" : state.mode === "error" ? "Could not search. Check your filters and retry." : ""}</p>
    ${state.receipt ? '<button type="button" class="scout-discovery-download">DOWNLOAD SEARCH RECEIPT</button>' : ""}
    ${state.networks.map(network => `<details open><summary>${h(network.name)} · <span>${h(labels[network.status] ?? labels.UNAVAILABLE)}</span></summary>
      ${network.observedAt ? `<p><span>Observed at</span>: <time>${h(network.observedAt)}</time> · ${h(network.scanned)} <span>markets scanned</span></p>` : ""}
      ${network.markets.length ? `<div class="vault-exposure-scroll"><table><thead><tr><th>Loan asset</th><th>Collateral</th><th>Supply APY</th><th>Available liquidity</th><th>Utilization</th></tr></thead><tbody>
      ${network.markets.map(m => `<tr><td><strong>${h(m.asset.symbol)}</strong><details><summary>Market identity</summary><code>${h(m.id)}</code><br><code>${h(m.asset.address)}</code>${networkWatchForm(network, m)}</details></td><td>${h(m.collateral?.symbol ?? "—")}</td><td>${h(number(m.supplyApyPct, "%"))}</td><td>${h(number(m.liquidityUsd, " USD"))}</td><td>${h(number(m.utilizationPct, "%"))}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
    </details>`).join("")}
    <details>
      <summary>Guardian watch list</summary>
      <form class="scout-watch-list">
        <label>Operator token <input name="operatorToken" type="password" autocomplete="off" required></label>
        <button type="submit">Load Guardian watches</button>
        <p role="status"></p>
        <label>Filter Guardian watches
          <select class="scout-watch-filter">
            <option value="all">All Guardian watches</option>
            <option value="attention">Watches needing attention</option>
          </select>
        </label>
        <ul></ul>
        <p class="scout-watch-filter-empty" role="status" hidden>No watches match this filter.</p>
      </form>
    </details>
    <p>Reported APY is variable. Listing is not approval. Operators can register monitoring watches from market details.</p>
  </section>`;
}
