<script lang="ts" setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { useDark, useToggle } from '@vueuse/core';
import {
  Badge,
  Button,
  Checkbox,
  DropdownMenu,
  Empty,
  Input,
  SegmentedControl,
  Toast,
  TooltipProvider,
} from '@/components/ui';
import type { AitopItem, BoardState, DayItem, Handoff, PlanEntry, Priority, TriageAnswers } from '@/types/aitop';
import {
  CACHE_TTL_MS,
  fetchItemValue,
  fetchItems,
  fetchManHours,
  loadCache,
  loadSettings,
  runItemTransition,
  saveCache,
  saveManHours,
  saveSettings,
  updateItemFields,
  type BoardSettings,
} from '@/services/aitop/source';
import {
  baselineWeeklyHours,
  bumpedAlerts,
  dayLoad,
  estimateCoverage,
  fillRate,
  hoursHeatmap,
  interrupt,
  isClosed,
  isDefect,
  isRestDay,
  itemLoggedOn,
  loadState,
  monthGrid,
  reconciliation,
  reviewStats,
  saveState,
  setLocalLog,
  setPlan,
  today,
  toggleRestDay,
  typeDistribution,
  unloggedEntries,
  weekDays,
  weekSeries,
  wipStatus,
  type DayLoad,
} from '@/services/aitop/plan';
import {
  GOAL,
  clearanceForecast,
  compareForWork,
  isOpen,
  remainingHours,
  todayProgress,
  workReasons,
} from '@/services/aitop/goal';
import {
  checkDailyTotal,
  checkWritable,
  isStatusBlocked,
  requiredStatus,
  type ReconcileItem,
  type WriteCheck,
} from '@/services/aitop/writable';
import type { TransitionOption } from '@/services/aitop/transition';
import AlertsBar from './components/AlertsBar.vue';
import CapacityRings from './components/CapacityRings.vue';
import DonePanel from './components/DonePanel.vue';
import HandoffDialog from './components/HandoffDialog.vue';
import HoursHeatmap from './components/HoursHeatmap.vue';
import HoursTrendChart from './components/HoursTrendChart.vue';
import InterruptDialog from './components/InterruptDialog.vue';
import ItemCard from './components/ItemCard.vue';
import MonthView from './components/MonthView.vue';
import Panel from './components/Panel.vue';
import PendingPanel from './components/PendingPanel.vue';
import ReviewBars from './components/ReviewBars.vue';
import ReviewCard from './components/ReviewCard.vue';
import RulesBar from './components/RulesBar.vue';
import TransitionDialog from './components/TransitionDialog.vue';
import TypeDonut from './components/TypeDonut.vue';
import WeekView from './components/WeekView.vue';

const REPAIR_BOARD =
  'https://aitop.anta.com/ANTA/application-148/proxima/boards/9dc3a2c1-3f0a-4d92-be2d-482e07441a76?component=Default&iql=%27%E4%BF%AE%E5%A4%8D%E4%BA%BA%27%20in%20%5B%22W2025051497%22%5D&pageIndex=1&view=d89og5R7Dz';
const OWNER_BOARD =
  'https://aitop.anta.com/ANTA/application-148/proxima/boards/08ec7614-0e33-460c-9b58-c3e8b3390fa3?board=08ec7614-0e33-460c-9b58-c3e8b3390fa3&component=Hierarchy&iql=%27%E5%BC%80%E5%8F%91%E8%B4%9F%E8%B4%A3%E4%BA%BA%27%20in%20%5B%22W2025051497%22%5D%20order%20by%20%E7%8A%B6%E6%80%81%20asc&pageIndex=1&tenant=ANTA&view=7OH2TdmRoj&workspace=application-148';

const HIDDEN_CHARTS_KEY = 'aitop-board-hidden-charts';

type Ring = {
  label: string;
  value: number;
  max: number;
  unit?: string;
  tone: 'ok' | 'warn' | 'bad';
  hint?: string;
};

const state = reactive<BoardState>(loadState());
const items = ref<AitopItem[]>([]);
const source = ref<'page' | 'proxy' | 'none'>('none');
const error = ref('');
const loading = ref(false);
/** 这次数据是什么时候抓的；缓存命中时沿用缓存的时间 */
const syncedAt = ref(0);
const hoursAvailable = ref(false);
const anchor = ref(today());
const selected = ref(today());
const settings = ref<BoardSettings>({ jobNum: '', workspaceKey: '', workspaceName: '' });
const interruptTarget = ref<AitopItem | null>(null);
const handoffTarget = ref<Entry | null>(null);
const transitionTarget = ref<AitopItem | null>(null);
const transitioning = ref(false);
const copied = ref(false);
const view = ref<string>('week');
const chartTab = ref<string>('trend');
const writingKey = ref('');
const writingAll = ref(false);
function readHiddenCharts(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HIDDEN_CHARTS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

const hiddenCharts = ref<string[]>(readHiddenCharts());
const toast = reactive({
  show: false,
  message: '',
  type: 'success' as 'success' | 'info' | 'warning' | 'error',
});
let toastTimer: ReturnType<typeof setTimeout> | undefined;

const isDark = useDark({ initialValue: 'light' });
const toggleDark = useToggle(isDark);

const VIEW_OPTIONS = [
  { value: 'week', label: '周', icon: 'i-lucide-calendar-days' },
  { value: 'month', label: '月', icon: 'i-lucide-calendar-range' },
];

const CHART_OPTIONS = [
  { value: 'trend', label: '周趋势', icon: 'i-lucide-bar-chart-3' },
  { value: 'heat', label: '工时热力', icon: 'i-lucide-grid-3x3' },
  { value: 'type', label: '类型分布', icon: 'i-lucide-pie-chart' },
  { value: 'rings', label: '进度环', icon: 'i-lucide-gauge' },
  { value: 'review', label: '复盘', icon: 'i-lucide-clipboard-check' },
];

const visibleChartOptions = computed(() => CHART_OPTIONS.filter((o) => !hiddenCharts.value.includes(o.value)));

const TOAST_ICONS = {
  success: 'i-lucide-check-circle-2',
  info: 'i-lucide-info',
  warning: 'i-lucide-triangle-alert',
  error: 'i-lucide-circle-alert',
};

watch(state, () => saveState(state), { deep: true });
// 单选分段控件再点一次会取消选中，别让视图掉成空
watch(view, (v) => {
  if (v !== 'week' && v !== 'month') view.value = 'week';
});
watch(visibleChartOptions, (opts) => {
  if (!opts.some((o) => o.value === chartTab.value)) chartTab.value = opts[0]?.value ?? 'trend';
});
watch(chartTab, (v) => {
  if (!CHART_OPTIONS.some((o) => o.value === v)) chartTab.value = visibleChartOptions.value[0]?.value ?? 'trend';
});
watch(
  hiddenCharts,
  (v) => localStorage.setItem(HIDDEN_CHARTS_KEY, JSON.stringify(v)),
  { deep: true },
);

const todayStr = today();
const byId = computed(() => new Map(items.value.map((i) => [i.objectId, i])));
const days = computed(() => weekDays(anchor.value));
const loads = computed(() => days.value.map((d) => dayLoad(state, items.value, d)));
const weekLoads = computed<Record<string, DayLoad>>(() =>
  Object.fromEntries(days.value.map((d) => [d, dayLoad(state, items.value, d)])),
);

type Entry = { item: AitopItem; entry?: PlanEntry };

/** 在办：名下待处理 + 处理中，这些必须做完；日期不限 */
const openItems = computed(() => items.value.filter(isOpen));

function laneEntries(pred: (e: PlanEntry) => boolean): Entry[] {
  return Object.entries(state.plan)
    .filter(([, e]) => pred(e))
    .map(([objectId, entry]) => ({ item: byId.value.get(objectId), entry }))
    .filter((x): x is Entry => !!x.item && isOpen(x.item))
    .sort((a, b) => compareForWork(a.item, b.item));
}

const entriesByDay = computed<Record<string, Entry[]>>(() =>
  Object.fromEntries(days.value.map((d) => [d, laneEntries((e) => e.date === d && e.lane !== 'resume')])),
);

const todayEntries = computed(() => laneEntries((e) => e.date === todayStr && e.lane !== 'resume'));
const selectedEntries = computed(() => laneEntries((e) => e.date === selected.value && e.lane !== 'resume'));
/** 选中日有工时却没排进当天的事项：临时干的活也得能登记和写回 */
const selectedUnplanned = computed(() => {
  const planned = new Set(selectedEntries.value.map((e) => e.item.objectId));
  return items.value.filter(
    (i) =>
      isOpen(i) &&
      !planned.has(i.objectId) &&
      (itemLoggedOn(i, selected.value) > 0 || (state.logs[selected.value]?.[i.objectId] ?? 0) > 0),
  );
});
/**
 * 待排期：名下在办、但没排到选中日的事项，三类合一
 * 没排过 / 排到了以后 / 被插单顶掉 —— 统一从这里挑，不用再去别的面板找
 */
const backlogAll = computed<Entry[]>(() => {
  const out: Entry[] = [];
  for (const item of openItems.value) {
    const entry = state.plan[item.objectId];
    if (entry && entry.lane !== 'resume' && entry.date === selected.value) continue;
    out.push({ item, entry });
  }
  return out.sort((a, b) => compareForWork(a.item, b.item));
});
const backlog = computed(() => backlogAll.value.slice(0, 60));
const backlogKinds = computed(() => {
  let unplanned = 0;
  let later = 0;
  let bumped = 0;
  for (const e of backlogAll.value) {
    if (!e.entry) unplanned++;
    else if (e.entry.lane === 'resume') bumped++;
    else later++;
  }
  return { unplanned, later, bumped };
});
const backlogHours = computed(() =>
  Math.round(backlogAll.value.reduce((a, e) => a + (remainingHours(e.item) ?? 0), 0) * 10) / 10,
);
const backlogNoEstimate = computed(() => backlogAll.value.filter((e) => remainingHours(e.item) === null).length);
/** 待排期里这条是什么身份：排到了以后，还是被顶掉了 */
function backlogNote(e: Entry): { text: string; warn?: boolean } | undefined {
  if (!e.entry) return undefined;
  if (e.entry.lane === 'resume') return { text: `被顶 ${e.entry.bumpedCount} 次`, warn: true };
  return { text: `已排 ${e.entry.date}` };
}
const tomorrowStr = dayjs(todayStr).add(1, 'day').format('YYYY-MM-DD');
/** 已完成：已处理/已关闭，且还在排期里、当天有工时或近 14 天内收尾的 */
const doneItems = computed(() =>
  items.value
    .filter((i) => {
      if (!isClosed(i)) return false;
      if (state.plan[i.objectId] || itemLoggedOn(i, selected.value) > 0) return true;
      const closedAt = i.actualEnd || i.updatedAt;
      return !!closedAt && dayjs(closedAt).isAfter(dayjs().subtract(14, 'day'));
    })
    .sort((a, b) => (b.actualEnd ?? b.updatedAt ?? '').localeCompare(a.actualEnd ?? a.updatedAt ?? ''))
    .slice(0, 30),
);

const wip = computed(() => wipStatus(state, items.value));
const todayLoad = computed(() => dayLoad(state, items.value, todayStr));
const weekPlanned = computed(() => loads.value.reduce((a, l) => a + l.planned, 0));
const baseline = computed(() => baselineWeeklyHours(items.value));
const fill = computed(() => fillRate(items.value));
const coverage = computed(() => estimateCoverage(items.value));
const reconcile = computed(() => reconciliation(state, items.value));
const weekLabel = computed(() => `${days.value[0]} ~ ${days.value[6]}`);
const periodLabel = computed(() =>
  view.value === 'week' ? weekLabel.value : dayjs(anchor.value).format('YYYY 年 M 月'),
);
const monthCells = computed(() => monthGrid(anchor.value));
const monthLoads = computed(() =>
  Object.fromEntries(monthCells.value.map((c) => [c.date, dayLoad(state, items.value, c.date)])),
);
const planCounts = computed<Record<string, number>>(() => {
  const out: Record<string, number> = {};
  for (const e of Object.values(state.plan)) {
    if (e.lane === 'resume') continue;
    out[e.date] = (out[e.date] ?? 0) + 1;
  }
  return out;
});
const gapByDate = computed<Record<string, number>>(() => {
  const out: Record<string, number> = {};
  for (const row of reconcile.value) {
    if (row.gap <= 0) continue;
    out[row.date] = Math.round(((out[row.date] ?? 0) + row.gap) * 10) / 10;
  }
  return out;
});
const interruptByDate = computed<Record<string, number>>(() => {
  const out: Record<string, number> = {};
  for (const r of state.interrupts) out[r.date] = (out[r.date] ?? 0) + 1;
  return out;
});
const monthTotals = computed(() => {
  const cells = monthCells.value.filter((c) => c.inMonth);
  const sum = (pick: (date: string) => number) =>
    Math.round(cells.reduce((a, c) => a + pick(c.date), 0) * 10) / 10;
  return {
    planned: sum((d) => monthLoads.value[d]?.planned ?? 0),
    aitop: sum((d) => monthLoads.value[d]?.aitopLogged ?? 0),
    local: sum((d) => monthLoads.value[d]?.localLogged ?? 0),
    gap: sum((d) => gapByDate.value[d] ?? 0),
    interrupts: sum((d) => interruptByDate.value[d] ?? 0),
  };
});
/** 日历悬浮详情：每天排了哪些任务/缺陷、当天登记了多少工时 */
const dayItems = computed<Record<string, DayItem[]>>(() => {
  const out: Record<string, DayItem[]> = {};
  const seen = (date: string, objectId: string) => out[date]?.some((x) => x.objectId === objectId) ?? false;
  const push = (date: string, item: AitopItem, entry?: PlanEntry) => {
    (out[date] ??= []).push({
      objectId: item.objectId,
      key: item.key,
      name: item.name || item.key,
      itemType: item.itemType,
      status: item.status,
      defect: isDefect(item),
      appetite: entry?.appetite ?? 0,
      logged: itemLoggedOn(item, date),
      planned: !!entry,
    });
  };
  for (const [objectId, entry] of Object.entries(state.plan)) {
    const item = byId.value.get(objectId);
    if (item && entry.lane !== 'resume') push(entry.date, item, entry);
  }
  for (const item of items.value) {
    for (const r of item.manHours) {
      if (r.hours > 0 && !seen(r.workDate, item.objectId)) push(r.workDate, item);
    }
  }
  for (const [date, per] of Object.entries(state.logs)) {
    for (const [objectId, hours] of Object.entries(per)) {
      if (hours <= 0 || seen(date, objectId)) continue;
      const item = byId.value.get(objectId);
      if (item) push(date, item);
    }
  }
  return out;
});

const clearance = computed(() => clearanceForecast(openItems.value));
const progress = computed(() => todayProgress(todayLoad.value.planned, todayLoad.value.aitopLogged, restToday.value));
/** 下一条该做谁：在办、今天还没排，按「状态 → 严重度 → 快收尾」取第一条 */
const nextUp = computed(() => {
  const plannedToday = new Set(todayEntries.value.map((e) => e.item.objectId));
  const pool = openItems.value.filter((i) => !plannedToday.has(i.objectId)).sort(compareForWork);
  const item = pool.find((i) => remainingHours(i) !== null) ?? pool[0] ?? null;
  return {
    item,
    reasons: item ? workReasons(item) : [],
    needsTransition: item ? needsTransition(item) : false,
  };
});
const bumped = computed(() => bumpedAlerts(state, items.value));
const unlogged = computed(() => unloggedEntries(state, items.value, todayStr));
const restToday = computed(() => isRestDay(state, todayStr));
const selectedRest = computed(() => isRestDay(state, selected.value));

const sourceLabel = computed(() =>
  source.value === 'page' ? '页面接口' : source.value === 'proxy' ? '本地代理' : '未取到数据',
);

const interruptCandidates = computed(() =>
  todayEntries.value.filter((e) => e.item.objectId !== interruptTarget.value?.objectId),
);

const pendingText = computed(() =>
  reconcile.value
    .filter((r) => r.gap > 0)
    .map((p) => `${p.date}\t${p.key}\t${p.name}\t需补登 ${p.gap}h（本地 ${p.local}h / AITOP ${p.remote}h）`)
    .join('\n'),
);

const localHours = (objectId: string) => state.logs[selected.value]?.[objectId] ?? 0;
const remoteHours = (item: AitopItem) => itemLoggedOn(item, selected.value);
const isWriting = (objectId: string, date: string) => writingKey.value === `${date}-${objectId}`;

const reconcileRows = computed<ReconcileItem[]>(() =>
  reconcile.value.map((row) => {
    const item = byId.value.get(row.objectId);
    return {
      ...row,
      check: item ? writeCheck(item, row.date, row.local) : { ok: false, reason: '事项已不在列表里' },
      writing: isWriting(row.objectId, row.date),
    };
  }),
);

const weekPoints = computed(() => weekSeries(state, items.value, anchor.value, 8));
const review = computed(() => reviewStats(state, items.value, anchor.value));
const heatCells = computed(() => hoursHeatmap(state, items.value, 12));
const typeSlices = computed(() => typeDistribution(items.value, 4));
const weekBarsMean = computed(() => {
  const vals = weekPoints.value.map((w) => w.aitop);
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
});
/** 在办事项的估时进度：已干完的 ÷ 估时总量 */
const clearanceProgress = computed(() => {
  let total = 0;
  let done = 0;
  for (const item of openItems.value) {
    const estimate = item.planHours ?? item.aiHours ?? 0;
    total += estimate;
    done += Math.min(estimate, item.doneHours ?? 0);
  }
  return { total: Math.round(total * 10) / 10, done: Math.round(done * 10) / 10 };
});
const rings = computed<Ring[]>(() => {
  const workdays = days.value.filter((d) => ![0, 6].includes(dayjs(d).day()) && !isRestDay(state, d));
  const weekCap = Math.round(workdays.length * GOAL.dailyHours * 10) / 10;
  return [
    {
      label: '今日 8h',
      value: progress.value.planned,
      max: progress.value.target,
      unit: 'h',
      tone: progress.value.tone,
      hint: `已登记 ${progress.value.logged}h`,
    },
    {
      label: '本周',
      value: weekPlanned.value,
      max: weekCap,
      unit: 'h',
      tone: weekPlanned.value > weekCap ? 'warn' : 'ok',
      hint: `${workdays.length} 个工作日 × ${GOAL.dailyHours}h`,
    },
    {
      label: '清空进度',
      value: clearanceProgress.value.done,
      max: clearanceProgress.value.total,
      unit: 'h',
      tone: clearance.value.noEstimate > 0 ? 'warn' : 'ok',
      hint: `还剩 ${clearance.value.hours}h`,
    },
    {
      label: '填报率',
      value: fill.value.filled,
      max: fill.value.total,
      unit: '天',
      tone: fill.value.total > 0 && fill.value.filled / fill.value.total < 0.6 ? 'warn' : 'ok',
      hint: '近 14 个工作日',
    },
  ];
});

function showToast(message: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') {
  toast.message = message;
  toast.type = type;
  toast.show = true;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.show = false), 2600);
}

/** 只差状态就能登工时；已关闭的不用再提示 */
function needsTransition(item: AitopItem): boolean {
  return !isClosed(item) && isStatusBlocked(item);
}

/** 写回前把平台规则在本地拦一遍：接口本身不校验，写出去就是正式工时 */
function writeCheck(item: AitopItem, date: string, hours: number): WriteCheck {
  const base = checkWritable(item, settings.value.jobNum, date, hours);
  return base.ok ? checkDailyTotal(items.value, date, item.objectId, hours) : base;
}

async function writeHours(objectId: string, date: string, hours: number): Promise<boolean> {
  const item = byId.value.get(objectId);
  if (!item) return false;
  const check = writeCheck(item, date, hours);
  if (!check.ok) {
    showToast(check.reason ?? '不能写回', 'warning');
    return false;
  }

  writingKey.value = `${date}-${objectId}`;
  const res = await saveManHours({ objectId, itemTypeId: item.itemTypeId!, workDate: date, hours });
  if (res.ok) {
    const { manHours } = await fetchManHours([objectId]);
    const records = manHours[objectId];
    if (records) {
      items.value = items.value.map((it) => (it.objectId === objectId ? { ...it, manHours: records } : it));
      await persist();
    }
    showToast(`已写回 ${item.key} · ${date} · ${hours}h`);
  } else {
    showToast(`写回失败：${res.error}`, 'error');
  }
  writingKey.value = '';
  return res.ok;
}

async function writeAllPending() {
  const rows = reconcileRows.value.filter((r) => r.gap > 0 && r.check.ok);
  if (!rows.length) return;
  writingAll.value = true;
  let done = 0;
  for (const row of rows) {
    if (await writeHours(row.objectId, row.date, row.local)) done++;
  }
  writingAll.value = false;
  showToast(`写回 ${done}/${rows.length} 条`, done === rows.length ? 'success' : 'warning');
}

async function refresh() {
  loading.value = true;
  const res = await fetchItems();
  items.value = res.items;
  source.value = res.source;
  error.value = res.error ?? '';
  await loadHours();
  syncedAt.value = Date.now();
  await persist();
  loading.value = false;
}

/** 把当前快照存起来：弹窗关掉再开、全屏页重开都直接用它 */
async function persist() {
  await saveCache({ at: syncedAt.value || Date.now(), source: source.value, items: items.value });
}

/** 工时明细按事项逐条取：未关闭的、近期有更新的、已排期或本地记过的 */
function hoursTargets(): string[] {
  const cutoff = dayjs().subtract(120, 'day');
  return items.value
    .filter((item) => {
      if (state.plan[item.objectId]) return true;
      if (Object.values(state.logs).some((per) => per[item.objectId] != null)) return true;
      if (!isClosed(item)) return true;
      return !!item.updatedAt && dayjs(item.updatedAt).isAfter(cutoff);
    })
    .map((item) => item.objectId);
}

async function loadHours() {
  const ids = hoursTargets();
  if (ids.length === 0) {
    hoursAvailable.value = items.value.some((i) => i.manHours.length > 0);
    return;
  }
  const { ok, manHours } = await fetchManHours(ids);
  if (Object.keys(manHours).length) {
    items.value = items.value.map((it) => {
      const hours = manHours[it.objectId];
      return hours ? { ...it, manHours: hours } : it;
    });
  }
  hoursAvailable.value = ok || items.value.some((i) => i.manHours.length > 0);
}

function planTo(objectId: string, date: string) {
  setPlan(state, objectId, { date, lane: date === todayStr ? 'doing' : 'backlog' });
}

function logHours(objectId: string, delta: number) {
  setLocalLog(state, selected.value, objectId, Math.max(0, localHours(objectId) + delta));
}

function unplan(objectId: string) {
  delete state.plan[objectId];
}

function restore(objectId: string) {
  setPlan(state, objectId, { date: todayStr, lane: 'doing' });
}

function setReason(objectId: string, reason: string) {
  setPlan(state, objectId, { reason });
}

/** 按「状态 → 严重度 → 快收尾」把今天补到 8h：只排不拦，超了也只是提醒 */
function fillToday() {
  if (restToday.value) {
    showToast('今天是休息日，不排活', 'warning');
    return;
  }
  let planned = todayLoad.value.planned;
  let added = 0;
  const plannedToday = new Set(todayEntries.value.map((e) => e.item.objectId));
  for (const item of openItems.value.filter((i) => !plannedToday.has(i.objectId)).sort(compareForWork)) {
    const room = GOAL.dailyHours - planned;
    if (room <= 0) break;
    const rest = remainingHours(item);
    if (rest === 0) continue;
    const appetite = Math.round(Math.max(0.5, Math.min(room, 2, rest ?? 1)) * 10) / 10;
    setPlan(state, item.objectId, { date: todayStr, lane: 'doing', appetite });
    planned = Math.round((planned + appetite) * 10) / 10;
    added++;
  }
  showToast(added ? `按规则补了 ${added} 条，今天排到 ${planned}h` : '今天已排满，或没有可排的活', added ? 'success' : 'info');
}

function toggleRest() {
  const was = selectedRest.value;
  toggleRestDay(state, selected.value);
  showToast(was ? `${selected.value} 已恢复为工作日` : `${selected.value} 已标记为休息日`);
}

function confirmInterrupt(payload: {
  priority: Priority;
  bumpedObjectId: string;
  nextStep: string;
  appetite: number;
  triage: TriageAnswers;
  score: number;
  handoff?: Handoff;
}) {
  if (!interruptTarget.value) return;
  interrupt(
    state,
    { objectId: interruptTarget.value.objectId, date: todayStr, appetite: payload.appetite, priority: payload.priority },
    payload.bumpedObjectId,
    payload.nextStep,
    { triage: payload.triage, score: payload.score, handoff: payload.handoff },
  );
  interruptTarget.value = null;
  showToast('已插单：被顶的那条进了「待恢复」，回来先做的那一步已记下');
}

function saveHandoff(handoff: Handoff) {
  const target = handoffTarget.value;
  if (!target) return;
  setPlan(state, target.item.objectId, { handoff });
  handoffTarget.value = null;
  showToast(`已保存 ${target.item.key} 的交接单`);
}

/** 状态扭转：待处理不扭到处理中就登不了工时，所以它是主流程的一环 */
async function confirmTransition(payload: { workflowId: string; option: TransitionOption }) {
  const item = transitionTarget.value;
  if (!item?.statusId) return;
  transitioning.value = true;

  // 流转规则要求「实际开始时间」必填：缺了先补当前时刻，只写此刻、不写未来
  if (!item.actualStart) {
    const now = Date.now();
    const patch = await updateItemFields({
      objectId: item.objectId,
      values: { Actual_start_time: now },
    });
    if (!patch.ok) {
      transitioning.value = false;
      showToast(`补实际开始时间失败：${patch.error}`, 'error');
      return;
    }
    const landed = await fetchItemValue(item.objectId, 'Actual_start_time');
    if (!landed.ok || landed.value == null) {
      transitioning.value = false;
      showToast(`实际开始时间没写进去：${landed.error ?? '接口返回成功但字段仍为空'}`, 'error');
      return;
    }
    const startedAt = dayjs(now).format('YYYY-MM-DD');
    items.value = items.value.map((it) =>
      it.objectId === item.objectId ? { ...it, actualStart: startedAt } : it,
    );
    await persist();
  }

  const res = await runItemTransition({
    itemId: item.objectId,
    workflowId: payload.workflowId,
    currentState: item.statusId,
    transition: payload.option.name,
  });
  transitioning.value = false;
  if (!res.ok) {
    showToast(`扭转失败：${res.error}`, 'error');
    return;
  }
  const next = res.status;
  items.value = items.value.map((it) =>
    it.objectId === item.objectId
      ? {
          ...it,
          status: next?.name ?? payload.option.targetName,
          statusId: next?.objectId ?? payload.option.targetId,
          statusType: next?.type ?? payload.option.targetType ?? it.statusType,
        }
      : it,
  );
  transitionTarget.value = null;
  await persist();
  showToast(`${item.key} 已扭到「${next?.name ?? payload.option.targetName}」`);
}

async function copyPending() {
  await navigator.clipboard.writeText(pendingText.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1600);
}

async function saveSetting() {
  await saveSettings(settings.value);
  await refresh();
}

function toggleChart(value: string) {
  const i = hiddenCharts.value.indexOf(value);
  if (i >= 0) hiddenCharts.value.splice(i, 1);
  else if (hiddenCharts.value.length < CHART_OPTIONS.length - 1) hiddenCharts.value.push(value);
}

function shiftPeriod(n: number) {
  const unit = view.value === 'week' ? 'week' : 'month';
  anchor.value = dayjs(anchor.value).add(n, unit).format('YYYY-MM-DD');
}

function goToday() {
  anchor.value = today();
  selected.value = today();
}

/** 选中某天；月视图点到别的月份时把月份一起翻过去 */
function selectDate(date: string) {
  selected.value = date;
  if (view.value === 'month' && dayjs(date).month() !== dayjs(anchor.value).month()) anchor.value = date;
}

function openBoard(url: string) {
  window.open(url, '_blank', 'noopener');
}

onMounted(async () => {
  settings.value = await loadSettings();
  const cache = await loadCache();
  if (cache) {
    items.value = cache.items;
    source.value = cache.source;
    syncedAt.value = cache.at;
    hoursAvailable.value = cache.items.some((i) => i.manHours.length > 0);
  }
  // 缓存还新鲜就直接用，不重复抓；过期或没有缓存才去取数
  if (!cache || Date.now() - cache.at > CACHE_TTL_MS) await refresh();
});
</script>

<template>
  <TooltipProvider>
    <div class="qoder-shell min-h-screen transition-colors duration-200">
      <div class="mx-auto flex w-full max-w-[1440px] flex-col gap-3 p-4">
        <header class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2">
            <div class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
              <i class="i-lucide-calendar-clock h-4 w-4" />
            </div>
            <div class="min-w-0">
              <h1 class="truncate text-base font-bold tracking-tight">AITOP 工时看板</h1>
              <p class="truncate text-[11px] opacity-55">
                规划与本地工时存在本机；写回 AITOP 前先按平台规则校验，不合规的不给写
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <Badge
              :variant="source === 'page' ? 'success' : source === 'proxy' ? 'warning' : 'secondary'"
              class="font-mono"
            >
              {{ sourceLabel }}
            </Badge>
            <Button
              variant="secondary"
              size="sm"
              icon="i-lucide-refresh-cw"
              class="!h-7 !rounded-lg !text-[11px]"
              :disabled="loading"
              @click="refresh"
            >
              {{ loading ? '加载中…' : '刷新' }}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
              @click="toggleDark()"
            />
            <Button
              variant="secondary"
              size="sm"
              icon="i-lucide-external-link"
              class="!h-7 !rounded-lg !text-[11px]"
              @click="openBoard(REPAIR_BOARD)"
            >
              打开缺陷看板
            </Button>
          </div>
        </header>

        <Panel v-if="error" title="取数失败" icon="i-lucide-triangle-alert">
          <p class="text-xs">{{ error }}</p>
          <p class="mt-2 text-[11px] opacity-60">
            看板用你浏览器里的 AITOP 登录态取数。打开下面任一看板页（保持登录）即可，登录态会被记住，之后不开着 AITOP 也能刷新。
          </p>
          <div class="mt-2 flex gap-2">
            <Button variant="secondary" size="sm" icon="i-lucide-bug" @click="openBoard(REPAIR_BOARD)">我修的缺陷</Button>
            <Button variant="secondary" size="sm" icon="i-lucide-list-checks" @click="openBoard(OWNER_BOARD)">
              我负责的事项
            </Button>
          </div>
        </Panel>

        <RulesBar
          :open="{ count: clearance.count, hours: clearance.hours, pendingCount: clearance.pendingCount, noEstimate: clearance.noEstimate }"
          :progress="progress"
          :clearance="clearance"
          :next="nextUp"
          :wip="wip"
          :fill="fill"
          :coverage="coverage"
          :hours-available="hoursAvailable"
          :rest-today="restToday"
          @plan-today="(id) => planTo(id, todayStr)"
          @transition="(id) => (transitionTarget = byId.get(id) ?? null)"
        />

        <AlertsBar
          :bumped="bumped"
          :unlogged="unlogged"
          @today="goToday"
          @restore="restore"
          @remove="unplan"
        />

        <section class="grid grid-cols-1 items-start gap-3 lg:grid-cols-3">
          <Panel
            class="lg:col-span-2"
            title="待排期"
            :description="`${backlogAll.length} 条 · 没排 ${backlogKinds.unplanned} / 排到以后 ${backlogKinds.later} / 被顶 ${backlogKinds.bumped}${backlogAll.length > 60 ? '（显示前 60）' : ''}`"
            icon="i-lucide-inbox"
            content-class="flex flex-col gap-2 max-h-[520px] overflow-y-auto"
          >
            <template #extra>
              <Badge variant="secondary" class="font-mono !text-[10px]">待做 {{ backlogHours }}h</Badge>
              <Badge v-if="backlogNoEstimate" variant="warning" class="!text-[10px]">
                {{ backlogNoEstimate }} 条没估时
              </Badge>
              <Button
                variant="secondary"
                size="sm"
                icon="i-lucide-list-plus"
                class="!h-7 !rounded-lg !text-[11px]"
                :disabled="restToday || !backlogAll.length"
                @click="fillToday"
              >
                补满今天
              </Button>
            </template>
            <ItemCard
              v-for="e in backlog"
              :key="e.item.objectId"
              :item="e.item"
              :entry="e.entry"
              :plan-note="backlogNote(e)"
              :local-hours="localHours(e.item.objectId)"
              :remote-hours="remoteHours(e.item)"
              :date-label="selected"
              :write-check="writeCheck(e.item, selected, localHours(e.item.objectId))"
              :writing="isWriting(e.item.objectId, selected)"
              :status-blocked="needsTransition(e.item)"
              :required-status="requiredStatus(e.item)"
              @log="(d) => logHours(e.item.objectId, d)"
              @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
              @reason="(t) => setReason(e.item.objectId, t)"
              @transition="transitionTarget = e.item"
            >
              <template #actions>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="i-lucide-calendar-plus"
                  @click="planTo(e.item.objectId, selected)"
                >
                  {{ selected === todayStr ? '排今天' : `排到 ${selected}` }}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="i-lucide-calendar-arrow-up"
                  @click="planTo(e.item.objectId, tomorrowStr)"
                >
                  排明天
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon="i-lucide-zap"
                  :disabled="!interruptCandidates.length"
                  title="插单要先顶掉今天已排的一条；今天还没排活时用不上"
                  @click="interruptTarget = e.item"
                >
                  插单
                </Button>
                <Button
                  v-if="e.entry?.lane === 'resume' || e.entry?.handoff"
                  variant="ghost"
                  size="sm"
                  icon="i-lucide-file-text"
                  @click="handoffTarget = e"
                >
                  交接单
                </Button>
                <Button v-if="e.entry" variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">
                  移出排期
                </Button>
              </template>
            </ItemCard>
            <Empty
              v-if="!backlog.length"
              icon="i-lucide-inbox"
              title="没有待排期的事项"
              description="名下在办的都排到选中日了"
            />
          </Panel>

          <PendingPanel
            :items="reconcileRows"
            :hours-available="hoursAvailable"
            :copied="copied"
            :writing-all="writingAll"
            @copy="copyPending"
            @write="(row) => writeHours(row.objectId, row.date, row.local)"
            @write-all="writeAllPending"
          />
        </section>

        <Panel title="排期日历" icon="i-lucide-calendar-days" :description="`登记目标日 ${selected}`">
          <template #extra>
            <div class="flex flex-wrap items-center gap-1.5">
              <Button variant="ghost" size="icon-sm" icon="i-lucide-chevron-left" @click="shiftPeriod(-1)" />
              <span class="font-mono text-[11px] opacity-70">{{ periodLabel }}</span>
              <Button variant="ghost" size="icon-sm" icon="i-lucide-chevron-right" @click="shiftPeriod(1)" />
              <Button variant="secondary" size="sm" class="!h-7 !rounded-lg !text-[11px]" @click="goToday">
                今天
              </Button>
              <SegmentedControl v-model="view" class="w-24" :options="VIEW_OPTIONS" />
              <Button
                variant="ghost"
                size="sm"
                class="!h-7 !rounded-lg !text-[11px]"
                :icon="selectedRest ? 'i-lucide-sun' : 'i-lucide-moon'"
                @click="toggleRest"
              >
                {{ selectedRest ? '取消休息日' : '标记休息日' }}
              </Button>
            </div>
          </template>

          <WeekView
            v-if="view === 'week'"
            :days="days"
            :loads="weekLoads"
            :entries="entriesByDay"
            :day-items="dayItems"
            :gaps="gapByDate"
            :interrupts="interruptByDate"
            :rest-days="state.restDays"
            :selected="selected"
            :today-str="todayStr"
            @select="selectDate"
          />
          <MonthView
            v-else
            :cells="monthCells"
            :loads="monthLoads"
            :counts="planCounts"
            :gaps="gapByDate"
            :interrupts="interruptByDate"
            :totals="monthTotals"
            :day-items="dayItems"
            :rest-days="state.restDays"
            :selected="selected"
            :today-str="todayStr"
            @select="selectDate"
          />
        </Panel>

        <section class="grid grid-cols-1 items-start gap-3 lg:grid-cols-3">
          <Panel
            :title="selected === todayStr ? '今日在做' : `${selected} 已排`"
            :description="`${selectedEntries.length} 条`"
            icon="i-lucide-play"
            content-class="flex flex-col gap-2"
          >
            <ItemCard
              v-for="e in selectedEntries"
              :key="e.item.objectId"
              :item="e.item"
              :entry="e.entry"
              :local-hours="localHours(e.item.objectId)"
              :remote-hours="remoteHours(e.item)"
              :date-label="selected"
              :write-check="writeCheck(e.item, selected, localHours(e.item.objectId))"
              :writing="isWriting(e.item.objectId, selected)"
              :status-blocked="needsTransition(e.item)"
              :required-status="requiredStatus(e.item)"
              @log="(d) => logHours(e.item.objectId, d)"
              @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
              @reason="(t) => setReason(e.item.objectId, t)"
              @transition="transitionTarget = e.item"
            >
              <template #actions>
                <Button variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">移出</Button>
              </template>
            </ItemCard>
            <Empty
              v-if="!selectedEntries.length"
              icon="i-lucide-sun"
              :title="selected === todayStr ? '今天还没排活' : '这一天还没排活'"
              description="从下面「待排期」里挑一条排到这一天"
            />

            <div v-if="selectedUnplanned.length" class="mt-1 flex flex-col gap-2">
              <span class="text-[11px] opacity-55">当天有工时但没排期</span>
              <ItemCard
                v-for="item in selectedUnplanned"
                :key="item.objectId"
                :item="item"
                :local-hours="localHours(item.objectId)"
                :remote-hours="remoteHours(item)"
                :date-label="selected"
                :write-check="writeCheck(item, selected, localHours(item.objectId))"
                :writing="isWriting(item.objectId, selected)"
                :status-blocked="needsTransition(item)"
                :required-status="requiredStatus(item)"
                @log="(d) => logHours(item.objectId, d)"
                @write="writeHours(item.objectId, selected, localHours(item.objectId))"
                @transition="transitionTarget = item"
              >
                <template #actions>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="i-lucide-calendar-plus"
                    @click="planTo(item.objectId, selected)"
                  >
                    排进当天
                  </Button>
                </template>
              </ItemCard>
            </div>
          </Panel>

          <Panel
            title="待恢复"
            description="被顶掉、留了下一步"
            icon="i-lucide-rotate-ccw"
            content-class="flex flex-col gap-2"
          >
            <ItemCard
              v-for="e in resumeEntries"
              :key="e.item.objectId"
              :item="e.item"
              :entry="e.entry"
              :local-hours="localHours(e.item.objectId)"
              :remote-hours="remoteHours(e.item)"
              :date-label="selected"
              :write-check="writeCheck(e.item, selected, localHours(e.item.objectId))"
              :writing="isWriting(e.item.objectId, selected)"
              :status-blocked="needsTransition(e.item)"
              :required-status="requiredStatus(e.item)"
              @log="(d) => logHours(e.item.objectId, d)"
              @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
              @reason="(t) => setReason(e.item.objectId, t)"
              @transition="transitionTarget = e.item"
            >
              <template #actions>
                <Button variant="secondary" size="sm" icon="i-lucide-undo-2" @click="restore(e.item.objectId)">
                  恢复今天
                </Button>
                <Button variant="ghost" size="sm" icon="i-lucide-file-text" @click="handoffTarget = e">交接单</Button>
                <Button variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">移出</Button>
              </template>
            </ItemCard>
            <Empty v-if="!resumeEntries.length" icon="i-lucide-check" title="没有被顶掉的活" />
          </Panel>

          <Panel
            :title="selected === todayStr ? '已排未来' : `${selected} 之后`"
            :description="`${futureEntries.length} 条`"
            icon="i-lucide-calendar-days"
            content-class="flex flex-col gap-2"
          >
            <ItemCard
              v-for="e in futureEntries"
              :key="e.item.objectId"
              :item="e.item"
              :entry="e.entry"
              :local-hours="localHours(e.item.objectId)"
              :remote-hours="remoteHours(e.item)"
              :date-label="selected"
              :write-check="writeCheck(e.item, selected, localHours(e.item.objectId))"
              :writing="isWriting(e.item.objectId, selected)"
              :status-blocked="needsTransition(e.item)"
              :required-status="requiredStatus(e.item)"
              @log="(d) => logHours(e.item.objectId, d)"
              @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
              @reason="(t) => setReason(e.item.objectId, t)"
              @transition="transitionTarget = e.item"
            >
              <template #actions>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="i-lucide-arrow-right-to-line"
                  @click="planTo(e.item.objectId, selected)"
                >
                  {{ selected === todayStr ? '提到今天' : '提到选中日' }}
                </Button>
                <Button variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">移出</Button>
              </template>
            </ItemCard>
            <Empty v-if="!futureEntries.length" icon="i-lucide-calendar" title="未来几天还没排" />
          </Panel>
        </section>

        <section class="grid grid-cols-1 items-start gap-3 lg:grid-cols-3">
          <Panel
            class="lg:col-span-2"
            title="待排期"
            :description="`${unplannedAll.length} 条 · 按「状态 → 严重度 → 快收尾」排${unplannedAll.length > 40 ? '（显示前 40）' : ''}`"
            icon="i-lucide-inbox"
            content-class="flex flex-col gap-2 max-h-[520px] overflow-y-auto"
          >
            <template #extra>
              <Badge variant="secondary" class="font-mono !text-[10px]">待做 {{ unplannedHours }}h</Badge>
              <Badge v-if="unplannedNoEstimate" variant="warning" class="!text-[10px]">
                {{ unplannedNoEstimate }} 条没估时
              </Badge>
              <Button
                variant="secondary"
                size="sm"
                icon="i-lucide-list-plus"
                class="!h-7 !rounded-lg !text-[11px]"
                :disabled="restToday || !unplannedAll.length"
                @click="fillToday"
              >
                补满今天
              </Button>
            </template>
            <ItemCard
              v-for="item in unplanned"
              :key="item.objectId"
              :item="item"
              :local-hours="localHours(item.objectId)"
              :remote-hours="remoteHours(item)"
              :date-label="selected"
              :write-check="writeCheck(item, selected, localHours(item.objectId))"
              :writing="isWriting(item.objectId, selected)"
              :status-blocked="needsTransition(item)"
              :required-status="requiredStatus(item)"
              @log="(d) => logHours(item.objectId, d)"
              @write="writeHours(item.objectId, selected, localHours(item.objectId))"
              @transition="transitionTarget = item"
            >
              <template #actions>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="i-lucide-calendar-plus"
                  @click="planTo(item.objectId, selected)"
                >
                  {{ selected === todayStr ? '排今天' : `排到 ${selected}` }}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon="i-lucide-calendar-arrow-up"
                  @click="planTo(item.objectId, dayjs(todayStr).add(1, 'day').format('YYYY-MM-DD'))"
                >
                  排明天
                </Button>
                <Button variant="outline" size="sm" icon="i-lucide-zap" @click="interruptTarget = item">插单</Button>
              </template>
            </ItemCard>
            <Empty v-if="!unplanned.length" icon="i-lucide-inbox" title="没有待排期的事项" />
          </Panel>

          <PendingPanel
            :items="reconcileRows"
            :hours-available="hoursAvailable"
            :copied="copied"
            :writing-all="writingAll"
            @copy="copyPending"
            @write="(row) => writeHours(row.objectId, row.date, row.local)"
            @write-all="writeAllPending"
          />
        </section>

        <section class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <SegmentedControl v-model="chartTab" class="!w-auto" :options="visibleChartOptions" />
              <DropdownMenu align="end">
                <template #trigger>
                  <Button variant="secondary" size="icon-sm" icon="i-lucide-layout-grid" />
                </template>
                <div class="px-2.5 py-1 text-[11px] font-semibold opacity-55">想看哪些面板</div>
                <div
                  v-for="opt in CHART_OPTIONS"
                  :key="opt.value"
                  class="flex cursor-pointer items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                  @click="toggleChart(opt.value)"
                >
                  <Checkbox
                    :model-value="!hiddenCharts.includes(opt.value)"
                    @click.stop
                    @update:model-value="toggleChart(opt.value)"
                  />
                  <span>{{ opt.label }}</span>
                </div>
              </DropdownMenu>
            </div>
            <span class="text-[11px] opacity-55">热力图看填报连续性；类型分布看时间花在哪</span>
          </div>

          <Panel
            v-if="chartTab === 'trend'"
            title="周趋势（近 8 周）"
            description="计划 / AITOP 实际 / 本地登记；红点数字是当周插单次数"
            icon="i-lucide-bar-chart-3"
          >
            <HoursTrendChart :weeks="weekPoints" :baseline="baseline" />
          </Panel>

          <Panel
            v-else-if="chartTab === 'heat'"
            title="工时热力（近 12 周）"
            description="颜色越深当天登记越多；红色是超 10h 的那天"
            icon="i-lucide-grid-3x3"
          >
            <HoursHeatmap :cells="heatCells" />
          </Panel>

          <Panel
            v-else-if="chartTab === 'type'"
            title="类型分布（近 4 周）"
            description="看时间花在哪类事项上，不做绩效排名"
            icon="i-lucide-pie-chart"
          >
            <TypeDonut :slices="typeSlices" />
          </Panel>

          <Panel
            v-else-if="chartTab === 'rings'"
            title="进度环"
            description="今日 8h、本周、清空进度与填报率"
            icon="i-lucide-gauge"
          >
            <CapacityRings :rings="rings" />
          </Panel>

          <Panel v-else title="复盘" description="只跟自己比，不做排名" icon="i-lucide-clipboard-check">
            <ReviewCard :stats="review" />
            <ReviewBars class="mt-3" :weeks="weekPoints" :mean="weekBarsMean" />
          </Panel>
        </section>

        <Panel title="数据源设置" description="改完保存会重新取数" icon="i-lucide-settings-2">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <div class="mb-1 text-[11px] opacity-60">工号</div>
              <Input v-model="settings.jobNum" placeholder="W2025051497" />
            </div>
            <div>
              <div class="mb-1 text-[11px] opacity-60">空间 Key</div>
              <Input v-model="settings.workspaceKey" placeholder="application-148" />
            </div>
            <div>
              <div class="mb-1 text-[11px] opacity-60">空间名称（IQL 用）</div>
              <Input v-model="settings.workspaceName" placeholder="质量管理系统迭代项目" />
            </div>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span class="text-[11px] opacity-60">
              每天排满 {{ GOAL.dailyHours }}h，{{ GOAL.dailyMax }}h 是软上限：只提醒，不拦
            </span>
            <Button variant="primary" size="sm" icon="i-lucide-save" @click="saveSetting">保存并刷新</Button>
          </div>
        </Panel>
      </div>

      <InterruptDialog
        :open="!!interruptTarget"
        :incoming="interruptTarget"
        :candidates="interruptCandidates"
        :today-planned="todayLoad.planned"
        @update:open="(v) => !v && (interruptTarget = null)"
        @confirm="confirmInterrupt"
      />

      <HandoffDialog
        :open="!!handoffTarget"
        :item="handoffTarget?.item ?? null"
        :entry="handoffTarget?.entry ?? null"
        @update:open="(v) => !v && (handoffTarget = null)"
        @save="saveHandoff"
      />

      <TransitionDialog
        :open="!!transitionTarget"
        :item="transitionTarget"
        :required-status="transitionTarget ? requiredStatus(transitionTarget) : undefined"
        :running="transitioning"
        @update:open="(v) => !v && (transitionTarget = null)"
        @confirm="confirmTransition"
        @open-aitop="openBoard(REPAIR_BOARD)"
      />

      <Toast :show="toast.show" :message="toast.message" :type="toast.type" :icon="TOAST_ICONS[toast.type]" />
    </div>
  </TooltipProvider>
</template>
