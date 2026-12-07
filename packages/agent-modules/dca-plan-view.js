import { previewDcaPlan, readDcaPlanInputs } from "./dca-plan.js";

let draft = {};
let plan;
let errorMessage = "";
let expanded = false;

export function dcaPlanHtml() {
  return `<details class="bot-lab"${expanded ? " open" : ""}><summary>DCA schedule preview</summary>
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
    <label>Open a saved plan <input type="file" accept=".json,application/json" data-dca-import></label>
    <p data-dca-import-status role="status"></p>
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
  const details = form.closest("details");
  details.addEventListener("toggle", () => { expanded = details.open; });
  for (const [name, value] of Object.entries(draft)) {
    form.elements.namedItem(name).value = value;
  }

  const draw = () => {
    schedule.replaceChildren();
    download.disabled = !plan;
    status.textContent = errorMessage;
    if (!plan) return;
    status.textContent = `${formatUsdc(plan.totalPlannedMicroUsdc)} USDC planned for ${plan.asset}.`;
    for (const row of plan.schedule) {
      const item = document.createElement("li");
      item.textContent = `${row.date}: ${row.status === "PREVIEWED" ? formatUsdc(row.plannedMicroUsdc) + " USDC" : "Skipped due to monthly cap"}`;
      schedule.append(item);
    }
  };
  const clear = () => {
    plan = undefined;
    errorMessage = "";
    draw();
  };
  const readDraft = () => Object.fromEntries(new FormData(form));
  form.addEventListener("input", () => {
    draft = readDraft();
    clear();
  });
  form.addEventListener("reset", () => {
    draft = {};
    clear();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    draft = readDraft();
    plan = undefined;
    errorMessage = "";
    try {
      plan = previewDcaPlan({ ...draft, asset: draft.asset.trim().toUpperCase() });
    } catch (error) {
      errorMessage = error.message;
    }
    draw();
  });
  draw();
  const fileInput = document.querySelector("[data-dca-import]");
  const importStatus = document.querySelector("[data-dca-import-status]");
  let importRequest = 0;
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    const request = ++importRequest;
    const previousDraft = draft;
    const previousPlan = plan;
    try {
      if (file.size > 131_072) throw Error("The saved plan exceeds 128 KiB.");
      const contents = await file.text();
      if (request !== importRequest || !form.isConnected || draft !== previousDraft || plan !== previousPlan) return;
      const inputs = readDcaPlanInputs(JSON.parse(contents));
      const restored = previewDcaPlan(inputs);
      draft = inputs;
      plan = restored;
      errorMessage = "";
      for (const [name, value] of Object.entries(draft)) form.elements.namedItem(name).value = value;
      draw();
      importStatus.textContent = "Saved plan opened and schedule recalculated.";
    } catch {
      if (request === importRequest) importStatus.textContent = "Could not open this file as a CofferHouse DCA plan.";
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
