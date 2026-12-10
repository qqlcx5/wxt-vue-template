import type { QoderUsageHistoryItem } from '@/types/qoder';

export const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** 倍率基线口径：任务（单次定额）/ 1 小时（同钟点）/ 1 日（日均） */
export type RateBaselineBasis = 'task' | 'hour' | 'day';

export interface RateBaselineContext {
  basis: RateBaselineBasis;
  /** 兜底小时基线（cr/h） */
  globalHourBaseline: number;
  /** 任务口径：单次调用消耗中位数（cr/次） */
  taskBaseline: number;
  /** 日口径：日均消耗（cr/日） */
  dayBaseline: number;
}

export interface QoderRatePoint {
  startMs: number;
  credits: number;
  calls: number;
  /** 速率（cr/h） */
  rate: number;
  /** 基线（窗口内 credits） */
  baseline: number;
  /** 稳健离散度（窗口内 credits） */
  sigma: number;
  /** 倍率 = 实际 ÷ 基线 */
  multiplier: number;
  /** 相对基线的稳健 z 值 */
  z: number;
  /** 超出上控制限（UCL） */
  isOutOfControl: boolean;
  /** EWMA 平滑后的倍率，用于捕捉慢漂移 */
  ewma: number;
}

export interface QoderWindowRate {
  label: string;
  minutes: number;
  credits: number;
  calls: number;
  ratePerHour: number;
  baselinePerHour: number;
  multiplier: number;
  z: number;
  sampleDays: number;
}

export interface QoderPeakDemand {
  windowMinutes: number;
  credits: number;
  ratePerHour: number;
  startMs: number;
}

export function computeMedian(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const midVal = sorted[mid] ?? 0;
  const prevVal = sorted[mid - 1] ?? midVal;
  return sorted.length % 2 !== 0 ? midVal : (prevVal + midVal) / 2;
}

/** 稳健离散度：1.4826 × MAD，并用基线比例兜底避免除零 */
export function computeRobustSigma(samples: number[], baseline: number): number {
  const med = computeMedian(samples);
  const mad = computeMedian(samples.map((v) => Math.abs(v - med)));
  return Math.max(baseline * 0.3, 1.4826 * mad);
}

function tsOf(h: QoderUsageHistoryItem): number {
  return h.begin_at || h.time;
}

export function sumWindow(items: QoderUsageHistoryItem[], startMs: number, endMs: number) {
  let credits = 0;
  let calls = 0;
  for (const h of items) {
    const ts = tsOf(h);
    if (ts < startMs || ts >= endMs) continue;
    credits += Number(h.credits) || 0;
    calls += 1;
  }
  return { credits, calls };
}

/**
 * 未走完的窗口（当前小时 / 今天）按已过时间线性外推到整窗，
 * 避免折线末点出现「假暴跌」；外推倍数封顶，防止刚开头的小样本被放大成极端值。
 */
export function extrapolatePartial(value: number, elapsedRatio: number, maxFactor = 6): number {
  if (!Number.isFinite(value) || elapsedRatio <= 0 || elapsedRatio >= 1) return value;
  return value * Math.min(maxFactor, 1 / elapsedRatio);
}

/** 任务口径基线：单次调用消耗中位数（制造业「标准工时定额」的思路） */
export function computeTaskBaseline(items: QoderUsageHistoryItem[]): number {
  const perCall = items.map((h) => Number(h.credits) || 0).filter((v) => v > 0);
  return computeMedian(perCall);
}

/**
 * 按口径解析基线（统一换算成「该窗口内的 credits」）：
 * - hour：近两日同钟点窗口中位数，缺失时退化为全局小时基线
 * - day：日均消耗按窗口时长切分
 * - task：单次定额 × 本窗口调用次数
 */
function resolveBaseline(
  ctx: RateBaselineContext,
  samples: number[],
  windowMinutes: number,
  calls: number,
): number {
  if (ctx.basis === 'task') return Math.max(0.01, ctx.taskBaseline * calls);
  if (ctx.basis === 'day') return Math.max(0.01, (ctx.dayBaseline * windowMinutes) / 1440);
  const seasonal = computeMedian(samples);
  return seasonal > 0 ? seasonal : Math.max(0.01, (ctx.globalHourBaseline * windowMinutes) / 60);
}

function buildRatePoint(
  startMs: number,
  windowMinutes: number,
  credits: number,
  calls: number,
  samples: number[],
  ctx: RateBaselineContext,
  prevEwma: number,
): QoderRatePoint {
  const baseline = resolveBaseline(ctx, samples, windowMinutes, calls);
  const sigma = computeRobustSigma(samples, baseline);
  const multiplier = baseline > 0 ? credits / baseline : 0;
  const ewma = prevEwma === 0 ? multiplier : 0.3 * multiplier + 0.7 * prevEwma;
  return {
    startMs,
    credits,
    calls,
    rate: (credits * 60) / windowMinutes,
    baseline,
    sigma,
    multiplier,
    z: (credits - baseline) / sigma,
    isOutOfControl: credits > baseline + 3 * sigma,
    ewma,
  };
}

/** 滚动窗口逐小时速率 + 基线 + 倍率 + 控制限 + EWMA */
export function buildHourlyRateSeries(
  items: QoderUsageHistoryItem[],
  startMs: number,
  hours: number,
  ctx: RateBaselineContext,
): QoderRatePoint[] {
  const points: QoderRatePoint[] = [];
  let prevEwma = 0;
  for (let i = 0; i < hours; i++) {
    const bucketStart = startMs + i * HOUR_MS;
    const cur = sumWindow(items, bucketStart, bucketStart + HOUR_MS);
    const samples: number[] = [];
    for (let d = 1; d <= 2; d++) {
      const shift = d * DAY_MS;
      samples.push(sumWindow(items, bucketStart - shift, bucketStart - shift + HOUR_MS).credits);
    }
    const point = buildRatePoint(bucketStart, 60, cur.credits, cur.calls, samples, ctx, prevEwma);
    prevEwma = point.ewma;
    points.push(point);
  }
  return points;
}

/** 多档窗口速率（15m / 1h / 6h / 24h），统一折算成 cr/h 便于横向比较 */
export function buildWindowRates(
  items: QoderUsageHistoryItem[],
  nowMs: number,
  minutesList: number[],
  ctx: RateBaselineContext,
): QoderWindowRate[] {
  return minutesList.map((minutes) => {
    const spanMs = minutes * 60 * 1000;
    const cur = sumWindow(items, nowMs - spanMs, nowMs);
    const samples: number[] = [];
    for (let d = 1; d <= 2; d++) {
      const shift = d * DAY_MS;
      samples.push(sumWindow(items, nowMs - spanMs - shift, nowMs - shift).credits);
    }
    const point = buildRatePoint(nowMs - spanMs, minutes, cur.credits, cur.calls, samples, ctx, 0);
    const toHour = 60 / minutes;
    return {
      label: minutes < 60 ? `${minutes}m` : `${minutes / 60}h`,
      minutes,
      credits: cur.credits,
      calls: cur.calls,
      ratePerHour: cur.credits * toHour,
      baselinePerHour: point.baseline * toHour,
      multiplier: point.multiplier,
      z: point.z,
      sampleDays: samples.filter((v) => v > 0).length,
    };
  });
}

/** 峰值需量：扫描区间内固定窗口（默认 15 分钟）的最大消耗（电力「最大需量」口径） */
export function buildPeakDemand(
  items: QoderUsageHistoryItem[],
  startMs: number,
  endMs: number,
  windowMinutes = 15,
): QoderPeakDemand | null {
  const spanMs = windowMinutes * 60 * 1000;
  let best: QoderPeakDemand | null = null;
  for (let t = startMs; t + spanMs <= endMs; t += spanMs) {
    const cur = sumWindow(items, t, t + spanMs);
    if (!best || cur.credits > best.credits) {
      best = {
        windowMinutes,
        credits: cur.credits,
        ratePerHour: (cur.credits * 60) / windowMinutes,
        startMs: t,
      };
    }
  }
  return best && best.credits > 0 ? best : null;
}

/**
 * 单调性与负荷（运动科学 Training Monotony / Strain）：
 * 单调性 = 日均 ÷ 日标准差，越高说明每天消耗越「一个模子」，越低说明忽高忽低；
 * 负荷 = 周期总消耗 × 单调性。
 */
export function computeMonotonyStrain(dailyCredits: number[]) {
  const values = dailyCredits.filter((v) => Number.isFinite(v) && v > 0);
  if (values.length < 2) return { monotony: 0, strain: 0, mean: values[0] ?? 0, sd: 0 };
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const sd = Math.sqrt(variance);
  const monotony = sd > 0 ? mean / sd : 0;
  const total = values.reduce((s, v) => s + v, 0);
  return { monotony, strain: total * monotony, mean, sd };
}
