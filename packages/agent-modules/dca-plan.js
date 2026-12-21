const dayMs = 86_400_000;
const schema = "cofferhouse.dca-plan-preview.v1";
const intervalDays = { daily: 1, weekly: 7, fortnightly: 14 };

function usdcAmount(value, allowZero = false) {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,6})([.,]\d{1,6})?$/.test(value)) {
    throw new RangeError("Use USDC amounts with up to six decimal places.");
  }
  const [whole, fraction = ""] = value.split(/[.,]/);
  const amount = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0"));
  if (amount === 0n && !allowZero) throw new RangeError("USDC amounts must be greater than zero.");
  return amount;
}

function utcDay(value) {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new RangeError("Use valid start and end dates.");
  }
  return time;
}

export function previewDcaPlan({ asset, cadence, amountUsdc, monthlyCapUsdc, startDate, endDate, availableUsdc, feeUsdc }) {
  if (typeof asset !== "string" || !/^[A-Z0-9]{2,12}$/.test(asset) || !Object.hasOwn(intervalDays, cadence)) {
    throw new RangeError("Use a 2–12 character asset ticker and select a cadence.");
  }
  const amount = usdcAmount(amountUsdc);
  const cap = usdcAmount(monthlyCapUsdc);
  const balance = availableUsdc == null || availableUsdc === "" ? null : usdcAmount(availableUsdc, true);
  const fee = feeUsdc == null || feeUsdc === "" ? null : usdcAmount(feeUsdc, true);
  const start = utcDay(startDate);
  const end = utcDay(endDate);
  if (end < start || end - start > 365 * dayMs) {
    throw new RangeError("The preview must span at most 366 dates, including both endpoints.");
  }

  const months = new Map();
  const schedule = [];
  let total = 0n;
  for (let date = start; date <= end; date += intervalDays[cadence] * dayMs) {
    const day = new Date(date).toISOString().slice(0, 10);
    const month = day.slice(0, 7);
    const spent = months.get(month) ?? 0n;
    const fitsCap = spent + amount <= cap;
    const planned = fitsCap ? amount : 0n;
    months.set(month, spent + planned);
    total += planned;
    schedule.push({ date: day, status: fitsCap ? "PREVIEWED" : "SKIPPED_MONTHLY_CAP", plannedMicroUsdc: String(planned) });
  }
  return {
    schema,
    asset, cadence, startDate, endDate,
    amountMicroUsdc: String(amount), monthlyCapMicroUsdc: String(cap),
    totalPlannedMicroUsdc: String(total), schedule,
    ...(fee === null ? {} : { feeMicroUsdc: String(fee) }),
    ...(balance === null ? {} : { availableMicroUsdc: String(balance) })
  };
}

export function readDcaPlanInputs(saved) {
  if (saved?.schema !== schema) throw Error("Unknown DCA plan format.");
  const decimal = (value, allowZero = false) => {
    if (typeof value !== "string" || (!/^[1-9][0-9]{0,12}$/.test(value) && !(allowZero && value === "0"))) {
      throw Error("Invalid saved USDC amount.");
    }
    const digits = value.padStart(7, "0");
    return `${digits.slice(0, -6)}.${digits.slice(-6)}`;
  };
  const { asset, cadence, startDate, endDate, amountMicroUsdc, monthlyCapMicroUsdc } = saved;
  return {
    asset, cadence, startDate, endDate,
    amountUsdc: decimal(amountMicroUsdc), monthlyCapUsdc: decimal(monthlyCapMicroUsdc),
    ...(Object.hasOwn(saved, "feeMicroUsdc") ? { feeUsdc: decimal(saved.feeMicroUsdc, true) } : {}),
    ...(Object.hasOwn(saved, "availableMicroUsdc") ? { availableUsdc: decimal(saved.availableMicroUsdc, true) } : {})
  };
}

export function summarizeDcaPlan(plan, today = new Date().toISOString().slice(0, 10)) {
  const months = new Map();
  let planned = 0;
  for (const row of plan.schedule) {
    const month = row.date.slice(0, 7);
    const amount = BigInt(row.plannedMicroUsdc);
    months.set(month, (months.get(month) ?? 0n) + amount);
    if (row.status === "PREVIEWED") planned++;
  }
  const total = BigInt(plan.totalPlannedMicroUsdc);
  const balance = plan.availableMicroUsdc === undefined ? null : BigInt(plan.availableMicroUsdc);
  const fee = BigInt(plan.feeMicroUsdc ?? "0");
  const fees = fee * BigInt(planned);
  const totalWithFees = total + fees;
  const perPurchase = BigInt(plan.amountMicroUsdc) + fee;
  return {
    fees, totalWithFees,
    covered: balance === null ? null : Number(balance / perPurchase < BigInt(planned) ? balance / perPurchase : BigInt(planned)),
    validity: today < plan.startDate ? "upcoming" : today > plan.endDate ? "ended" : "within date window",
    planned, skipped: plan.schedule.length - planned, months,
    shortfall: balance === null ? null : balance < totalWithFees ? totalWithFees - balance : 0n
  };
}

export function dcaFundingSchedule(plan) {
  const fee = BigInt(plan.feeMicroUsdc ?? "0");
  const balance = plan.availableMicroUsdc === undefined ? null : BigInt(plan.availableMicroUsdc);
  let cumulativeCost = 0n;
  return plan.schedule.map(row => {
    const planned = row.status === "PREVIEWED";
    const estimatedFee = planned ? fee : 0n;
    const cost = BigInt(row.plannedMicroUsdc) + estimatedFee;
    cumulativeCost += cost;
    let funding = "NOT_APPLICABLE";
    if (planned) {
      funding = "BALANCE_UNKNOWN";
      if (balance !== null) funding = cumulativeCost <= balance ? "COVERED" : "INSUFFICIENT_BALANCE";
    }
    return { ...row, estimatedFee, cost, cumulativeCost, funding };
  });
}

export function dcaMonthlyCosts(rows) {
  const months = new Map();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { principal: 0n, fees: 0n, total: 0n, coveredCost: null });
    const totals = months.get(month);
    totals.principal += BigInt(row.plannedMicroUsdc);
    totals.fees += row.estimatedFee;
    totals.total += row.cost;
    if (row.funding === "COVERED" || row.funding === "INSUFFICIENT_BALANCE") {
      totals.coveredCost = (totals.coveredCost ?? 0n) + (row.funding === "COVERED" ? row.cost : 0n);
    }
  }
  return months;
}

export function dcaScheduleCsv(plan) {
  const rows = dcaFundingSchedule(plan).map(row => [
    row.date, row.status, row.plannedMicroUsdc, row.estimatedFee, row.cost, row.cumulativeCost, row.funding
  ].join(","));
  const header = "utc_date,status,planned_micro_usdc,estimated_fee_micro_usdc,total_micro_usdc,cumulative_micro_usdc,funding";
  return [header, ...rows].join("\r\n") + "\r\n";
}

export function dcaMonthlyCsv(plan) {
  const months = dcaMonthlyCosts(dcaFundingSchedule(plan));
  const rows = [...months].map(([month, costs]) => [
    month, costs.principal, plan.monthlyCapMicroUsdc, costs.fees, costs.total, costs.coveredCost ?? ""
  ].join(","));
  const header = "utc_month,planned_micro_usdc,cap_micro_usdc,estimated_fee_micro_usdc,total_micro_usdc,covered_micro_usdc";
  return [header, ...rows].join("\r\n") + "\r\n";
}
