export const unitLabels = Object.freeze({minute:"分钟", hour:"小时", day:"天", week:"周", month:"个月"});
const daysInUnit = new Map([["day", 1], ["week", 7], ["month", 30]]);
export const defaultDailyMinutes = 30;
export const isCalendarUnit = unit => daysInUnit.has(unit);

// The wire value in minutes always means active human effort. Calendar windows
// describe how that effort can be distributed over elapsed days.
export function resolveBudget(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.unit !== "string" || !Object.hasOwn(unitLabels, raw.unit)) {
    throw new RangeError("请选择有效的时间单位。");
  }
  const {amount, unit} = raw;
  if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("请输入大于零的时间。");
  const calendar = isCalendarUnit(unit);
  const exact = amount * (calendar ? daysInUnit.get(unit) : unit === "hour" ? 60 : 1);
  const whole = Math.round(exact);
  if (Math.abs(whole - exact) > 1e-8 || whole < 1) {
    throw new RangeError(calendar ? "时间跨度至少一天，并需对应整天。" : "总投入至少一分钟，并需对应整数分钟。");
  }
  if (whole > (calendar ? 365 : 365 * 1440)) throw new RangeError("请选择一年以内的时间。");
  if (!calendar) return {timeBudget:{amount, unit}, minutes:whole, days:null};
  const dailyMinutes = raw.dailyMinutes === undefined ? defaultDailyMinutes : raw.dailyMinutes;
  if (!Number.isInteger(dailyMinutes) || dailyMinutes < 1 || dailyMinutes > 1440) {
    throw new RangeError("每天可投入 1 到 1440 个整数分钟。");
  }
  return {timeBudget:{amount, unit, dailyMinutes}, minutes:whole * dailyMinutes, days:whole};
}

export function formatEffort(value) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (!hours) return minutes + " 分钟";
  return hours + " 小时" + (minutes ? " " + minutes + " 分钟" : "");
}

export function budgetLabel(raw) {
  if (!raw || !Object.hasOwn(unitLabels, raw.unit)) return "";
  return raw.amount + " " + unitLabels[raw.unit] + (isCalendarUnit(raw.unit) ? "内 · 每天 " + formatEffort(raw.dailyMinutes ?? defaultDailyMinutes) : "");
}

export function stepTiming(step) {
  const range = step.startDay === step.endDay ? "第 " + step.startDay + " 天" : "第 " + step.startDay + "–" + step.endDay + " 天";
  return (step.startDay && step.endDay ? range + " · " : "") + formatEffort(step.minutes);
}

// Schedule as early as capacity allows. A model may request a later practice
// or review day when an actual interval is needed to meet the learning goal.
export function scheduleSteps(steps, raw) {
  if (!isCalendarUnit(raw?.unit)) return steps;
  const {minutes, timeBudget:{dailyMinutes}} = resolveBudget(raw);
  let used = 0;
  return steps.map(step => {
    if (step.startDay !== undefined) {
      if (!Number.isSafeInteger(step.startDay) || step.startDay < 1) throw new RangeError("startDay 必须是从 1 开始的整数。");
      const earliest = 1 + Math.floor(used / dailyMinutes);
      if (step.startDay < earliest) throw new RangeError("按每天投入，这一阶段最早可在第 " + earliest + " 天开始，请修正 startDay。");
      used = Math.max(used, (step.startDay - 1) * dailyMinutes);
    }
    const startDay = 1 + Math.floor(used / dailyMinutes);
    used += step.minutes;
    if (used > minutes) throw new RangeError("每天的投入或日程超出期限，请减少步骤用时或缩短间隔。");
    return {...step, startDay, endDay:Math.ceil(used / dailyMinutes)};
  });
}
