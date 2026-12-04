const dayMs = 86_400_000;
const intervalDays = { daily: 1, weekly: 7, fortnightly: 14 };

function usdcAmount(value) {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,6})(\.\d{1,6})?$/.test(value)) {
    throw new RangeError("Use USDC amounts with up to six decimal places.");
  }
  const [whole, fraction = ""] = value.split(".");
  const amount = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, "0"));
  if (amount === 0n) throw new RangeError("USDC amounts must be greater than zero.");
  return amount;
}

function utcDay(value) {
  const time = Date.parse(value);
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new RangeError("Use valid start and end dates.");
  }
  return time;
}

export function previewDcaPlan({ asset, cadence, amountUsdc, monthlyCapUsdc, startDate, endDate }) {
  if (!/^[A-Z0-9]{2,12}$/.test(asset ?? "") || !Object.hasOwn(intervalDays, cadence)) {
    throw new RangeError("Use a 2–12 character asset ticker and select a cadence.");
  }
  const amount = usdcAmount(amountUsdc);
  const cap = usdcAmount(monthlyCapUsdc);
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
    schema: "cofferhouse.dca-plan-preview.v1",
    asset, cadence, startDate, endDate,
    amountMicroUsdc: String(amount), monthlyCapMicroUsdc: String(cap),
    totalPlannedMicroUsdc: String(total), schedule
  };
}
