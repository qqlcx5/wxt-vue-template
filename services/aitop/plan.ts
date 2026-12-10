import dayjs from 'dayjs';
import type {
  AitopItem,
  BoardState,
  Handoff,
  InterruptRecord,
  Lane,
  PlanEntry,
  Priority,
  TriageAnswers,
} from '@/types/aitop';

const STATE_KEY = 'aitop-board-state-v1';

/** 规则来源：关键链缓冲、Little's Law、急诊分诊、Yesterday's Weather */
export const RULES = {
  dayHours: 8,
  plannableHours: 6,
  bufferHours: 2,
  wipTask: 2,
  wipDefect: 1,
  weeklyGuardRatio: 1.3,
  baselineWeeks: 4,
  /** 每天插单令牌：令牌从缓冲里扣，用完只能拒绝 */
  interruptTokensPerDay: 2,
  /** 本地登记超过这个天数还没写回 AITOP，就标成低置信补记 */
  reconcileFreshDays: 1,
  /** 小于这个工时的碎片不值得单独立一条 */
  fragmentHours: 0.25,
};

const DEFAULT_STATE: BoardState = {
  plan: {},
  logs: {},
  capacity: { dayHours: RULES.dayHours, bufferHours: RULES.bufferHours },
  interrupts: [],
};

export function loadState(): BoardState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw) as Partial<BoardState>;
    return {
      plan: parsed.plan ?? {},
      logs: parsed.logs ?? {},
      capacity: { ...DEFAULT_STATE.capacity, ...(parsed.capacity ?? {}) },
      interrupts: parsed.interrupts ?? [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state: BoardState): void {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export const today = (): string => dayjs().format('YYYY-MM-DD');

/** 周一为一周起点 */
function mondayOf(d: dayjs.Dayjs): dayjs.Dayjs {
  const start = d.startOf('week').add(1, 'day');
  return start.isAfter(d) ? start.subtract(7, 'day') : start;
}

export function weekDays(anchor: string): string[] {
  const monday = mondayOf(dayjs(anchor));
  return Array.from({ length: 7 }, (_, i) => monday.add(i, 'day').format('YYYY-MM-DD'));
}

export interface MonthCell {
  date: string;
  inMonth: boolean;
}

/** 月视图网格：首尾补齐到整周，周一起始 */
export function monthGrid(anchor: string): MonthCell[] {
  const month = dayjs(anchor).startOf('month');
  const start = mondayOf(month);
  const end = mondayOf(dayjs(anchor).endOf('month')).add(6, 'day');
  const total = end.diff(start, 'day') + 1;
  return Array.from({ length: total }, (_, i) => {
    const d = start.add(i, 'day');
    return { date: d.format('YYYY-MM-DD'), inMonth: d.month() === month.month() };
  });
}

export const isDefect = (item: AitopItem): boolean => item.itemType.includes('缺陷');

export const isClosed = (item: AitopItem): boolean => /已完成|已关闭|已处理/.test(item.status);

export function aitopLoggedOn(items: AitopItem[], date: string): number {
  let sum = 0;
  for (const item of items) {
    for (const r of item.manHours) if (r.workDate === date) sum += r.hours;
  }
  return sum;
}

export function itemLoggedOn(item: AitopItem, date: string): number {
  return item.manHours.filter((r) => r.workDate === date).reduce((a, r) => a + r.hours, 0);
}

export function localLoggedOn(state: BoardState, date: string): number {
  return Object.values(state.logs[date] ?? {}).reduce((a, b) => a + b, 0);
}

export interface DayLoad {
  date: string;
  planned: number;
  localLogged: number;
  aitopLogged: number;
  plannable: number;
  buffer: number;
  over: boolean;
}

export function dayLoad(state: BoardState, items: AitopItem[], date: string): DayLoad {
  // 被顶到「待恢复」的条目已让出当天容量，不计入
  const planned = Object.values(state.plan)
    .filter((p) => p.date === date && p.lane !== 'resume')
    .reduce((a, p) => a + p.appetite, 0);
  const plannable = state.capacity.dayHours - state.capacity.bufferHours;
  return {
    date,
    planned,
    localLogged: localLoggedOn(state, date),
    aitopLogged: aitopLoggedOn(items, date),
    plannable,
    buffer: state.capacity.bufferHours,
    over: planned > plannable,
  };
}

/** Yesterday's Weather：近 N 周实际填报工时的中位数，作为可承载基线 */
export function baselineWeeklyHours(items: AitopItem[], weeks = RULES.baselineWeeks): number {
  const buckets = new Map<string, number>();
  const from = dayjs().subtract(weeks * 7, 'day');
  for (const item of items) {
    for (const r of item.manHours) {
      if (dayjs(r.workDate).isBefore(from)) continue;
      const key = dayjs(r.workDate).startOf('week').format('YYYY-MM-DD');
      buckets.set(key, (buckets.get(key) ?? 0) + r.hours);
    }
  }
  const values = [...buckets.values()].sort((a, b) => a - b);
  if (values.length === 0) return 0;
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
}

/** 近 N 个工作日里，有工时记录的天数占比 —— 数据质量，不是绩效 */
export function fillRate(items: AitopItem[], days = 14): { filled: number; total: number } {
  let filled = 0;
  let total = 0;
  for (let i = 1; i <= days; i++) {
    const d = dayjs().subtract(i, 'day');
    if (d.day() === 0 || d.day() === 6) continue;
    total++;
    if (aitopLoggedOn(items, d.format('YYYY-MM-DD')) > 0) filled++;
  }
  return { filled, total };
}

export function estimateCoverage(items: AitopItem[]): { withEstimate: number; total: number } {
  const total = items.length;
  const withEstimate = items.filter((i) => (i.planHours ?? 0) > 0 || (i.aiHours ?? 0) > 0).length;
  return { withEstimate, total };
}

export interface WipStatus {
  tasks: number;
  defects: number;
  overTask: boolean;
  overDefect: boolean;
}

export function wipStatus(state: BoardState, items: AitopItem[], date = today()): WipStatus {
  const byId = new Map(items.map((i) => [i.objectId, i]));
  let tasks = 0;
  let defects = 0;
  for (const [objectId, entry] of Object.entries(state.plan)) {
    if (entry.date !== date || entry.lane === 'resume') continue;
    const item = byId.get(objectId);
    if (!item) continue;
    if (isDefect(item)) defects++;
    else tasks++;
  }
  return {
    tasks,
    defects,
    overTask: tasks > RULES.wipTask,
    overDefect: defects > RULES.wipDefect,
  };
}

export interface PendingLog {
  date: string;
  objectId: string;
  key: string;
  name: string;
  local: number;
  remote: number;
  gap: number;
}

/** 本地记了但 AITOP 还没登记的缺口 —— 这就是「今天还没登的活」 */
export function pendingLogs(state: BoardState, items: AitopItem[]): PendingLog[] {
  const byId = new Map(items.map((i) => [i.objectId, i]));
  const out: PendingLog[] = [];
  for (const [date, perItem] of Object.entries(state.logs)) {
    for (const [objectId, local] of Object.entries(perItem)) {
      const item = byId.get(objectId);
      if (!item || local <= 0) continue;
      const remote = itemLoggedOn(item, date);
      const gap = Math.round((local - remote) * 10) / 10;
      if (gap <= 0) continue;
      out.push({ date, objectId, key: item.key, name: item.name, local, remote, gap });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function setPlan(state: BoardState, objectId: string, patch: Partial<PlanEntry>): void {
  const prev = state.plan[objectId];
  state.plan[objectId] = {
    date: today(),
    appetite: 1,
    lane: 'backlog',
    bumpedCount: 0,
    ...prev,
    ...patch,
  };
}

export function setLocalLog(state: BoardState, date: string, objectId: string, hours: number): void {
  const bucket = (state.logs[date] ??= {});
  if (hours <= 0) delete bucket[objectId];
  else bucket[objectId] = Math.round(hours * 10) / 10;
}

/** 插单：必须顶掉一条，被顶的进「待恢复」并留下 next-step 与交接单 */
export function interrupt(
  state: BoardState,
  incoming: { objectId: string; date: string; appetite: number; priority: Priority },
  bumpedObjectId: string,
  nextStep: string,
  extra: { triage?: TriageAnswers; score?: number; overrode?: boolean; handoff?: Handoff } = {},
): void {
  const bumped = state.plan[bumpedObjectId];
  if (bumped) {
    state.plan[bumpedObjectId] = {
      ...bumped,
      lane: 'resume' as Lane,
      nextStep,
      handoff: extra.handoff ?? bumped.handoff,
      bumpedCount: bumped.bumpedCount + 1,
      bumpedAt: new Date().toISOString(),
    };
  }
  state.plan[incoming.objectId] = {
    date: incoming.date,
    appetite: incoming.appetite,
    lane: 'doing',
    priority: incoming.priority,
    bumpedCount: state.plan[incoming.objectId]?.bumpedCount ?? 0,
  };
  const record: InterruptRecord = {
    date: incoming.date,
    at: new Date().toISOString(),
    incomingId: incoming.objectId,
    bumpedId: bumpedObjectId,
    appetite: incoming.appetite,
    priority: incoming.priority,
    triage: extra.triage ?? {
      production: false,
      blocksOthers: false,
      hardDeadline: false,
      onlyMe: false,
      deferrable: false,
    },
    score: extra.score ?? 0,
    overrode: extra.overrode ?? false,
  };
  state.interrupts.push(record);
}

export function interruptsOn(state: BoardState, date: string): InterruptRecord[] {
  return state.interrupts.filter((r) => r.date === date);
}

/** 今天还剩几个插单令牌 */
export function tokensLeft(state: BoardState, date: string): number {
  return Math.max(0, RULES.interruptTokensPerDay - interruptsOn(state, date).length);
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const isWeekend = (date: string): boolean => [0, 6].includes(dayjs(date).day());

/** 缓冲消耗 = 插单占用 + 当天超排量 */
export function bufferConsumed(state: BoardState, items: AitopItem[], date: string): number {
  const load = dayLoad(state, items, date);
  const byInterrupts = interruptsOn(state, date).reduce((a, r) => a + r.appetite, 0);
  return round1(byInterrupts + Math.max(0, load.planned - load.plannable));
}

export function bufferTotal(state: BoardState, days: string[]): number {
  return state.capacity.bufferHours * days.filter((d) => !isWeekend(d)).length;
}

export type Zone = 'green' | 'yellow' | 'red';

export interface FeverPoint {
  date: string;
  shortDate: string;
  /** 本周已过比例 */
  progress: number;
  /** 缓冲已消耗比例 */
  consumed: number;
  zone: Zone;
  isToday: boolean;
}

/** 关键链 fever chart 的三色区：消耗远快于进度就是红区 */
export function feverZone(progress: number, consumed: number): Zone {
  const diff = consumed - progress;
  if (diff > 0.4) return 'red';
  if (diff > 0.15) return 'yellow';
  return 'green';
}

export function feverSeries(state: BoardState, items: AitopItem[], days: string[]): FeverPoint[] {
  const total = bufferTotal(state, days);
  const workdays = days.filter((d) => !isWeekend(d));
  const now = today();
  const points: FeverPoint[] = [];
  let cumulative = 0;
  for (const date of days) {
    if (date > now) break;
    cumulative += bufferConsumed(state, items, date);
    const elapsed = workdays.filter((w) => w <= date).length;
    const progress = workdays.length ? elapsed / workdays.length : 0;
    const consumed = total ? Math.min(1, cumulative / total) : 0;
    points.push({
      date,
      shortDate: dayjs(date).format('MM-DD'),
      progress,
      consumed,
      zone: feverZone(progress, consumed),
      isToday: date === now,
    });
  }
  return points;
}

export interface WeekPoint {
  weekStart: string;
  label: string;
  planned: number;
  aitop: number;
  local: number;
  interrupts: number;
  buffer: number;
}

export function weekSeries(
  state: BoardState,
  items: AitopItem[],
  anchor: string,
  weeks = 8,
): WeekPoint[] {
  const out: WeekPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const days = weekDays(dayjs(anchor).subtract(i * 7, 'day').format('YYYY-MM-DD'));
    out.push({
      weekStart: days[0]!,
      label: dayjs(days[0]).format('MM-DD'),
      planned: round1(days.reduce((s, d) => s + dayLoad(state, items, d).planned, 0)),
      aitop: round1(days.reduce((s, d) => s + aitopLoggedOn(items, d), 0)),
      local: round1(days.reduce((s, d) => s + localLoggedOn(state, d), 0)),
      interrupts: state.interrupts.filter((r) => days.includes(r.date)).length,
      buffer: round1(days.reduce((s, d) => s + bufferConsumed(state, items, d), 0)),
    });
  }
  return out;
}

export interface ReviewStats {
  /** 近 4 周 (AITOP 实际 − 计划) / 计划 的平均偏差，null 表示没有计划可比 */
  planDeviation: number | null;
  interruptsThisWeek: number;
  interruptsAvg: number;
  /** 本周缓冲被耗尽的天数 */
  exhaustedDays: number;
}

/** 每周只复盘三个数：计划偏差、插单次数、缓冲耗尽天数 */
export function reviewStats(state: BoardState, items: AitopItem[], anchor: string): ReviewStats {
  const series = weekSeries(state, items, anchor, 4);
  const withPlan = series.filter((w) => w.planned > 0);
  const planDeviation = withPlan.length
    ? withPlan.reduce((s, w) => s + (w.aitop - w.planned) / w.planned, 0) / withPlan.length
    : null;
  const current = series[series.length - 1];
  const days = weekDays(anchor);
  const now = today();
  return {
    planDeviation: planDeviation === null ? null : Math.round(planDeviation * 100) / 100,
    interruptsThisWeek: current?.interrupts ?? 0,
    interruptsAvg: round1(series.reduce((s, w) => s + w.interrupts, 0) / Math.max(1, series.length)),
    exhaustedDays: days.filter(
      (d) => d <= now && bufferConsumed(state, items, d) >= state.capacity.bufferHours,
    ).length,
  };
}

export interface ReconcileRow {
  date: string;
  objectId: string;
  key: string;
  name: string;
  local: number;
  remote: number;
  gap: number;
  /** 当天或次日写回算高置信，隔太久凭记忆补的算低置信 */
  fresh: boolean;
  ageDays: number;
}

/** 本地登记 vs AITOP 登记的对账表 */
export function reconciliation(state: BoardState, items: AitopItem[]): ReconcileRow[] {
  const byId = new Map(items.map((i) => [i.objectId, i]));
  const now = dayjs();
  const rows: ReconcileRow[] = [];
  for (const [date, perItem] of Object.entries(state.logs)) {
    for (const [objectId, local] of Object.entries(perItem)) {
      const item = byId.get(objectId);
      if (!item || local <= 0) continue;
      const remote = itemLoggedOn(item, date);
      const ageDays = Math.max(0, now.diff(dayjs(date), 'day'));
      rows.push({
        date,
        objectId,
        key: item.key,
        name: item.name,
        local,
        remote,
        gap: round1(local - remote),
        fresh: ageDays <= RULES.reconcileFreshDays,
        ageDays,
      });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

/** 用近 4 周实际填报的中位数反推「一天能排多少」，替代写死的 6h */
export function suggestedPlannableHours(items: AitopItem[]): number {
  const weekly = baselineWeeklyHours(items);
  if (!weekly) return RULES.plannableHours;
  const daily = weekly / 5;
  return Math.min(RULES.dayHours, Math.max(4, Math.round(daily * 2) / 2));
}

export interface HeatCell {
  date: string;
  /** AITOP 已登记 */
  hours: number;
  /** 本地登记 */
  local: number;
}

/** 近 N 周每日工时，供热力图用 */
export function hoursHeatmap(state: BoardState, items: AitopItem[], weeks = 12): HeatCell[] {
  const remote = new Map<string, number>();
  for (const item of items) {
    for (const r of item.manHours) remote.set(r.workDate, (remote.get(r.workDate) ?? 0) + r.hours);
  }
  const end = dayjs();
  const start = end.subtract(weeks * 7 - 1, 'day');
  const out: HeatCell[] = [];
  for (let d = start; !d.isAfter(end); d = d.add(1, 'day')) {
    const date = d.format('YYYY-MM-DD');
    out.push({ date, hours: round1(remote.get(date) ?? 0), local: round1(localLoggedOn(state, date)) });
  }
  return out;
}

export interface TypeSlice {
  name: string;
  hours: number;
  share: number;
}

/** 近 N 周工时按事项类型分布 —— 看时间花在哪，不做绩效排名 */
export function typeDistribution(items: AitopItem[], weeks = 4): TypeSlice[] {
  const from = dayjs().subtract(weeks * 7, 'day');
  const buckets = new Map<string, number>();
  let total = 0;
  for (const item of items) {
    let sum = 0;
    for (const r of item.manHours) if (!dayjs(r.workDate).isBefore(from)) sum += r.hours;
    if (sum <= 0) continue;
    const name = item.itemType || '未分类';
    buckets.set(name, (buckets.get(name) ?? 0) + sum);
    total += sum;
  }
  return [...buckets.entries()]
    .map(([name, hours]) => ({ name, hours: round1(hours), share: total ? hours / total : 0 }))
    .sort((a, b) => b.hours - a.hours);
}

export interface BurnPoint {
  date: string;
  label: string;
  /** 按工作日匀速消耗应剩多少 */
  ideal: number;
  /** 实际还剩多少；未来日期为 null */
  actual: number | null;
}

/** 本周缓冲燃尽：理想线 vs 实际线 */
export function bufferBurndown(state: BoardState, items: AitopItem[], days: string[]): BurnPoint[] {
  const total = bufferTotal(state, days);
  const workdays = days.filter((d) => !isWeekend(d));
  const now = today();
  let cumulative = 0;
  return days.map((date) => {
    const elapsed = workdays.filter((w) => w <= date).length;
    const ideal = round1(total * (1 - (workdays.length ? elapsed / workdays.length : 0)));
    let actual: number | null = null;
    if (date <= now) {
      cumulative += bufferConsumed(state, items, date);
      actual = round1(Math.max(0, total - cumulative));
    }
    return { date, label: dayjs(date).format('MM-DD'), ideal, actual };
  });
}
