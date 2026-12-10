<script lang="ts" setup>
import { computed, ref } from 'vue';
import dayjs from 'dayjs';
import type { HeatCell } from '@/services/aitop/plan';

const props = defineProps<{ cells: HeatCell[] }>();

const hovered = ref<HeatCell | null>(null);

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
    if (v > 8) overDays++;
    if (v > maxVal) {
      maxVal = v;
      maxDate = cell.date;
    }
  }
  return { total: Math.round(total * 10) / 10, activeDays, maxStreak, maxVal, maxDate, overDays };
});

function levelClass(v: number): string {
  if (v <= 0) return 'bg-black/[0.05] dark:bg-white/[0.06]';
  if (v <= 2) return 'bg-apple-blue/25';
  if (v <= 4) return 'bg-apple-blue/45';
  if (v <= 6) return 'bg-apple-blue/70';
  if (v <= 8) return 'bg-apple-blue';
  return 'bg-apple-red';
}
</script>

<template>
  <div class="flex flex-col gap-2.5 select-none">
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex flex-wrap items-center gap-3">
        <span class="opacity-70 text-[11px]">
          累计 <strong class="font-mono text-apple-blue">{{ stats.total }}h</strong>
          · 有填报 <strong class="font-mono">{{ stats.activeDays }}</strong> 天
          · 最长连续 <strong class="font-mono">{{ stats.maxStreak }}</strong> 天
          <template v-if="stats.overDays">
            · 超 8h <strong class="font-mono text-apple-red">{{ stats.overDays }}</strong> 天
          </template>
        </span>
      </div>

      <span v-if="hovered" class="font-mono text-[11px] text-apple-blue">
        {{ hovered.date }} · AITOP {{ hovered.hours }}h · 本地 {{ hovered.local }}h
      </span>
      <span v-else-if="stats.maxDate" class="text-[11px] text-neutral-400 font-mono">
        峰值 {{ stats.maxDate }}（{{ stats.maxVal }}h）
      </span>
    </div>

    <div class="overflow-x-auto pb-1">
      <div class="inline-block min-w-max">
        <div class="relative mb-1 ml-5 h-4 text-[10px] text-neutral-400">
          <span
            v-for="m in monthLabels"
            :key="m.colIndex"
            class="absolute whitespace-nowrap"
            :style="{ left: `${m.colIndex * 14}px` }"
          >
            {{ m.text }}
          </span>
        </div>

        <div class="flex gap-1.5">
          <div class="flex w-3.5 shrink-0 flex-col justify-between py-0.5 text-[9px] text-neutral-400">
            <span>一</span>
            <span>三</span>
            <span>五</span>
            <span>日</span>
          </div>

          <div class="inline-flex gap-[3px]">
            <div v-for="(week, wIdx) in weeks" :key="wIdx" class="flex flex-col gap-[3px]">
              <template v-for="(cell, dIdx) in week" :key="dIdx">
                <div
                  v-if="cell"
                  class="h-[11px] w-[11px] rounded-[3px] transition-transform hover:scale-125 cursor-pointer"
                  :class="levelClass(cell.hours)"
                  @mouseenter="hovered = cell"
                  @mouseleave="hovered = null"
                />
                <div v-else class="h-[11px] w-[11px]" />
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="flex items-center justify-end gap-1.5 text-[10px] text-neutral-400">
      <span>少</span>
      <span class="h-2.5 w-2.5 rounded-[3px] bg-black/[0.05] dark:bg-white/[0.06]" />
      <span class="h-2.5 w-2.5 rounded-[3px] bg-apple-blue/25" />
      <span class="h-2.5 w-2.5 rounded-[3px] bg-apple-blue/45" />
      <span class="h-2.5 w-2.5 rounded-[3px] bg-apple-blue/70" />
      <span class="h-2.5 w-2.5 rounded-[3px] bg-apple-blue" />
      <span class="h-2.5 w-2.5 rounded-[3px] bg-apple-red" />
      <span>多（红 = 超 8h）</span>
    </div>
  </div>
</template>
