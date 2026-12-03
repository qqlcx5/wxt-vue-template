<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useDark, useToggle } from '@vueuse/core';
import dayjs from 'dayjs';
import { sendToBackground } from '@/utils/messaging';
import { browser } from 'wxt/browser';
import {
  Badge,
  Button,
  Checkbox,
  DropdownMenu,
  Empty,
  Input,
  SegmentedControl,
  Select,
  Skeleton,
  Toast,
  Tooltip,
  TooltipProvider,
  type DropdownGroup,
} from '@/components/ui';
import type {
  ChartTabKey,
  DayOffsetKey,
  DisplayCurrency,
  QoderDashboardData,
  QoderDaySnapshot,
  TimeRangeKey,
} from '@/types/qoder';
import QoderTrendChart, { type ChartPoint } from './QoderTrendChart.vue';
import QoderBurndownChart from './QoderBurndownChart.vue';
import QoderHeatmap from './QoderHeatmap.vue';
import QoderInsightsPanel from './QoderInsightsPanel.vue';
import QoderModelRings from './QoderModelRings.vue';

const props = withDefaults(
  defineProps<{
    mode?: 'popup' | 'sidepanel' | 'full';
  }>(),
  {
    mode: 'popup',
  },
);

const isDark = useDark({ initialValue: 'dark' });
const toggleDark = useToggle(isDark);

const activeRange = ref<TimeRangeKey>('30d');
const activeTab = ref<ChartTabKey>('daily');
const selectedDay = ref<DayOffsetKey>('today');
const displayCurrency = ref<DisplayCurrency>('credits');
const chartStyle = ref<'line' | 'bar'>('line');
const autoRefreshStr = ref('15');
const privacyMode = ref(false);
const showPoints = ref(true);
const showLabels = ref(true);

const chartStyleOptions = [
  { value: 'line', label: '', icon: 'i-lucide-trending-up' },
  { value: 'bar', label: '', icon: 'i-lucide-bar-chart-2' },
];

const refreshIntervalOptions = [
  { value: '5', label: '5分', icon: 'i-lucide-zap' },
  { value: '15', label: '15分', icon: 'i-lucide-clock' },
  { value: '30', label: '30分', icon: 'i-lucide-clock' },
  { value: '0', label: '手动', icon: 'i-lucide-hand' },
];

async function handleAutoRefreshChange(val: string) {
  autoRefreshStr.value = val;
  try {
    await sendToBackground('qoder-update-settings', { autoRefreshMinutes: Number(val) });
    triggerToast(val === '0' ? '已切换为手动抓取' : `已设置每 ${val} 分钟自动同步`, 'info');
  } catch {}
}

const USD_PER_CREDIT = 0.0132;
const CNY_PER_USD = 7.25;

const loading = ref(false);
const errorMsg = ref('');
const isAuthError = ref(false);
const dashboard = ref<QoderDashboardData | null>(null);

// Toast 提示
const toastVisible = ref(false);
const toastMessage = ref('');
const toastType = ref<'success' | 'info' | 'warning' | 'error'>('success');

function triggerToast(msg: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') {
  toastMessage.value = msg;
  toastType.value = type;
  toastVisible.value = true;
  setTimeout(() => {
    toastVisible.value = false;
  }, 2200);
}

// 当日明细筛选与子视图
const detailViewMode = ref<'list' | 'sessions'>('list');
const searchQuery = ref('');
const sourceFilter = ref<string>('ALL');
const modelFilter = ref<string>('ALL');
const onlyAnomaly = ref(false);

const timeRangeOptions: Array<{ value: TimeRangeKey; label: string }> = [
  { value: 'month', label: '本月' },
  { value: '7d', label: '近7天' },
  { value: '30d', label: '近30天' },
  { value: '60d', label: '近60天' },
  { value: '90d', label: '近90天' },
];

const dayOptions: Array<{ value: DayOffsetKey; label: string }> = [
  { value: 'today', label: '今天' },
  { value: 'yesterday', label: '昨天' },
  { value: 'day-before', label: '前天' },
];

const detailModeOptions = [
  { value: 'list', label: '流水', icon: 'i-lucide-list' },
  { value: 'sessions', label: '会话Top', icon: 'i-lucide-flame' },
];

const chartTabOptions: Array<{ value: ChartTabKey; label: string }> = [
  { value: 'daily', label: '每日' },
  { value: 'burndown', label: '燃尽' },
  { value: 'today-detail', label: '明细' },
  { value: 'today-model', label: '模型' },
  { value: 'today-trend', label: '24h' },
  { value: 'heatmap', label: '热力图' },
  { value: 'insights', label: '洞察' },
];

const workspaceMenuGroups: DropdownGroup[] = [
  {
    actions: [
      {
        label: '在侧边栏打开',
        icon: 'i-lucide-panel-right',
        kbd: '⌘⇧S',
        onSelect: () => sendToBackground('open-sidepanel'),
      },
      {
        label: '打开全屏看板与设置',
        icon: 'i-lucide-sliders-horizontal',
        onSelect: () => handleOpenFullDashboard(),
      },
    ],
  },
  {
    actions: [
      {
        label: 'AI 对话工作台 (Studio)',
        icon: 'i-lucide-bot',
        onSelect: () => sendToBackground('open-chat'),
      },
      {
        label: '文稿阅读器 (Reader)',
        icon: 'i-lucide-book-open',
        onSelect: () => sendToBackground('open-reader'),
      },
      {
        label: '前往 Qoder 官网用量页',
        icon: 'i-lucide-external-link',
        onSelect: () => handleOpenLogin(),
      },
    ],
  },
];

const activeDaySnapshot = computed<QoderDaySnapshot | null>(() => {
  if (!dashboard.value) return null;
  if (dashboard.value.daySnapshots?.[selectedDay.value]) {
    return dashboard.value.daySnapshots[selectedDay.value];
  }
  if (selectedDay.value === 'today') {
    return {
      key: 'today',
      date: dayjs().format('YYYY-MM-DD'),
      label: '今天',
      credits: dashboard.value.kpi.todayCredits,
      sameTimeCredits: dashboard.value.kpi.todayCredits,
      calls: dashboard.value.kpi.todayCalls,
      tokens: dashboard.value.kpi.todayTokens,
      histories: dashboard.value.todayHistories,
      modelStats: dashboard.value.todayModelStats,
      sourceStats: dashboard.value.todaySourceStats,
      topSessions: dashboard.value.todayTopSessions,
      hourly: dashboard.value.todayHourly,
    };
  }
  return null;
});

const sameTimeVsYesterdayPct = computed<number | null>(() => {
  const snaps = dashboard.value?.daySnapshots;
  if (!snaps) return null;
  const ySame = snaps.yesterday?.sameTimeCredits ?? 0;
  if (ySame <= 0) return null;
  return ((snaps.today.credits - ySame) / ySame) * 100;
});

function buildSparkline(values: number[]): string {
  if (values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 100;
      const y = 17 - ((v - min) / span) * 14;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

const todaySparklinePath = computed(() => {
  const hrs = dashboard.value?.daySnapshots?.today?.hourly ?? dashboard.value?.todayHourly ?? [];
  const active = hrs.slice(0, dayjs().hour() + 1).map((h) => h.credits);
  return buildSparkline(active);
});

const remainingSparklinePath = computed(() => {
  const pts = (dashboard.value?.burndownSeries ?? [])
    .filter((p) => p.actualRemaining !== undefined)
    .map((p) => p.actualRemaining as number);
  return buildSparkline(pts);
});

const dailySparklinePath = computed(() => {
  const pts = (dashboard.value?.dailySeries ?? []).map((d) => d.credits);
  return buildSparkline(pts);
});

const personalRemainingPct = computed(() => {
  const kpi = dashboard.value?.kpi;
  if (!kpi || kpi.limitCredits <= 0) return 0;
  return Math.max(0, Math.min(100, 100 - kpi.usagePercentage));
});

const orgPoolRemainingPct = computed(() => {
  const pool = dashboard.value?.kpi.orgPool;
  if (!pool) return personalRemainingPct.value;
  return Math.max(0, Math.min(100, 100 - pool.usage_percentage));
});

const currentStreak = computed(() => {
  const items = dashboard.value?.heatmap?.items ?? [];
  if (items.length === 0) return 0;
  let streak = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (!it) continue;
    if (it.value > 0) {
      streak++;
    } else if (i < items.length - 1) {
      break;
    }
  }
  return streak;
});

async function loadData(range = activeRange.value, forceFetch = true) {
  loading.value = true;
  errorMsg.value = '';
  isAuthError.value = false;

  try {
    if (!dashboard.value) {
      const cached = await sendToBackground('qoder-get-cached', { range });
      if (cached?.data) {
        dashboard.value = cached.data;
      }
      if (cached?.settings) {
        autoRefreshStr.value = String(cached.settings.autoRefreshMinutes ?? 15);
      }
    }

    if (!forceFetch) {
      loading.value = false;
      return;
    }

    const res = await sendToBackground('qoder-fetch-dashboard', {
      range,
      includeHeatmap: true,
    });

    if (res?.success && res.data) {
      dashboard.value = res.data;
    } else {
      errorMsg.value = res?.error || '抓取数据失败';
      isAuthError.value = Boolean(res?.isAuthError);
    }
  } catch (err: any) {
    errorMsg.value = err?.message || '请求扩展后台失败';
  } finally {
    loading.value = false;
  }
}

watch(activeRange, (next) => {
  loadData(next, true);
});

function handleOpenLogin() {
  sendToBackground('qoder-open-login');
}

function handleOpenFullDashboard() {
  browser.tabs.create({ url: browser.runtime.getURL('/options.html') });
}

function formatNum(val: number | undefined, decimals = 0): string {
  if (val === undefined || !Number.isFinite(val)) return '0';
  if (displayCurrency.value === 'usd') {
    const usd = val * USD_PER_CREDIT;
    return `$${usd >= 100 ? usd.toFixed(0) : usd.toFixed(2)}`;
  }
  if (displayCurrency.value === 'cny') {
    const cny = val * USD_PER_CREDIT * CNY_PER_USD;
    return `¥${cny >= 100 ? cny.toFixed(0) : cny.toFixed(2)}`;
  }
  if (decimals > 0) return val.toFixed(decimals);
  return String(Math.round(val));
}

function cycleCurrency() {
  const order: DisplayCurrency[] = ['credits', 'usd', 'cny'];
  const idx = order.indexOf(displayCurrency.value);
  displayCurrency.value = order[(idx + 1) % order.length] ?? 'credits';
}

function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}

function formatDuration(beginAt: number, finishAt: number): string {
  const sec = Math.max(0, Math.round((finishAt - beginAt) / 1000));
  if (sec < 60) return '<1min';
  return `${Math.round(sec / 60)}min`;
}

const dailyChartPoints = computed<ChartPoint[]>(() => {
  if (!dashboard.value) return [];
  return dashboard.value.dailySeries.map((d) => ({
    label: d.shortDate,
    subLabel: d.date,
    value: d.credits,
    calls: d.messageCount,
    cost: d.referenceCost,
    isHighlight: d.isToday,
  }));
});

const hourlyChartPoints = computed<ChartPoint[]>(() => {
  const snap = activeDaySnapshot.value;
  if (!snap) return [];
  const currentHour = dayjs().hour();
  return snap.hourly
    .filter((h) => selectedDay.value !== 'today' || h.hour <= currentHour || h.credits > 0)
    .map((h) => ({
      label: h.label,
      subLabel: `${snap.label} ${h.label}`,
      value: h.credits,
      secondaryValue: h.cumulativeCredits,
      calls: h.calls,
      isHighlight: selectedDay.value === 'today' && h.hour === currentHour,
    }));
});

const yesterdayHourlyComparePoints = computed<ChartPoint[]>(() => {
  if (selectedDay.value !== 'today' || !dashboard.value?.daySnapshots?.yesterday) return [];
  const currentHour = dayjs().hour();
  return dashboard.value.daySnapshots.yesterday.hourly
    .filter((h) => h.hour <= currentHour || (activeDaySnapshot.value?.hourly[h.hour]?.credits ?? 0) > 0)
    .map((h) => ({
      label: h.label,
      value: h.credits,
      secondaryValue: h.cumulativeCredits,
      calls: h.calls,
    }));
});

const availableSources = computed(() => {
  if (!activeDaySnapshot.value) return [];
  return Array.from(new Set(activeDaySnapshot.value.histories.map((h) => h.source || 'Other')));
});

const availableModels = computed(() => {
  if (!activeDaySnapshot.value) return [];
  return Array.from(new Set(activeDaySnapshot.value.histories.map((h) => h.model_category || 'Unknown')));
});

const sourceSelectOptions = computed(() => [
  { value: 'ALL', label: '全部来源', icon: 'i-lucide-layers' },
  ...availableSources.value.map((s) => ({ value: s, label: s, icon: 'i-lucide-terminal' })),
]);

const modelSelectOptions = computed(() => [
  { value: 'ALL', label: '全部模型', icon: 'i-lucide-cpu' },
  ...availableModels.value.map((m) => ({ value: m, label: m, icon: 'i-lucide-sparkles' })),
]);

const filteredHistories = computed(() => {
  if (!activeDaySnapshot.value) return [];
  const q = searchQuery.value.trim().toLowerCase();
  return activeDaySnapshot.value.histories.filter((h) => {
    if (onlyAnomaly.value && !h.isAnomaly) return false;
    if (sourceFilter.value !== 'ALL' && (h.source || 'Other') !== sourceFilter.value) return false;
    if (modelFilter.value !== 'ALL' && (h.model_category || 'Unknown') !== modelFilter.value) return false;
    if (q) {
      const hay = `${h.session_id} ${h.model_category} ${h.source} ${h.anomalyReason || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

function drillToSession(sessionId: string) {
  searchQuery.value = sessionId.slice(0, 8);
  detailViewMode.value = 'list';
}

function exportTodayCsv() {
  if (!activeDaySnapshot.value) return;
  const rows = [
    ['时间', '耗时', '来源', '操作', '模型', '状态', 'Credits', 'Tokens'].join(','),
    ...activeDaySnapshot.value.histories.map((item) =>
      [
        dayjs(item.begin_at || item.time).format('YYYY-MM-DD HH:mm:ss'),
        formatDuration(item.begin_at, item.finish_at),
        item.source,
        item.operation,
        item.model_category,
        item.kind,
        item.credits,
        item.total_tokens,
      ].join(','),
    ),
  ];
  const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `qoder-usage-${activeDaySnapshot.value.date}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  triggerToast(`已导出 ${activeDaySnapshot.value.label} CSV 明细`, 'success');
}

function exportSnapshotJson() {
  if (!dashboard.value) return;
  const blob = new Blob([JSON.stringify(dashboard.value, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `qoder-snapshot-${dayjs().format('YYYY-MM-DD-HHmm')}.json`;
  a.click();
  URL.revokeObjectURL(url);
  triggerToast('已导出 JSON 完整快照', 'success');
}

onMounted(() => {
  loadData(activeRange.value, true);
});
</script>

<template>
  <TooltipProvider>
    <Toast :show="toastVisible" :message="toastMessage" :type="toastType" />
    <div
      class="qoder-shell transition-colors duration-200"
      :class="[
        isDark ? 'bg-[#100e24] text-slate-100' : 'bg-[#f4f5f9] text-slate-900',
        mode === 'popup'
          ? 'w-[780px] min-h-[540px] p-4'
          : mode === 'sidepanel'
            ? 'w-full min-h-screen p-3'
            : 'w-full max-w-6xl mx-auto p-6',
      ]"
    >
      <!-- 顶部标题栏 -->
      <header class="flex items-center justify-between gap-2 mb-3">
        <div class="flex items-center gap-2 min-w-0">
          <div
            class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
            :class="isDark ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-600'"
          >
            <span class="i-lucide-bar-chart-3 w-4 h-4" />
          </div>
          <h1 class="text-base font-bold tracking-tight truncate">Qoder使用统计</h1>
          <span
            v-if="dashboard?.user"
            class="text-[11px] px-2 py-0.5 rounded-full truncate max-w-[180px] transition-all"
            :class="[
              isDark ? 'bg-[#1d1a3f] text-indigo-300 border border-indigo-500/25' : 'bg-white text-indigo-700 border border-slate-200',
              privacyMode ? 'blur-[3px] select-none' : '',
            ]"
          >
            {{ dashboard.user.name || dashboard.user.email }}
            <template v-if="dashboard.kpi.orgName"> · {{ dashboard.kpi.orgName }}</template>
          </span>
          <Badge v-if="currentStreak > 0" variant="warning" icon="i-lucide-flame" class="shrink-0 font-mono">
            {{ currentStreak }}天
          </Badge>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <span v-if="dashboard?.fetchedAt" class="text-[10px] opacity-55 mr-1 hidden sm:inline">
            更新于 {{ dayjs(dashboard.fetchedAt).format('HH:mm:ss') }}
          </span>
          <Tooltip content="隐私脱敏模式（隐藏用户名/组织/会话ID）">
            <Button
              variant="secondary"
              size="icon"
              :icon="privacyMode ? 'i-lucide-eye-off' : 'i-lucide-eye'"
              class="!h-7 !w-7 !rounded-lg"
              :class="privacyMode ? '!bg-indigo-500 !text-white' : ''"
              @click="privacyMode = !privacyMode"
            />
          </Tooltip>
          <Tooltip content="切换显示单位：Credits / 美元 / 人民币">
            <Button
              variant="secondary"
              size="sm"
              class="!h-7 !px-2 !rounded-lg font-mono !text-[11px]"
              @click="cycleCurrency"
            >
              {{ displayCurrency === 'credits' ? 'CR' : displayCurrency === 'usd' ? '$ USD' : '¥ CNY' }}
            </Button>
          </Tooltip>
          <DropdownMenu :groups="workspaceMenuGroups">
            <template #trigger>
              <Button variant="secondary" size="icon" icon="i-lucide-layout-grid" class="!h-7 !w-7 !rounded-lg" />
            </template>
          </DropdownMenu>
          <Tooltip v-if="mode !== 'full'" content="全屏看板与高级设置">
            <Button
              variant="secondary"
              size="icon"
              icon="i-lucide-maximize-2"
              class="!h-7 !w-7 !rounded-lg"
              @click="handleOpenFullDashboard"
            />
          </Tooltip>
          <Tooltip content="切换浅色/深色主题">
            <Button
              variant="secondary"
              size="icon"
              :icon="isDark ? 'i-lucide-sun' : 'i-lucide-moon'"
              class="!h-7 !w-7 !rounded-lg"
              @click="toggleDark()"
            />
          </Tooltip>
        </div>
      </header>

      <!-- 时间范围 SegmentedControl + 操作按钮 -->
      <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
        <SegmentedControl v-model="activeRange" :options="timeRangeOptions" class="!w-auto" />

        <div class="flex items-center gap-2">
          <Button
            v-if="mode === 'full' && dashboard"
            variant="secondary"
            size="sm"
            icon="i-lucide-download"
            @click="exportTodayCsv"
          >
            导出 CSV
          </Button>
          <Button
            v-if="mode === 'full' && dashboard"
            variant="secondary"
            size="sm"
            icon="i-lucide-file-json"
            @click="exportSnapshotJson"
          >
            导出 JSON
          </Button>
          <Select
            :model-value="autoRefreshStr"
            :options="refreshIntervalOptions"
            trigger-class="!h-8 !px-2.5 !rounded-full !text-xs !w-auto min-w-[72px]"
            @update:model-value="handleAutoRefreshChange"
          />
          <Button
            variant="primary"
            size="sm"
            :icon="loading ? 'i-lucide-loader-2' : 'i-lucide-rocket'"
            :disabled="loading"
            @click="loadData(activeRange, true)"
          >
            {{ loading ? '抓取中...' : '抓取数据' }}
          </Button>
        </div>
      </div>

      <!-- 未登录或错误提示条 -->
      <div
        v-if="errorMsg"
        class="mb-3 px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs"
        :class="isDark ? 'bg-amber-500/10 border-amber-500/40 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'"
      >
        <div class="flex items-center gap-2">
          <span class="i-lucide-alert-triangle w-4 h-4 shrink-0 text-amber-400" />
          <span>{{ errorMsg }}</span>
        </div>
        <Button v-if="isAuthError" variant="primary" size="sm" @click="handleOpenLogin">去登录 Qoder</Button>
      </div>

      <!-- 首次加载骨架屏 -->
      <div
        v-if="loading && !dashboard"
        class="grid gap-2 mb-3"
        :class="mode === 'sidepanel' ? 'grid-cols-2' : 'grid-cols-3 sm:grid-cols-6'"
      >
        <Skeleton v-for="i in 6" :key="i" class="h-[82px] rounded-xl" />
      </div>

      <!-- 6 个核心 KPI 指标卡片 -->
      <div
        v-else
        class="grid gap-2 mb-3"
        :class="mode === 'sidepanel' ? 'grid-cols-2' : 'grid-cols-3 sm:grid-cols-6'"
      >
        <!-- 1. 当日消耗 -->
        <div
          class="rounded-xl px-2.5 py-2 text-center border flex flex-col justify-between"
          :class="isDark ? 'bg-gradient-to-b from-[#2b2019] to-[#171433] border-amber-500/60' : 'bg-amber-50/70 border-amber-300'"
        >
          <div class="flex items-center justify-center gap-1 leading-tight">
            <span class="text-lg font-bold font-mono text-amber-500">
              {{ formatNum(dashboard?.kpi.todayCredits) }}
            </span>
            <span
              v-if="sameTimeVsYesterdayPct !== null"
              class="text-[10px] font-mono px-1 rounded"
              :class="
                sameTimeVsYesterdayPct > 10
                  ? 'bg-amber-500/20 text-amber-400'
                  : sameTimeVsYesterdayPct < -10
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-slate-500/15 text-slate-400'
              "
            >
              {{ sameTimeVsYesterdayPct >= 0 ? '+' : '' }}{{ Math.round(sameTimeVsYesterdayPct) }}%
            </span>
          </div>
          <div class="text-[10px] mt-0.5" :class="isDark ? 'text-amber-300/80' : 'text-amber-700'">
            当日 {{ dashboard?.kpi.todayCalls ?? 0 }}次
          </div>
          <div v-if="dashboard?.daySnapshots" class="text-[10px] opacity-60 font-mono truncate">
            昨{{ formatNum(dashboard.daySnapshots.yesterday.credits) }} · 前{{ formatNum(dashboard.daySnapshots['day-before'].credits) }}
          </div>
          <svg v-if="todaySparklinePath" viewBox="0 0 100 20" class="w-full h-3 mt-0.5 overflow-visible opacity-80">
            <path :d="todaySparklinePath" fill="none" stroke="#f59e0b" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </div>

        <!-- 2. 有效剩余量（同心双环 + 燃尽 Sparkline） -->
        <div
          class="rounded-xl px-2.5 py-2 text-center border flex flex-col justify-between"
          :class="
            dashboard?.kpi.isPoolConstrained || (dashboard?.kpi.orgPool?.usage_percentage ?? 0) >= 90
              ? isDark
                ? 'bg-[#261626] border-rose-500/50'
                : 'bg-rose-50/70 border-rose-300'
              : isDark
                ? 'bg-[#171433] border-[#292556]'
                : 'bg-white border-slate-200'
          "
        >
          <div class="flex items-center justify-center gap-1.5">
            <svg viewBox="0 0 28 28" class="w-5 h-5 -rotate-90 shrink-0">
              <circle cx="14" cy="14" r="11" fill="none" :stroke="isDark ? '#262152' : '#e2e8f0'" stroke-width="2.5" />
              <circle
                cx="14"
                cy="14"
                r="11"
                fill="none"
                stroke="#818cf8"
                stroke-width="2.5"
                stroke-linecap="round"
                :stroke-dasharray="`${(personalRemainingPct / 100) * 69.1} 69.1`"
              />
              <circle cx="14" cy="14" r="7" fill="none" :stroke="isDark ? '#262152' : '#e2e8f0'" stroke-width="2.5" />
              <circle
                cx="14"
                cy="14"
                r="7"
                fill="none"
                :stroke="orgPoolRemainingPct <= 10 ? '#fb7185' : '#22d3ee'"
                stroke-width="2.5"
                stroke-linecap="round"
                :stroke-dasharray="`${(orgPoolRemainingPct / 100) * 44} 44`"
              />
            </svg>
            <span
              class="text-lg font-bold font-mono leading-tight"
              :class="dashboard?.kpi.isPoolConstrained ? 'text-rose-400' : isDark ? 'text-indigo-200' : 'text-indigo-600'"
            >
              {{ formatNum(dashboard?.kpi.effectiveRemainingCredits ?? dashboard?.kpi.remainingCredits) }}
            </span>
          </div>
          <div class="text-[11px] truncate">
            <template v-if="dashboard?.kpi.isPoolConstrained">
              <span class="text-rose-400 font-semibold">受限池({{ dashboard.kpi.orgPool?.usage_percentage }}%)</span>
            </template>
            <template v-else>
              <span class="opacity-70">剩余量</span>
              <span v-if="dashboard?.kpi.orgPool" class="ml-1 font-mono text-[10px] opacity-70">
                · 池{{ dashboard.kpi.orgPool.usage_percentage }}%
              </span>
            </template>
          </div>
          <svg v-if="remainingSparklinePath" viewBox="0 0 100 20" class="w-full h-3 mt-0.5 overflow-visible opacity-75">
            <path :d="remainingSparklinePath" fill="none" stroke="#22d3ee" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </div>

        <!-- 3. 余下日均 + Burn Rate -->
        <div
          class="rounded-xl px-2.5 py-2 text-center border flex flex-col justify-center"
          :class="isDark ? 'bg-[#171433] border-[#292556]' : 'bg-white border-slate-200'"
        >
          <div class="flex items-center justify-center gap-1 leading-tight">
            <span class="text-lg font-bold font-mono" :class="isDark ? 'text-indigo-200' : 'text-indigo-600'">
              {{ formatNum(dashboard?.kpi.remainingDailyAvg) }}
            </span>
            <span
              v-if="dashboard?.kpi.burnRate"
              class="text-[10px] font-mono px-1 rounded"
              :class="
                dashboard.kpi.burnRate > 1.3
                  ? 'bg-rose-500/20 text-rose-400'
                  : dashboard.kpi.burnRate > 1.0
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-emerald-500/20 text-emerald-500'
              "
            >
              {{ dashboard.kpi.burnRate.toFixed(1) }}x
            </span>
          </div>
          <div class="text-[11px] mt-1 opacity-70 truncate">
            <template v-if="dashboard?.kpi.projectedExhaustDate">
              预计 {{ dashboard.kpi.projectedExhaustDate }} 耗尽
            </template>
            <template v-else>
              余下日均 ({{ dashboard?.kpi.remainingWorkdays ?? 0 }}工作日)
            </template>
          </div>
        </div>

        <!-- 4. 日中位数 -->
        <div
          class="rounded-xl px-2.5 py-2 text-center border flex flex-col justify-center"
          :class="isDark ? 'bg-[#171433] border-[#292556]' : 'bg-white border-slate-200'"
        >
          <div class="text-lg font-bold font-mono leading-tight" :class="isDark ? 'text-indigo-200' : 'text-indigo-600'">
            {{ formatNum(dashboard?.kpi.dailyMedian) }}
          </div>
          <div class="text-[11px] mt-1 opacity-70">日中位数</div>
        </div>

        <!-- 5. 日均 + 30天趋势 Sparkline -->
        <div
          class="rounded-xl px-2.5 py-2 text-center border flex flex-col justify-between"
          :class="isDark ? 'bg-[#171433] border-[#292556]' : 'bg-white border-slate-200'"
        >
          <div class="text-lg font-bold font-mono leading-tight" :class="isDark ? 'text-indigo-200' : 'text-indigo-600'">
            {{ formatNum(dashboard?.kpi.dailyAvg) }}
          </div>
          <div class="text-[11px] opacity-70">日均</div>
          <svg v-if="dailySparklinePath" viewBox="0 0 100 20" class="w-full h-3 mt-0.5 overflow-visible opacity-75">
            <path :d="dailySparklinePath" fill="none" stroke="#818cf8" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </div>

        <!-- 6. 资源包子弹图 -->
        <div
          class="rounded-xl px-2.5 py-2 text-center border flex flex-col justify-between"
          :class="isDark ? 'bg-[#171433] border-[#292556]' : 'bg-white border-slate-200'"
        >
          <div class="text-xs font-bold font-mono leading-tight" :class="isDark ? 'text-indigo-300' : 'text-indigo-600'">
            {{ formatNum(dashboard?.kpi.usedCredits) }}/{{ formatNum(dashboard?.kpi.limitCredits) }}
            ({{ dashboard?.kpi.usagePercentage ?? 0 }}%)
          </div>
          <div class="relative w-full h-2.5 rounded-sm overflow-visible my-1 flex" :class="isDark ? 'bg-[#211d47]' : 'bg-slate-100'">
            <div class="h-full w-[60%] rounded-l-sm" :class="isDark ? 'bg-indigo-950/70' : 'bg-slate-200/70'" />
            <div class="h-full w-[25%]" :class="isDark ? 'bg-amber-950/40' : 'bg-amber-100/80'" />
            <div class="h-full w-[15%] rounded-r-sm" :class="isDark ? 'bg-rose-950/50' : 'bg-rose-100/80'" />
            <div
              class="absolute left-0 top-0.5 bottom-0.5 rounded-sm transition-all duration-500"
              :class="
                (dashboard?.kpi.usagePercentage ?? 0) > (dashboard?.kpi.cycleElapsedPercentage ?? 0) + 15
                  ? 'bg-amber-400'
                  : 'bg-indigo-400'
              "
              :style="{ width: `${Math.min(100, dashboard?.kpi.usagePercentage ?? 0)}%` }"
            />
            <div
              class="absolute -top-0.5 -bottom-0.5 w-[2px] bg-cyan-400 shadow-sm z-10"
              :style="{ left: `calc(${Math.min(98, dashboard?.kpi.cycleElapsedPercentage ?? 0)}% - 1px)` }"
            />
          </div>
          <div class="text-[10px] opacity-75 truncate font-mono">
            {{ dashboard?.kpi.isOrgShared ? '资源包' : '套餐' }} · 时序 {{ dashboard?.kpi.cycleElapsedPercentage ?? 0 }}%
          </div>
        </div>
      </div>

      <!-- 主图表与明细卡片 -->
      <div
        class="relative rounded-2xl border p-3.5 overflow-hidden"
        :class="[
          isDark ? 'bg-[#151230] border-[#292556]' : 'bg-white border-slate-200 shadow-sm',
          loading ? 'qoder-border-beam' : '',
        ]"
      >
        <!-- 主视图切换 + 上下文控件 -->
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <SegmentedControl v-model="activeTab" :options="chartTabOptions" class="!w-auto" />

          <div class="flex items-center gap-2.5">
            <SegmentedControl
              v-if="activeTab === 'today-detail' || activeTab === 'today-model' || activeTab === 'today-trend'"
              v-model="selectedDay"
              :options="dayOptions"
              class="!w-auto"
            />

            <div v-if="activeTab === 'daily' || activeTab === 'today-trend'" class="flex items-center gap-2.5 text-xs">
              <SegmentedControl v-model="chartStyle" :options="chartStyleOptions" class="!w-auto" />
              <label class="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox v-model="showPoints" />
                <span>点</span>
              </label>
              <label class="flex items-center gap-1.5 cursor-pointer select-none">
                <Checkbox v-model="showLabels" />
                <span>数值</span>
              </label>
            </div>
          </div>
        </div>

        <!-- Tab 1: 每日趋势图 -->
        <div v-if="activeTab === 'daily'">
          <QoderTrendChart
            :points="dailyChartPoints"
            unit="credits"
            :show-points="showPoints"
            :show-labels="showLabels"
            :chart-style="chartStyle"
            :is-dark="isDark"
            mode="area"
          />
        </div>

        <!-- Tab 2: 配速燃尽图 -->
        <div v-else-if="activeTab === 'burndown'">
          <QoderBurndownChart
            :points="dashboard?.burndownSeries ?? []"
            :limit-credits="dashboard?.kpi.limitCredits ?? 0"
            :burn-rate="dashboard?.kpi.burnRate ?? 0"
            :projected-exhaust-date="dashboard?.kpi.projectedExhaustDate"
            :projected-surplus="dashboard?.kpi.projectedSurplus ?? 0"
            :is-dark="isDark"
          />
        </div>

        <!-- Tab 3: 明细与会话 -->
        <div v-else-if="activeTab === 'today-detail'" class="space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <SegmentedControl v-model="detailViewMode" :options="detailModeOptions" class="!w-auto" />

              <template v-if="detailViewMode === 'list'">
                <Input
                  v-model="searchQuery"
                  icon="i-lucide-search"
                  placeholder="搜索会话/模型..."
                  clearable
                  class="!w-40 !h-8"
                />
                <Select
                  v-model="sourceFilter"
                  :options="sourceSelectOptions"
                  trigger-class="!h-8 !px-2.5 !rounded-xl !text-xs !w-auto min-w-[96px]"
                />
                <Select
                  v-model="modelFilter"
                  :options="modelSelectOptions"
                  trigger-class="!h-8 !px-2.5 !rounded-xl !text-xs !w-auto min-w-[104px]"
                />
                <label
                  v-if="activeDaySnapshot?.histories.some((h) => h.isAnomaly)"
                  class="flex items-center gap-1.5 cursor-pointer text-[11px] text-rose-400 select-none"
                >
                  <Checkbox v-model="onlyAnomaly" />
                  <span>仅异常</span>
                </label>
              </template>
            </div>

            <span class="opacity-65 font-mono text-[11px]">
              <template v-if="detailViewMode === 'list'">
                {{ filteredHistories.length }} 条 ·
                <strong class="text-amber-500">
                  {{ filteredHistories.reduce((s, x) => s + (x.credits || 0), 0).toFixed(2) }}
                </strong>
                cr
              </template>
              <template v-else>
                {{ activeDaySnapshot?.topSessions.length ?? 0 }} 个活跃会话（点击行穿透流水）
              </template>
            </span>
          </div>

          <!-- 流水列表 -->
          <div
            v-if="detailViewMode === 'list'"
            class="max-h-[260px] overflow-y-auto rounded-xl border"
            :class="isDark ? 'border-[#292556]' : 'border-slate-200'"
          >
            <table class="w-full text-left text-xs">
              <thead
                class="sticky top-0 text-[11px]"
                :class="isDark ? 'bg-[#1d1942] text-indigo-200' : 'bg-slate-100 text-slate-600'"
              >
                <tr>
                  <th class="py-2 px-2.5 font-medium">时间</th>
                  <th class="py-2 px-2 font-medium">耗时</th>
                  <th class="py-2 px-2 font-medium">来源</th>
                  <th class="py-2 px-2 font-medium">模型</th>
                  <th class="py-2 px-2 font-medium text-right">Tokens</th>
                  <th class="py-2 px-2.5 font-medium text-right">Credits</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in filteredHistories"
                  :key="item.business_id"
                  class="border-t transition-colors"
                  :class="[
                    isDark ? 'border-[#25204d] hover:bg-[#1b173c]' : 'border-slate-100 hover:bg-slate-50',
                    item.isAnomaly ? (isDark ? 'bg-rose-950/25' : 'bg-rose-50/70') : '',
                  ]"
                  :title="item.anomalyReason"
                >
                  <td class="py-1.5 px-2.5 font-mono whitespace-nowrap">
                    <span>{{ dayjs(item.begin_at || item.time).format('HH:mm:ss') }}</span>
                    <span
                      v-if="item.isAnomaly"
                      class="ml-1 px-1 py-0.2 rounded text-[9px] bg-rose-500/20 text-rose-400 font-sans"
                    >
                      异常
                    </span>
                  </td>
                  <td class="py-1.5 px-2 opacity-75 whitespace-nowrap">
                    {{ formatDuration(item.begin_at, item.finish_at) }}
                  </td>
                  <td class="py-1.5 px-2 whitespace-nowrap">
                    <span
                      class="px-1.5 py-0.5 rounded text-[10px]"
                      :class="isDark ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-50 text-indigo-700'"
                    >
                      {{ item.source }}
                    </span>
                  </td>
                  <td class="py-1.5 px-2 truncate max-w-[140px]">{{ item.model_category }}</td>
                  <td class="py-1.5 px-2 text-right font-mono opacity-80">
                    {{ formatTokens(item.total_tokens || 0) }}
                  </td>
                  <td class="py-1.5 px-2.5 text-right font-mono font-semibold text-amber-500">
                    {{ Number(item.credits || 0).toFixed(2) }}
                  </td>
                </tr>
                <tr v-if="filteredHistories.length === 0">
                  <td colspan="6" class="py-6">
                    <Empty title="暂无匹配的调用记录" description="尝试切换日期或筛选条件" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- 高耗能会话 Top 排行（点击可穿透至流水） -->
          <div
            v-else
            class="max-h-[260px] overflow-y-auto rounded-xl border"
            :class="isDark ? 'border-[#292556]' : 'border-slate-200'"
          >
            <table class="w-full text-left text-xs">
              <thead
                class="sticky top-0 text-[11px]"
                :class="isDark ? 'bg-[#1d1942] text-indigo-200' : 'bg-slate-100 text-slate-600'"
              >
                <tr>
                  <th class="py-2 px-2.5 font-medium">#</th>
                  <th class="py-2 px-2 font-medium">会话 ID / 时段</th>
                  <th class="py-2 px-2 font-medium">主要模型</th>
                  <th class="py-2 px-2 font-medium text-right">次数</th>
                  <th class="py-2 px-2 font-medium text-right">Tokens</th>
                  <th class="py-2 px-2.5 font-medium text-right">Credits (占比)</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(ses, idx) in activeDaySnapshot?.topSessions"
                  :key="ses.sessionId"
                  class="border-t transition-colors cursor-pointer"
                  :class="isDark ? 'border-[#25204d] hover:bg-[#1b173c]' : 'border-slate-100 hover:bg-slate-50'"
                  @click="drillToSession(ses.sessionId)"
                >
                  <td class="py-1.5 px-2.5 font-mono">
                    <span
                      class="inline-flex w-4 h-4 items-center justify-center rounded text-[10px] font-bold"
                      :class="idx < 3 ? 'bg-amber-500/20 text-amber-500' : 'opacity-60'"
                    >
                      {{ idx + 1 }}
                    </span>
                  </td>
                  <td class="py-1.5 px-2 whitespace-nowrap">
                    <div class="font-mono text-[11px]" :class="privacyMode ? 'blur-[3px]' : ''">{{ ses.shortId }}</div>
                    <div class="text-[10px] opacity-55">
                      {{ dayjs(ses.firstAt).format('HH:mm') }}–{{ dayjs(ses.lastAt).format('HH:mm') }}
                    </div>
                  </td>
                  <td class="py-1.5 px-2 truncate max-w-[140px]">{{ ses.models.join(', ') }}</td>
                  <td class="py-1.5 px-2 text-right font-mono opacity-80">{{ ses.calls }}</td>
                  <td class="py-1.5 px-2 text-right font-mono opacity-80">{{ formatTokens(ses.tokens) }}</td>
                  <td class="py-1.5 px-2.5 text-right font-mono">
                    <strong class="text-amber-500">{{ ses.credits.toFixed(1) }}</strong>
                    <span class="text-[10px] opacity-60 ml-1">({{ ses.percentage.toFixed(0) }}%)</span>
                  </td>
                </tr>
                <tr v-if="!activeDaySnapshot?.topSessions.length">
                  <td colspan="6" class="py-6">
                    <Empty title="暂无会话记录" description="该日尚无活跃对话" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Tab 4: 模型与来源统计 -->
        <div v-else-if="activeTab === 'today-model'">
          <QoderModelRings
            :models="activeDaySnapshot?.modelStats ?? []"
            :sources="activeDaySnapshot?.sourceStats ?? []"
            :histories="activeDaySnapshot?.histories ?? []"
            :total-credits="activeDaySnapshot?.credits ?? 0"
            :total-tokens="activeDaySnapshot?.tokens ?? 0"
            :day-label="activeDaySnapshot?.label || '今日'"
            :is-dark="isDark"
          />
        </div>

        <!-- Tab 5: 24h 总量趋势 -->
        <div v-else-if="activeTab === 'today-trend'">
          <QoderTrendChart
            :points="hourlyChartPoints"
            :compare-points="yesterdayHourlyComparePoints"
            compare-label="昨日同刻"
            :unit="`${activeDaySnapshot?.label || '今日'}累计 credits（柱状为每小时增量${selectedDay === 'today' ? '，青色虚线为昨日同期' : ''}）`"
            :show-points="showPoints"
            :show-labels="showLabels"
            :chart-style="chartStyle"
            :is-dark="isDark"
            mode="cumulative"
          />
        </div>

        <!-- Tab 6: 53周年度热力图 -->
        <div v-else-if="activeTab === 'heatmap'">
          <QoderHeatmap
            v-if="dashboard?.heatmap?.items?.length"
            :items="dashboard.heatmap.items"
            :levels="dashboard.heatmap.levels"
            :is-dark="isDark"
          />
          <Empty v-else title="暂无年度热力图数据" description="点击右上角「抓取数据」加载" />
        </div>

        <!-- Tab 7: 趣味洞察 -->
        <div v-else-if="activeTab === 'insights' && dashboard">
          <QoderInsightsPanel :dashboard="dashboard" :is-dark="isDark" />
        </div>
      </div>

      <!-- 全屏模式附加：企业池状态 & 年度热力图 -->
      <div v-if="mode === 'full' && dashboard" class="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          v-if="dashboard.kpi.orgPool"
          class="rounded-2xl border p-4 space-y-2"
          :class="isDark ? 'bg-[#151230] border-[#292556]' : 'bg-white border-slate-200'"
        >
          <div class="text-xs font-semibold flex items-center justify-between">
            <span>企业共享池总览 ({{ dashboard.kpi.orgName || 'Organization' }})</span>
            <span class="font-mono text-amber-500">{{ dashboard.kpi.orgPool.usage_percentage }}%</span>
          </div>
          <div class="text-lg font-bold font-mono">
            {{ formatNum(dashboard.kpi.orgPool.used_value) }} / {{ formatNum(dashboard.kpi.orgPool.limit_value) }}
          </div>
          <div class="grid grid-cols-20 gap-1 py-1">
            <div
              v-for="dot in 20"
              :key="dot"
              class="h-2.5 rounded-[2px] transition-colors"
              :class="
                dot <= Math.round((dashboard.kpi.orgPool.usage_percentage / 100) * 20)
                  ? dashboard.kpi.orgPool.usage_percentage >= 90
                    ? 'bg-rose-500'
                    : dashboard.kpi.orgPool.usage_percentage >= 75
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  : isDark
                    ? 'bg-[#25204d]'
                    : 'bg-slate-200'
              "
            />
          </div>
          <div class="text-[11px] opacity-65 flex items-center justify-between">
            <span>组织剩余：{{ formatNum(dashboard.kpi.orgPool.remaining_value) }} cr</span>
            <span v-if="dashboard.plan" class="font-mono opacity-80">
              重置 {{ dayjs(dashboard.kpi.nextResetAt).format('MM-DD') }}
            </span>
          </div>
        </div>

        <div
          v-if="dashboard.heatmap?.items?.length"
          class="lg:col-span-2 rounded-2xl border p-4"
          :class="isDark ? 'bg-[#151230] border-[#292556]' : 'bg-white border-slate-200'"
        >
          <QoderHeatmap
            :items="dashboard.heatmap.items"
            :levels="dashboard.heatmap.levels"
            :is-dark="isDark"
          />
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>

<style scoped>
.qoder-border-beam::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1.5px;
  background: conic-gradient(from var(--qoder-beam-angle, 0deg), transparent 65%, #818cf8 82%, #fbbf24 92%, transparent 100%);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: qoder-beam-spin 1.8s linear infinite;
  pointer-events: none;
}

@property --qoder-beam-angle {
  syntax: '<angle>';
  initial-value: 0deg;
  inherits: false;
}

@keyframes qoder-beam-spin {
  to {
    --qoder-beam-angle: 360deg;
  }
}
</style>
