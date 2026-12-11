<script lang="ts" setup>
import { computed, ref } from 'vue';
import dayjs from 'dayjs';
import type { HeatCell } from '@/services/aitop/plan';
import { GOAL } from '@/services/aitop/goal';

const props = defineProps<{ cells: HeatCell[] }>();

const hovered = ref<HeatCell | null>(null);

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

const weeks = computed(() => {
  if (!props.cells.length) return [];
  const lead = (dayjs(props.cells[0]!.date).day() + 6) % 7;
  const padded: Array<HeatCell | null> = [
    ...Array.from({ length: lead }, () => null),
    ...props.cells,
  ];
  const cols: Array<Array<HeatCell | null>> = [];
  for (let i = 0; i < padded.length; i += 7) cols.push(padded.slice(i, i + 7));
  return cols;
});

const monthLabels = computed(() => {
  const labels: Array<{ colIndex: number; text: string }> = [];
  let lastMonth = -1;
  weeks.value.forEach((week, colIdx) => {
    const first = week.find((c) => c !== null);
    if (!first) return;
    const m = dayjs(first.date).month();
    if (m !== lastMonth) {
      labels.push({ colIndex: colIdx, text: `${m + 1}月` });
      lastMonth = m;
    }
  });
  return labels;
});

const stats = computed(() => {
  let total = 0;
  let activeDays = 0;
  let currentStreak = 0;
  let maxStreak = 0;
  let maxVal = 0;
  let maxDate = '';
  let overDays = 0;

  for (const cell of props.cells) {
    const v = cell.hours;
    total += v;
    if (v > 0) {
      activeDays++;
      currentStreak++;
      if (currentStreak > maxStreak) maxStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
    if (v > GOAL.dailyMax) overDays++;
    if (v > maxVal) {
      maxVal = v;
      maxDate = cell.date;
    }
  }
  return { total: Math.round(total * 10) / 10, activeDays, maxStreak, maxVal, maxDate, overDays };
});

const LEVELS = [
  'bg-slate-100 dark:bg-[#25204d]',
  'bg-indigo-500/25',
  'bg-indigo-500/45',
  'bg-indigo-500/60',
  'bg-indigo-500/80',
  'bg-indigo-500',
  'bg-rose-500',
];

function levelClass(v: number): string {
  if (v <= 0) return LEVELS[0]!;
  if (v <= 2) return LEVELS[1]!;
  if (v <= 4) return LEVELS[2]!;
  if (v <= 6) return LEVELS[3]!;
  if (v <= GOAL.dailyHours) return LEVELS[4]!;
  if (v <= GOAL.dailyMax) return LEVELS[5]!;
  return LEVELS[6]!;
}
</script>

<template>
  <div class="flex select-none flex-col gap-2.5">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="text-[11px] opacity-70">
        累计 <strong class="font-mono text-indigo-600 dark:text-indigo-300">{{ stats.total }}h</strong>
        · 有填报 <strong class="font-mono">{{ stats.activeDays }}</strong> 天
        · 最长连续 <strong class="font-mono">{{ stats.maxStreak }}</strong> 天
        <template v-if="stats.overDays">
          · 超 {{ GOAL.dailyMax }}h <strong class="font-mono text-rose-600 dark:text-rose-400">{{ stats.overDays }}</strong> 天
        </template>
      </span>

      <span v-if="hovered" class="font-mono text-[11px] text-indigo-600 dark:text-indigo-300">
        {{ hovered.date }} · AITOP {{ hovered.hours }}h · 本地 {{ hovered.local }}h
      </span>
      <span v-else-if="stats.maxDate" class="font-mono text-[11px] opacity-55">
        峰值 {{ stats.maxDate }}（{{ stats.maxVal }}h）
      </span>
    </div>

    <div class="mx-auto flex w-full max-w-[720px] gap-1.5">
      <div class="flex w-3.5 shrink-0 flex-col">
        <div class="mb-1 h-4" />
        <div class="grid flex-1 gap-[3px]" style="grid-template-rows: repeat(7, minmax(0, 1fr))">
          <span
            v-for="w in WEEKDAYS"
            :key="w"
            class="flex items-center text-[10px] leading-none opacity-50"
          >
            {{ w }}
          </span>
        </div>
      </div>

      <div class="flex-1">
        <div class="relative mb-1 h-4 text-[10px] opacity-50">
          <span
            v-for="m in monthLabels"
            :key="m.colIndex"
            class="absolute whitespace-nowrap"
            :style="{ left: `calc(${m.colIndex} * 100% / ${weeks.length})` }"
          >
            {{ m.text }}
          </span>
        </div>

        <div class="grid gap-[3px]" :style="{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }">
          <div
            v-for="(week, wIdx) in weeks"
            :key="wIdx"
            class="grid gap-[3px]"
            style="grid-template-rows: repeat(7, minmax(0, 1fr))"
          >
            <div
              v-for="(cell, dIdx) in week"
              :key="dIdx"
              class="aspect-square w-full rounded-[4px]"
              :class="cell ? `${levelClass(cell.hours)} cursor-pointer transition-transform hover:scale-110` : ''"
              @mouseenter="cell && (hovered = cell)"
              @mouseleave="hovered = null"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="mx-auto flex w-full max-w-[720px] items-center justify-end gap-1.5 text-[10px] opacity-55">
      <span>少</span>
      <span v-for="(cls, i) in LEVELS" :key="i" class="h-2.5 w-2.5 rounded-[3px]" :class="cls" />
      <span>多（红 = 超 {{ GOAL.dailyMax }}h）</span>
    </div>
  </div>
</template>
