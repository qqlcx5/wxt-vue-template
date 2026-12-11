import type { AitopItem } from '@/types/aitop';

/** 每天排满 8h，最多 10h：8–10h 算吃弹性，超 10h 只警告不拦 */
export const GOAL = { dailyHours: 8, dailyMax: 10 } as const;

/** 已处理 / 已完成 / 已关闭：这些事的 status.type 仍是 InProgress，只能靠名字认 */
const DONE_STATUS = /已处理|已完成|已关闭|已取消/;

const PENDING_STATUS = /待处理|未开始/;

const SEVERITY_WEIGHT: Record<string, number> = { 致命: 0, 严重: 1, 一般: 2, 轻微: 3 };

/** 在办：还得继续干的。搜索接口的 status 带 type，但「已处理」也是 InProgress，所以名字也要看 */
export function isOpen(item: AitopItem): boolean {
  if (item.statusType === 'Finished') return false;
  if (DONE_STATUS.test(item.status)) return false;
  if (item.statusType) return item.statusType === 'Start' || item.statusType === 'InProgress';
  return true;
}

/** 0 = 还没开工（要先扭状态才能登工时），1 = 已经在做 */
export function workStage(item: AitopItem): 0 | 1 {
  if (item.statusType === 'Start') return 0;
  return PENDING_STATUS.test(item.status) ? 0 : 1;
}

export function severityWeight(item: AitopItem): number {
  return SEVERITY_WEIGHT[item.severity ?? ''] ?? 2;
}

/** 还要干多久；没估时返回 null */
export function remainingHours(item: AitopItem): number | null {
  const estimate = item.planHours ?? item.aiHours ?? 0;
  if (estimate <= 0) return null;
  return Math.max(0, Math.round((estimate - (item.doneHours ?? 0)) * 10) / 10);
}

/** 先做谁：状态（待处理先扭转）→ 严重度 → 剩余工时最少（快收尾） */
export function compareForWork(a: AitopItem, b: AitopItem): number {
  const stage = workStage(a) - workStage(b);
  if (stage !== 0) return stage;

  const severity = severityWeight(a) - severityWeight(b);
  if (severity !== 0) return severity;

  const ra = remainingHours(a);
  const rb = remainingHours(b);
  if (ra === null && rb !== null) return 1;
  if (rb === null && ra !== null) return -1;
  if (ra !== null && rb !== null && ra !== rb) return ra - rb;

  return a.objectId.localeCompare(b.objectId);
}

export interface Clearance {
  count: number;
  /** 剩余估时合计 */
  hours: number;
  /** 没估时、算不进工时合计的条数 */
  noEstimate: number;
  /** 其中还没开工、需要先扭转状态的条数 */
  pendingCount: number;
  /** 按每天排满 8h 算，还要多少个工作日 */
  workdays: number;
}

export function clearanceForecast(items: AitopItem[], dailyHours = GOAL.dailyHours): Clearance {
  let hours = 0;
  let noEstimate = 0;
  let pendingCount = 0;
  for (const item of items) {
    if (workStage(item) === 0) pendingCount++;
    const rest = remainingHours(item);
    if (rest === null) {
      noEstimate++;
      continue;
    }
    hours += rest;
  }
  hours = Math.round(hours * 10) / 10;
  return {
    count: items.length,
    hours,
    noEstimate,
    pendingCount,
    workdays: hours > 0 ? Math.ceil(hours / dailyHours) : 0,
  };
}

export type ProgressTone = 'ok' | 'warn' | 'bad';

export interface TodayProgress {
  planned: number;
  logged: number;
  target: number;
  max: number;
  /** 还差多少才排满 */
  short: number;
  under: boolean;
  /** 8–10h：在吃弹性 */
  stretch: boolean;
  /** 超 10h 软上限 */
  over: boolean;
  tone: ProgressTone;
}

/** 排期看 planned，8h 是目标、10h 是软上限；只警告不拦 */
export function todayProgress(planned: number, logged: number, rest = false): TodayProgress {
  const target = rest ? 0 : GOAL.dailyHours;
  const max = rest ? 0 : GOAL.dailyMax;
  const short = Math.max(0, Math.round((target - planned) * 10) / 10);
  const over = max > 0 && planned > max;
  const stretch = !over && target > 0 && planned > target;
  return {
    planned,
    logged,
    target,
    max,
    short,
    under: target > 0 && planned < target,
    stretch,
    over,
    tone: over ? 'bad' : stretch || (target > 0 && planned < target) ? 'warn' : 'ok',
  };
}

/** 排序理由：给「下一条该做谁」和卡片上的标签用 */
export function workReasons(item: AitopItem): string[] {
  const reasons: string[] = [];
  if (workStage(item) === 0) reasons.push('待处理，先扭转状态');
  const severity = item.severity;
  if (severity === '致命' || severity === '严重') reasons.push(severity);
  const rest = remainingHours(item);
  if (rest !== null && rest <= 2) reasons.push(`剩 ${rest}h 就能收尾`);
  return reasons;
}
