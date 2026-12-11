<script lang="ts" setup>
import dayjs from 'dayjs';
import { Badge, Button, Progress, Tooltip, TooltipProvider } from '@/components/ui';
import { cn } from '@/utils/cn';
import { lunarLabel } from '@/utils/lunar';
import type { DayItem } from '@/types/aitop';
import type { DayLoad, MonthCell } from '@/services/aitop/plan';
import { GOAL } from '@/services/aitop/goal';
import DayDetail from './DayDetail.vue';

const props = defineProps<{
  cells: MonthCell[];
  loads: Record<string, DayLoad>;
  counts: Record<string, number>;
  gaps: Record<string, number>;
  interrupts: Record<string, number>;
  totals: { planned: number; aitop: number; local: number; gap: number; interrupts: number };
  dayItems: Record<string, DayItem[]>;
  restDays: string[];
  selected: string;
  todayStr: string;
}>();

defineEmits<{ (e: 'select', date: string): void }>();

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

const dayNum = (date: string) => dayjs(date).format('D');
const isToday = (date: string) => date === props.todayStr;
const isRest = (date: string) => props.restDays.includes(date);
const load = (date: string) => props.loads[date];
const planned = (date: string) => load(date)?.planned ?? 0;
const gap = (date: string) => props.gaps[date] ?? 0;
const interruptCount = (date: string) => props.interrupts[date] ?? 0;
const fillPct = (date: string) => {
  const l = load(date);
  if (!l || isRest(date)) return 0;
  return Math.min(100, (l.planned / GOAL.dailyMax) * 100);
};
const over = (date: string) => !!load(date)?.over;
const stretch = (date: string) => !!load(date)?.stretch;
const accent = (date: string) => (over(date) ? 'rose' : stretch(date) ? 'orange' : 'indigo');

const cellClass = (cell: MonthCell) =>
  cn(
    '!h-auto min-h-[78px] w-full !flex-col !items-stretch !justify-start !gap-0 !whitespace-normal !rounded-xl !border !px-1.5 !py-1.5 !text-left !font-normal',
    '!text-slate-900 dark:!text-slate-100',
    !cell.inMonth && 'opacity-40',
    isRest(cell.date) && 'opacity-60',
    isToday(cell.date)
      ? '!border-indigo-500 !bg-indigo-500/[0.08]'
      : cell.date === props.selected
        ? '!border-indigo-500 !ring-2 !ring-indigo-500/25'
        : '!border-transparent hover:!bg-slate-100 dark:hover:!bg-white/[0.05]',
  );

const detailOf = (date: string) => {
  const l = load(date);
  return {
    date,
    isToday: isToday(date),
    isRest: isRest(date),
    over: over(date),
    stretch: stretch(date),
    planned: l?.planned ?? 0,
    target: isRest(date) ? 0 : GOAL.dailyHours,
    max: isRest(date) ? 0 : GOAL.dailyMax,
    aitop: l?.aitopLogged ?? 0,
    local: l?.localLogged ?? 0,
    gap: gap(date),
    interrupts: interruptCount(date),
    items: props.dayItems[date] ?? [],
  };
};
</script>

<template>
  <TooltipProvider :delay-duration="120">
    <div class="grid grid-cols-7 text-center text-[11px] opacity-55">
      <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
    </div>

    <div class="mt-1 grid grid-cols-7 gap-1">
      <Tooltip v-for="c in cells" :key="c.date" class="w-72 px-3 py-2 text-left font-normal">
        <Button variant="ghost" :class="cellClass(c)" @click="$emit('select', c.date)">
          <div class="flex w-full items-center justify-between gap-1">
            <span
              class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[12px] font-semibold leading-none"
              :class="isToday(c.date) ? 'bg-indigo-500 !text-white' : ''"
            >
              {{ dayNum(c.date) }}
            </span>
            <div class="flex items-center gap-1">
              <Badge
                v-if="interruptCount(c.date)"
                variant="destructive"
                icon="i-lucide-zap"
                class="!gap-0 !px-1 !py-0 !text-[10px]"
              />
              <Badge v-if="gap(c.date) > 0" variant="warning" class="!px-1 !py-0 !text-[10px]">
                {{ gap(c.date) }}h
              </Badge>
              <Badge v-if="isRest(c.date)" variant="secondary" class="!px-1 !py-0 !text-[10px]">休</Badge>
            </div>
          </div>

          <span class="mt-0.5 truncate text-[10px] leading-tight opacity-55">{{ lunarLabel(c.date) }}</span>

          <Progress
            class="mt-1 !h-1"
            :model-value="fillPct(c.date)"
            :accent="accent(c.date)"
          />

          <div class="mt-1 flex w-full items-baseline justify-between font-mono text-[10px] leading-none">
            <span
              :class="
                over(c.date)
                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                  : stretch(c.date)
                    ? 'font-semibold text-amber-600 dark:text-amber-400'
                    : ''
              "
            >
              排 {{ planned(c.date) }}h
            </span>
            <span class="opacity-55">{{ counts[c.date] ?? 0 }}条</span>
          </div>
        </Button>

        <template #content>
          <DayDetail v-bind="detailOf(c.date)" />
        </template>
      </Tooltip>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-70">
      <span class="font-mono">
        本月 排 {{ totals.planned }}h · AITOP 实 {{ totals.aitop }}h · 本地 {{ totals.local }}h
        <template v-if="totals.gap > 0"> · 待写回 {{ totals.gap }}h</template>
        <template v-if="totals.interrupts"> · 插单 {{ totals.interrupts }} 次</template>
      </span>
      <div class="flex items-center gap-3">
        <span class="flex items-center gap-1">
          <i class="i-lucide-zap text-[10px] text-rose-500 dark:text-rose-400" />插单
        </span>
        <span class="flex items-center gap-1">
          <i class="i-lucide-circle text-[8px] text-amber-500" />待写回
        </span>
      </div>
    </div>
  </TooltipProvider>
</template>
