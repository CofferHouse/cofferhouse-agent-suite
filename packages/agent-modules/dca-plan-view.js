import { previewDcaPlan, readDcaPlanInputs, summarizeDcaPlan, dcaScheduleCsv, dcaFundingSchedule, dcaMonthlyCosts, dcaMonthlyCsv } from "./dca-plan.js";

let draft = {};
let plan;
let errorMessage = "";
let expanded = false;

export function dcaPlanHtml() {
  return `<details class="bot-lab"${expanded ? " open" : ""}><summary>DCA schedule preview</summary>
    <p>Simulate recurring USDC purchases using a UTC calendar-month cap. The monthly cap applies to purchase amounts. Any assumed fee is added separately. The ticker is a label. No wallet or funds are used.</p>
    <form id="dca-plan-form">
      <label>Asset ticker <input name="asset" maxlength="12" placeholder="ETH" required></label>
      <label>Cadence <select name="cadence"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="fortnightly">Every two weeks</option></select></label>
      <label>USDC per purchase <input name="amountUsdc" inputmode="decimal" required></label>
      <label>Monthly cap in USDC <input name="monthlyCapUsdc" inputmode="decimal" required></label>
      <label>Estimated USDC fee per purchase (optional) <input name="feeUsdc" inputmode="decimal"></label>
      <label>Available USDC (optional, manual estimate) <input name="availableUsdc" inputmode="decimal"></label>
      <label>First date (UTC) <input name="startDate" type="date" required></label>
      <label>End date (UTC) <input name="endDate" type="date" required></label>
      <button type="submit">Preview plan</button>
      <button type="reset">Clear preview</button>
      <button type="button" data-dca-download disabled>Download JSON</button>
      <button type="button" data-dca-csv disabled>Download CSV</button>
      <button type="button" data-dca-monthly-csv disabled>Download monthly CSV</button>
    </form>
    <label>Open a saved plan <input type="file" accept=".json,application/json" data-dca-import></label>
    <p data-dca-import-status role="status"></p>
    <p data-dca-status role="status"></p><ul data-dca-months></ul><ol data-dca-schedule></ol>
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
  const csv = form.querySelector("[data-dca-csv]");
  const monthlyCsv = form.querySelector("[data-dca-monthly-csv]");
  const months = document.querySelector("[data-dca-months]");
  const fileInput = document.querySelector("[data-dca-import]");
  const importStatus = document.querySelector("[data-dca-import-status]");
  let importRequest = 0;
  const clearImportStatus = () => {
    importRequest++;
    importStatus.textContent = "";
  };
  const details = form.closest("details");
  details.addEventListener("toggle", () => { expanded = details.open; });
  for (const [name, value] of Object.entries(draft)) {
    form.elements.namedItem(name).value = value;
  }

  const draw = () => {
    schedule.replaceChildren();
    months.replaceChildren();
    csv.disabled = !plan;
    monthlyCsv.disabled = !plan;
    download.disabled = !plan;
    status.textContent = errorMessage;
    if (!plan) return;
    const summary = summarizeDcaPlan(plan);
    const balanceStatus = summary.shortfall === null ? "" : summary.shortfall > 0n
      ? ` Entered balance is short by ${formatUsdc(summary.shortfall)} USDC for the full plan.`
      : " Entered balance covers the full estimated plan.";
    status.replaceChildren();
    status.append(
      `${formatUsdc(plan.totalPlannedMicroUsdc)} USDC planned for ${plan.asset}. `,
      `UTC dates: ${summary.validity}. `,
      `${summary.planned} planned, ${summary.skipped} skipped.`
    );
    if (balanceStatus) status.append(balanceStatus);
    if (plan.feeMicroUsdc !== undefined) {
      status.append(
        ` Estimated fees: ${formatUsdc(summary.fees)} USDC.`,
        ` Total with fees: ${formatUsdc(summary.totalWithFees)} USDC.`
      );
    }
    if (summary.covered !== null) {
      status.append(` Entered balance covers ${summary.covered} of ${summary.planned} planned purchases.`);
    }
    const fundingRows = dcaFundingSchedule(plan);
    for (const [month, costs] of dcaMonthlyCosts(fundingRows)) {
      const item = document.createElement("li");
      item.append(`${month}: ${formatUsdc(costs.principal)} / ${formatUsdc(plan.monthlyCapMicroUsdc)} USDC planned.`);
      if (plan.feeMicroUsdc !== undefined) {
        item.append(
          ` Estimated fees: ${formatUsdc(costs.fees)} USDC.`,
          ` Monthly total: ${formatUsdc(costs.total)} USDC.`
        );
      }
      if (costs.coveredCost !== null) {
        item.append(` Covered by entered balance: ${formatUsdc(costs.coveredCost)} USDC.`);
      }
      months.append(item);
    }
    for (const row of fundingRows) {
      const item = document.createElement("li");
      item.append(`${row.date}: `);
      if (row.status === "PREVIEWED") {
        item.append(`${formatUsdc(row.plannedMicroUsdc)} USDC`);
        if (plan.feeMicroUsdc !== undefined) item.append(" · ", `${formatUsdc(row.cost)} USDC with fee`);
        if (row.funding === "COVERED") item.append(" · ", "Covered by entered balance");
        if (row.funding === "INSUFFICIENT_BALANCE") item.append(" · ", "Insufficient entered balance");
      } else {
        item.append("Skipped due to monthly cap");
      }
      schedule.append(item);
    }
  };
  const clear = () => {
    clearImportStatus();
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
    clearImportStatus();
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
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    clearImportStatus();
    const request = importRequest;
    const isCurrent = () => form.isConnected && request === importRequest;
    try {
      if (file.size > 131_072) throw Error("The saved plan exceeds 128 KiB.");
      const contents = await file.text();
      if (!isCurrent()) return;
      const inputs = readDcaPlanInputs(JSON.parse(contents));
      const restored = previewDcaPlan(inputs);
      draft = inputs;
      plan = restored;
      errorMessage = "";
      for (const [name, value] of Object.entries(draft)) form.elements.namedItem(name).value = value;
      draw();
      importStatus.textContent = "Saved plan opened and schedule recalculated.";
    } catch {
      if (isCurrent()) importStatus.textContent = "Could not open this file as a CofferHouse DCA plan.";
    }
  });
  const saveFile = (contents, type, filename) => {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  download.addEventListener("click", () => {
    if (plan) saveFile(JSON.stringify(plan, null, 2), "application/json", "cofferhouse-dca-preview.json");
  });
  csv.addEventListener("click", () => {
    if (plan) saveFile(dcaScheduleCsv(plan), "text/csv", "cofferhouse-dca-schedule.csv");
  });
  monthlyCsv.addEventListener("click", () => {
    if (plan) saveFile(dcaMonthlyCsv(plan), "text/csv", "cofferhouse-dca-monthly.csv");
  });
}
