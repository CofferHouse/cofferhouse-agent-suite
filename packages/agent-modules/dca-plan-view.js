import { previewDcaPlan } from "./dca-plan.js";

export function dcaPlanHtml() {
  return `<details class="bot-lab"><summary>DCA schedule preview</summary>
    <p>Simulate recurring USDC purchases using a UTC calendar-month cap. Estimates exclude fees and use a ticker as a label. No wallet or funds are used.</p>
    <form id="dca-plan-form">
      <label>Asset ticker <input name="asset" maxlength="12" placeholder="ETH" required></label>
      <label>Cadence <select name="cadence"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="fortnightly">Every two weeks</option></select></label>
      <label>USDC per purchase <input name="amountUsdc" inputmode="decimal" required></label>
      <label>Monthly cap in USDC <input name="monthlyCapUsdc" inputmode="decimal" required></label>
      <label>First date (UTC) <input name="startDate" type="date" required></label>
      <label>End date (UTC) <input name="endDate" type="date" required></label>
      <button type="submit">Preview plan</button>
      <button type="reset">Clear preview</button>
      <button type="button" data-dca-download disabled>Download JSON</button>
    </form>
    <p data-dca-status role="status"></p><ol data-dca-schedule></ol>
  </details>`;
}

function formatUsdc(microUsdc) {
  const amount = BigInt(microUsdc);
  const whole = amount / 1_000_000n;
  const decimal = String(amount % 1_000_000n).padStart(6, "0").replace(/0+$/, "");
  return decimal ? `${whole}.${decimal}` : String(whole);
}

export function mountDcaPlan() {
  const form = document.querySelector("#dca-plan-form");
  if (!form) return;
  const status = document.querySelector("[data-dca-status]");
  const schedule = document.querySelector("[data-dca-schedule]");
  const download = form.querySelector("[data-dca-download]");
  let plan;
  const clear = () => {
    plan = undefined;
    status.textContent = "";
    schedule.replaceChildren();
    download.disabled = true;
  };
  form.addEventListener("input", clear);
  form.addEventListener("reset", clear);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clear();
    try {
      const inputs = Object.fromEntries(new FormData(form));
      plan = previewDcaPlan({ ...inputs, asset: inputs.asset.trim().toUpperCase() });
      status.textContent = `${formatUsdc(plan.totalPlannedMicroUsdc)} USDC planned for ${plan.asset}.`;
      for (const row of plan.schedule) {
        const item = document.createElement("li");
        item.textContent = `${row.date}: ${row.status === "PREVIEWED" ? formatUsdc(row.plannedMicroUsdc) + " USDC" : "Skipped due to monthly cap"}`;
        schedule.append(item);
      }
      download.disabled = false;
    } catch (error) {
      status.textContent = error.message;
    }
  });
  download.addEventListener("click", () => {
    if (!plan) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "cofferhouse-dca-preview.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
