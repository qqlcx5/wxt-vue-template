<script lang="ts" setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { Badge, Button, Card, Empty, Input, SegmentedControl, Toast } from '@/components/ui';
import type { AitopItem, BoardState, Handoff, PlanEntry, Priority, TriageAnswers } from '@/types/aitop';
import {
  fetchItems,
  fetchManHours,
  loadSettings,
  saveManHours,
  saveSettings,
  type BoardSettings,
} from '@/services/aitop/source';
import {
  RULES,
  baselineWeeklyHours,
  bufferConsumed,
  bufferTotal,
  dayLoad,
  estimateCoverage,
  feverSeries,
  fillRate,
  interrupt,
  isClosed,
  itemLoggedOn,
  loadState,
  monthGrid,
  reconciliation,
  reviewStats,
  saveState,
  setLocalLog,
  setPlan,
  suggestedPlannableHours,
  today,
  tokensLeft,
  weekDays,
  weekSeries,
  wipStatus,
} from '@/services/aitop/plan';
import {
  checkDailyTotal,
  checkWritable,
  type ReconcileItem,
  type WriteCheck,
} from '@/services/aitop/writable';
import DayColumn from './components/DayColumn.vue';
import FeverChart from './components/FeverChart.vue';
import HandoffDialog from './components/HandoffDialog.vue';
import HoursTrendChart from './components/HoursTrendChart.vue';
import InterruptDialog from './components/InterruptDialog.vue';
import ItemCard from './components/ItemCard.vue';
import MonthView from './components/MonthView.vue';
import PendingPanel from './components/PendingPanel.vue';
import ReviewCard from './components/ReviewCard.vue';
import RulesBar from './components/RulesBar.vue';

const REPAIR_BOARD =
  'https://aitop.anta.com/ANTA/application-148/proxima/boards/9dc3a2c1-3f0a-4d92-be2d-482e07441a76?component=Default&iql=%27%E4%BF%AE%E5%A4%8D%E4%BA%BA%27%20in%20%5B%22W2025051497%22%5D&pageIndex=1&view=d89og5R7Dz';
const OWNER_BOARD =
  'https://aitop.anta.com/ANTA/application-148/proxima/boards/08ec7614-0e33-460c-9b58-c3e8b3390fa3?component=Hierarchy&iql=%27%E8%B4%9F%E8%B4%A3%E4%BA%BA%27%20in%20%5B%22W2025051497%22%5D&pageIndex=1&view=7OH2TdmRoj';

const state = reactive<BoardState>(loadState());
const items = ref<AitopItem[]>([]);
const source = ref<'page' | 'proxy' | 'none'>('none');
const error = ref('');
const loading = ref(false);
const hoursAvailable = ref(false);
const anchor = ref(today());
const selected = ref(today());
const settings = ref<BoardSettings>({ jobNum: '', workspaceKey: '', workspaceName: '' });
const interruptTarget = ref<AitopItem | null>(null);
const handoffTarget = ref<Entry | null>(null);
const copied = ref(false);
const view = ref<string>('week');
const chartTab = ref<string>('fever');
const writingKey = ref('');
const writingAll = ref(false);
const toast = reactive({
  show: false,
  message: '',
  type: 'success' as 'success' | 'info' | 'warning' | 'error',
});
let toastTimer: ReturnType<typeof setTimeout> | undefined;

const VIEW_OPTIONS = [
  { value: 'week', label: '周', icon: 'i-lucide-calendar-days' },
  { value: 'month', label: '月', icon: 'i-lucide-calendar-range' },
];

const CHART_OPTIONS = [
  { value: 'fever', label: '缓冲体温', icon: 'i-lucide-thermometer' },
  { value: 'trend', label: '周趋势', icon: 'i-lucide-bar-chart-3' },
  { value: 'review', label: '复盘', icon: 'i-lucide-clipboard-check' },
];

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
watch(chartTab, (v) => {
  if (!CHART_OPTIONS.some((o) => o.value === v)) chartTab.value = 'fever';
});

const todayStr = today();
const byId = computed(() => new Map(items.value.map((i) => [i.objectId, i])));
const days = computed(() => weekDays(anchor.value));
const loads = computed(() => days.value.map((d) => dayLoad(state, items.value, d)));

type Entry = { item: AitopItem; entry: PlanEntry };

function laneEntries(pred: (e: PlanEntry) => boolean): Entry[] {
  return Object.entries(state.plan)
    .filter(([, e]) => pred(e))
    .map(([objectId, entry]) => ({ item: byId.value.get(objectId), entry }))
    .filter((x): x is Entry => !!x.item);
}

const entriesByDay = computed<Record<string, Entry[]>>(() =>
  Object.fromEntries(days.value.map((d) => [d, laneEntries((e) => e.date === d && e.lane !== 'resume')])),
);

const todayEntries = computed(() => laneEntries((e) => e.date === todayStr && e.lane !== 'resume'));
const resumeEntries = computed(() => laneEntries((e) => e.lane === 'resume'));
const futureEntries = computed(() => laneEntries((e) => e.lane !== 'resume' && e.date > todayStr));
const unplanned = computed(() =>
  items.value
    .filter((i) => !state.plan[i.objectId] && !isClosed(i))
    .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    .slice(0, 40),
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

const tokens = computed(() => tokensLeft(state, todayStr));
const suggestedPlannable = computed(() => suggestedPlannableHours(items.value));
const feverPoints = computed(() => feverSeries(state, items.value, days.value));
const weekBufferTotal = computed(() => bufferTotal(state, days.value));
const weekBufferConsumed = computed(() =>
  Math.round(days.value.reduce((s, d) => s + bufferConsumed(state, items.value, d), 0) * 10) / 10,
);
const feverZoneNow = computed(() => feverPoints.value[feverPoints.value.length - 1]?.zone ?? 'green');
const weekPoints = computed(() => weekSeries(state, items.value, anchor.value, 8));
const review = computed(() => reviewStats(state, items.value, anchor.value));

function showToast(message: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') {
  toast.message = message;
  toast.type = type;
  toast.show = true;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.show = false), 2600);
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
  loading.value = false;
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

function confirmInterrupt(payload: {
  priority: Priority;
  bumpedObjectId: string;
  nextStep: string;
  appetite: number;
  triage: TriageAnswers;
  score: number;
  overrode: boolean;
  handoff?: Handoff;
}) {
  if (!interruptTarget.value) return;
  interrupt(
    state,
    { objectId: interruptTarget.value.objectId, date: todayStr, appetite: payload.appetite, priority: payload.priority },
    payload.bumpedObjectId,
    payload.nextStep,
    { triage: payload.triage, score: payload.score, overrode: payload.overrode, handoff: payload.handoff },
  );
  interruptTarget.value = null;
  showToast(
    payload.overrode ? '已插单（记为例外）' : `已插单，今日令牌剩 ${tokensLeft(state, todayStr)}`,
    payload.overrode ? 'warning' : 'success',
  );
}

function saveHandoff(handoff: Handoff) {
  const target = handoffTarget.value;
  if (!target) return;
  setPlan(state, target.item.objectId, { handoff });
  handoffTarget.value = null;
  showToast(`已保存 ${target.item.key} 的交接单`);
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

function shiftPeriod(n: number) {
  const unit = view.value === 'week' ? 'week' : 'month';
  anchor.value = dayjs(anchor.value).add(n, unit).format('YYYY-MM-DD');
}

function goToday() {
  anchor.value = today();
  selected.value = today();
}

function openBoard(url: string) {
  window.open(url, '_blank', 'noopener');
}

onMounted(async () => {
  settings.value = await loadSettings();
  await refresh();
});
</script>

<template>
  <div class="min-h-screen bg-[#f5f5f7] dark:bg-black text-neutral-900 dark:text-neutral-100">
    <div class="mx-auto flex max-w-[1440px] flex-col gap-4 p-5">
      <header class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-2xl bg-apple-blue/10 text-apple-blue">
            <i class="i-lucide-calendar-clock text-lg" />
          </div>
          <div>
            <h1 class="text-base font-semibold tracking-tight">AITOP 工时看板</h1>
            <p class="text-[11px] text-neutral-500">
              规划与本地工时存在本机；写回 AITOP 前先按平台规则校验，不合规的不给写
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <Badge :variant="source === 'page' ? 'success' : source === 'proxy' ? 'warning' : 'secondary'">
            {{ sourceLabel }}
          </Badge>
          <Button variant="secondary" size="sm" icon="i-lucide-refresh-cw" :disabled="loading" @click="refresh">
            {{ loading ? '加载中…' : '刷新' }}
          </Button>
          <Button variant="ghost" size="sm" icon="i-lucide-external-link" @click="openBoard(REPAIR_BOARD)">
            打开缺陷看板
          </Button>
        </div>
      </header>

      <Card v-if="error" title="取数失败" icon="i-lucide-triangle-alert">
        <p class="text-xs text-neutral-600 dark:text-neutral-300">{{ error }}</p>
        <p class="mt-2 text-[11px] text-neutral-500">
          看板用你浏览器里的 AITOP 登录态取数。打开下面任一看板页（保持登录）即可，登录态会被记住，之后不开着 AITOP 也能刷新。
        </p>
        <div class="mt-2 flex gap-2">
          <Button variant="secondary" size="sm" icon="i-lucide-bug" @click="openBoard(REPAIR_BOARD)">我修的缺陷</Button>
          <Button variant="secondary" size="sm" icon="i-lucide-list-checks" @click="openBoard(OWNER_BOARD)">
            我负责的事项
          </Button>
        </div>
      </Card>

      <RulesBar
        :wip="wip"
        :today-load="todayLoad"
        :week-planned="weekPlanned"
        :baseline="baseline"
        :fill="fill"
        :coverage="coverage"
        :hours-available="hoursAvailable"
        :tokens-left="tokens"
        :token-quota="RULES.interruptTokensPerDay"
        :suggested-plannable="suggestedPlannable"
        :zone="feverZoneNow"
      />

      <section class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-3">
          <div v-if="view === 'week'" class="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" icon="i-lucide-chevron-left" @click="shiftPeriod(-1)" />
            <span class="text-xs font-semibold">{{ periodLabel }}</span>
            <Button variant="ghost" size="icon-sm" icon="i-lucide-chevron-right" @click="shiftPeriod(1)" />
            <Button variant="neutral" size="sm" @click="goToday">回到今天</Button>
          </div>
          <div class="flex items-center gap-3">
            <SegmentedControl v-model="view" class="w-28" :options="VIEW_OPTIONS" />
            <span class="text-[11px] text-neutral-500">登记工时的目标日：{{ selected }}</span>
          </div>
        </div>

        <div v-if="view === 'week'" class="grid grid-cols-7 gap-2.5">
          <DayColumn
            v-for="(d, i) in days"
            :key="d"
            :date="d"
            :load="loads[i]!"
            :entries="entriesByDay[d] ?? []"
            :selected="d === selected"
            :is-today="d === todayStr"
            @select="selected = d"
          />
        </div>
        <MonthView
          v-else
          :title="periodLabel"
          :cells="monthCells"
          :loads="monthLoads"
          :counts="planCounts"
          :selected="selected"
          :today-str="todayStr"
          @select="selected = $event"
          @shift="shiftPeriod"
          @today="goToday"
        />
      </section>

      <section class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <span class="text-xs font-semibold">图表</span>
            <span class="text-[11px] text-neutral-500">
              缓冲体温看这周还能不能接活；周趋势看计划与实际差多少；复盘给下一次估时用
            </span>
          </div>
          <SegmentedControl v-model="chartTab" class="w-72" :options="CHART_OPTIONS" />
        </div>

        <Card
          v-if="chartTab === 'fever'"
          title="缓冲体温"
          description="横轴本周进度，纵轴缓冲消耗；线跑进红区说明这周排多了"
          icon="i-lucide-thermometer"
        >
          <FeverChart
            :points="feverPoints"
            :buffer-total="weekBufferTotal"
            :consumed-hours="weekBufferConsumed"
            :zone="feverZoneNow"
          />
        </Card>

        <Card
          v-else-if="chartTab === 'trend'"
          title="周趋势（近 8 周）"
          description="计划 / AITOP 实际 / 本地登记；红点数字是当周插单次数"
          icon="i-lucide-bar-chart-3"
        >
          <HoursTrendChart :weeks="weekPoints" :baseline="baseline" />
        </Card>

        <Card v-else title="复盘" description="只跟自己比，不做排名" icon="i-lucide-clipboard-check">
          <ReviewCard :stats="review" />
        </Card>
      </section>

      <section class="grid grid-cols-3 gap-3">
        <Card title="今日在做" :description="`${todayEntries.length} 条`" icon="i-lucide-play" content-class="flex flex-col gap-2">
          <ItemCard
            v-for="e in todayEntries"
            :key="e.item.objectId"
            :item="e.item"
            :entry="e.entry"
            :local-hours="localHours(e.item.objectId)"
            :remote-hours="remoteHours(e.item)"
            :date-label="selected"
            :write-check="writeCheck(e.item, selected, localHours(e.item.objectId))"
            :writing="isWriting(e.item.objectId, selected)"
            @log="(d) => logHours(e.item.objectId, d)"
            @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
          >
            <template #actions>
              <Button variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">移出</Button>
            </template>
          </ItemCard>
          <Empty v-if="!todayEntries.length" icon="i-lucide-sun" title="今天还没排活" description="从下面「待排期」里挑一条排进今天" />
        </Card>

        <Card title="待恢复" description="被顶掉、留了下一步" icon="i-lucide-rotate-ccw" content-class="flex flex-col gap-2">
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
            @log="(d) => logHours(e.item.objectId, d)"
            @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
          >
            <template #actions>
              <Button variant="secondary" size="sm" icon="i-lucide-undo-2" @click="restore(e.item.objectId)">恢复今天</Button>
              <Button variant="ghost" size="sm" icon="i-lucide-file-text" @click="handoffTarget = e">交接单</Button>
              <Button variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">移出</Button>
            </template>
          </ItemCard>
          <Empty v-if="!resumeEntries.length" icon="i-lucide-check" title="没有被顶掉的活" />
        </Card>

        <Card title="已排未来" :description="`${futureEntries.length} 条`" icon="i-lucide-calendar-days" content-class="flex flex-col gap-2">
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
            @log="(d) => logHours(e.item.objectId, d)"
            @write="writeHours(e.item.objectId, selected, localHours(e.item.objectId))"
          >
            <template #actions>
              <Button variant="secondary" size="sm" icon="i-lucide-arrow-right-to-line" @click="planTo(e.item.objectId, todayStr)">
                提到今天
              </Button>
              <Button variant="ghost" size="sm" icon="i-lucide-x" @click="unplan(e.item.objectId)">移出</Button>
            </template>
          </ItemCard>
          <Empty v-if="!futureEntries.length" icon="i-lucide-calendar" title="未来几天还没排" />
        </Card>
      </section>

      <section class="grid grid-cols-3 gap-3">
        <Card
          class="col-span-2"
          title="待排期"
          :description="`${unplanned.length} 条未安排`"
          icon="i-lucide-inbox"
          content-class="flex flex-col gap-2 max-h-[520px] overflow-y-auto"
        >
          <ItemCard
            v-for="item in unplanned"
            :key="item.objectId"
            :item="item"
            :local-hours="localHours(item.objectId)"
            :remote-hours="remoteHours(item)"
            :date-label="selected"
            :write-check="writeCheck(item, selected, localHours(item.objectId))"
            :writing="isWriting(item.objectId, selected)"
            @log="(d) => logHours(item.objectId, d)"
            @write="writeHours(item.objectId, selected, localHours(item.objectId))"
          >
            <template #actions>
              <Button variant="secondary" size="sm" icon="i-lucide-calendar-plus" @click="planTo(item.objectId, todayStr)">
                排今天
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
        </Card>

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

      <Card title="数据源设置" description="改完保存会重新取数" icon="i-lucide-settings-2">
        <div class="grid grid-cols-3 gap-3">
          <div>
            <div class="mb-1 text-[11px] text-neutral-500">工号</div>
            <Input v-model="settings.jobNum" placeholder="W2025051497" />
          </div>
          <div>
            <div class="mb-1 text-[11px] text-neutral-500">空间 Key</div>
            <Input v-model="settings.workspaceKey" placeholder="application-148" />
          </div>
          <div>
            <div class="mb-1 text-[11px] text-neutral-500">空间名称（IQL 用）</div>
            <Input v-model="settings.workspaceName" placeholder="质量管理系统迭代项目" />
          </div>
        </div>
        <div class="mt-3 flex justify-end">
          <Button variant="primary" size="sm" icon="i-lucide-save" @click="saveSetting">保存并刷新</Button>
        </div>
      </Card>
    </div>

    <InterruptDialog
      :open="!!interruptTarget"
      :incoming="interruptTarget"
      :candidates="interruptCandidates"
      :tokens-left="tokens"
      :token-quota="RULES.interruptTokensPerDay"
      :today="todayStr"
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

    <Toast :show="toast.show" :message="toast.message" :type="toast.type" :icon="TOAST_ICONS[toast.type]" />
  </div>
</template>
