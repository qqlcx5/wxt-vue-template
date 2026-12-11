<script lang="ts" setup>
import dayjs from 'dayjs';
import { Badge, Button, Progress, Tooltip, TooltipProvider } from '@/components/ui';
import { cn } from '@/utils/cn';
import { lunarLabel } from '@/utils/lunar';
import type { AitopItem, DayItem, PlanEntry } from '@/types/aitop';
import { isDefect, type DayLoad } from '@/services/aitop/plan';
import { GOAL } from '@/services/aitop/goal';
import DayDetail from './DayDetail.vue';

const props = defineProps<{
  days: string[];
  loads: Record<string, DayLoad>;
  entries: Record<string, Array<{ item: AitopItem; entry: PlanEntry }>>;
  dayItems: Record<string, DayItem[]>;
  gaps: Record<string, number>;
  interrupts: Record<string, number>;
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
const entriesOf = (date: string) => props.entries[date] ?? [];
const itemsOf = (date: string) => props.dayItems[date] ?? [];

const target = (date: string) => (isRest(date) ? 0 : GOAL.dailyHours);
const max = (date: string) => (isRest(date) ? 0 : GOAL.dailyMax);
const fillPct = (date: string) => {
  const l = load(date);
  if (!l || max(date) <= 0) return 0;
  return Math.min(100, (l.planned / max(date)) * 100);
};
const targetPct = (date: string) => (max(date) > 0 ? (target(date) / max(date)) * 100 : 0);
const accent = (date: string) => (load(date)?.over ? 'rose' : load(date)?.stretch ? 'orange' : 'indigo');

/** 单元格只留「可跨天比较」的信息：一根容量条 + 一行数字；其余交给悬浮详情 */
const cellClass = (date: string) =>
  cn(
    '!h-auto min-h-[124px] w-full !flex-col !items-stretch !justify-start !gap-0 !whitespace-normal !rounded-xl !border !px-2 !py-2 !text-left !font-normal',
    '!text-slate-900 dark:!text-slate-100',
    isRest(date) && 'opacity-60',
    isToday(date)
      ? '!border-indigo-500 !bg-indigo-500/[0.08]'
      : date === props.selected
        ? '!border-indigo-500 !bg-indigo-500/[0.04] !ring-2 !ring-indigo-500/25'
        : '!border-slate-200/90 !bg-white hover:!bg-slate-50 dark:!border-[#292556] dark:!bg-[#171433] dark:hover:!bg-[#1d1942]',
  );

const detailOf = (date: string) => {
  const l = load(date);
  return {
    date,
    isToday: isToday(date),
    isRest: isRest(date),
    over: !!l?.over,
    stretch: !!l?.stretch,
    planned: l?.planned ?? 0,
    target: target(date),
    max: max(date),
    aitop: l?.aitopLogged ?? 0,
    local: l?.localLogged ?? 0,
    gap: props.gaps[date] ?? 0,
    interrupts: props.interrupts[date] ?? 0,
    items: itemsOf(date),
  };
};
</script>

<template>
  <TooltipProvider :delay-duration="120">
    <div class="grid grid-cols-7 text-center text-[11px] opacity-55">
      <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
    </div>

    <div class="mt-1 grid grid-cols-7 gap-1">
      <Tooltip v-for="d in days" :key="d" class="w-72 px-3 py-2 text-left font-normal">
        <Button variant="ghost" :class="cellClass(d)" @click="$emit('select', d)">
          <div class="flex w-full items-center justify-between gap-1">
            <span
              class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[13px] font-bold leading-none"
              :class="isToday(d) ? 'bg-indigo-500 !text-white' : ''"
            >
              {{ dayNum(d) }}
            </span>
            <div class="flex flex-wrap items-center justify-end gap-1">
              <Badge
                v-if="interrupts[d]"
                variant="destructive"
                icon="i-lucide-zap"
                class="!gap-0.5 !px-1.5 !py-0 !text-[10px]"
              >
                {{ interrupts[d] }}
              </Badge>
              <Badge v-if="gaps[d] && gaps[d]! > 0" variant="warning" class="!px-1.5 !py-0 !text-[10px]">
                {{ gaps[d] }}h
              </Badge>
              <Badge v-if="isRest(d)" variant="secondary" class="!px-1.5 !py-0 !text-[10px]">休</Badge>
            </div>
          </div>

          <span class="mt-0.5 truncate text-[10px] leading-tight opacity-55">{{ lunarLabel(d) }}</span>

          <div class="relative mt-2">
            <Progress :model-value="fillPct(d)" :accent="accent(d)" class="!h-1.5" />
            <span
              v-if="max(d) > 0"
              class="absolute inset-y-0 w-px bg-slate-400 dark:bg-white/60"
              :style="{ left: `${targetPct(d)}%` }"
            />
          </div>

          <div class="mt-1 flex w-full items-baseline justify-between font-mono text-[11px] leading-none">
            <span
              :class="
                load(d)?.over
                  ? 'font-semibold text-rose-600 dark:text-rose-400'
                  : load(d)?.stretch
                    ? 'font-semibold text-amber-600 dark:text-amber-400'
                    : ''
              "
            >
              {{ load(d)?.planned ?? 0 }}<span class="opacity-55">/{{ target(d) }}h</span>
            </span>
            <span class="text-[10px] opacity-55">实 {{ load(d)?.aitopLogged ?? 0 }}h</span>
          </div>

          <div class="mt-auto flex w-full flex-wrap items-center gap-1 pt-1.5 xl:hidden">
            <span
              v-for="i in itemsOf(d).slice(0, 8)"
              :key="i.objectId"
              class="h-1.5 w-1.5 rounded-full"
              :class="
                !i.planned
                  ? 'border border-amber-500 dark:border-amber-400'
                  : i.defect
                    ? 'bg-rose-500'
                    : 'bg-indigo-500'
              "
            />
            <span v-if="itemsOf(d).length > 8" class="font-mono text-[9px] opacity-55">
              +{{ itemsOf(d).length - 8 }}
            </span>
            <span v-if="!itemsOf(d).length" class="text-[10px] opacity-40">
              {{ isRest(d) ? '不占容量' : '未排期' }}
            </span>
          </div>

          <ul v-if="entriesOf(d).length" class="mt-1.5 hidden w-full flex-col gap-1 xl:flex">
            <li v-for="e in entriesOf(d).slice(0, 3)" :key="e.item.objectId" class="flex items-center gap-1.5 text-[11px]">
              <i
                :class="isDefect(e.item) ? 'i-lucide-bug text-rose-500 dark:text-rose-400' : 'i-lucide-check-square opacity-45'"
                class="shrink-0 text-[11px]"
              />
              <span class="flex-1 truncate">{{ e.item.name || e.item.key }}</span>
              <span class="shrink-0 font-mono opacity-55">{{ e.entry.appetite }}h</span>
            </li>
            <li v-if="entriesOf(d).length > 3" class="text-[10px] opacity-55">
              另有 {{ entriesOf(d).length - 3 }} 条
            </li>
          </ul>
          <p v-else class="mt-1.5 hidden w-full text-[11px] opacity-40 xl:block">
            {{ isRest(d) ? '休息日：今天不排' : '未排期' }}
          </p>
        </Button>

        <template #content>
          <DayDetail v-bind="detailOf(d)" />
        </template>
      </Tooltip>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-70">
      <span>竖线是 8h 目标；越过竖线是在吃弹性，超过 10h 才标红</span>
      <div class="flex flex-wrap items-center gap-3 xl:hidden">
        <span class="flex items-center gap-1"><span class="h-1.5 w-1.5 rounded-full bg-indigo-500" />任务</span>
        <span class="flex items-center gap-1"><span class="h-1.5 w-1.5 rounded-full bg-rose-500" />缺陷</span>
        <span class="flex items-center gap-1">
          <span class="h-1.5 w-1.5 rounded-full border border-amber-500" />有工时没排期
        </span>
      </div>
    </div>
  </TooltipProvider>
</template>
