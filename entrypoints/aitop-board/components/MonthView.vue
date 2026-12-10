<script lang="ts" setup>
import dayjs from 'dayjs';
import { Button } from '@/components/ui';
import { lunarLabel } from '@/utils/lunar';
import type { DayLoad, MonthCell } from '@/services/aitop/plan';

const props = defineProps<{
  title: string;
  cells: MonthCell[];
  loads: Record<string, DayLoad>;
  counts: Record<string, number>;
  selected: string;
  todayStr: string;
}>();

defineEmits<{
  (e: 'select', date: string): void;
  (e: 'shift', n: number): void;
  (e: 'today'): void;
}>();

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

const dayNum = (date: string) => dayjs(date).format('D');
const isWeekend = (date: string) => [0, 6].includes(dayjs(date).day());
const fillPct = (date: string) => {
  const load = props.loads[date];
  if (!load) return 0;
  return Math.min(100, (load.planned / (load.plannable + load.buffer)) * 100);
};
</script>

<template>
  <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
    <div class="flex items-center justify-between">
      <span class="text-sm font-semibold tracking-tight">{{ title }}</span>
      <div class="flex items-center gap-0.5">
        <Button variant="ghost" size="icon-sm" icon="i-lucide-chevron-up" @click="$emit('shift', -1)" />
        <Button variant="ghost" size="icon-sm" icon="i-lucide-chevron-down" @click="$emit('shift', 1)" />
      </div>
    </div>

    <div class="mt-2 grid grid-cols-7 text-center text-[11px] text-neutral-400">
      <span v-for="w in WEEKDAYS" :key="w">{{ w }}</span>
    </div>

    <div class="mt-1 grid grid-cols-7 gap-1">
      <button
        v-for="c in cells"
        :key="c.date"
        type="button"
        class="flex flex-col items-center rounded-xl border px-1 py-1.5 transition-all cursor-pointer focus:outline-none"
        :class="[
          c.date === todayStr
            ? 'border-apple-blue bg-apple-blue text-white'
            : c.date === selected
              ? 'border-apple-blue ring-2 ring-apple-blue/25'
              : 'border-transparent hover:bg-black/[0.03] dark:hover:bg-white/[0.05]',
          c.inMonth ? '' : 'opacity-40',
        ]"
        @click="$emit('select', c.date)"
      >
        <span
          class="text-[13px] font-semibold leading-tight"
          :class="
            c.date === todayStr
              ? 'text-white'
              : isWeekend(c.date)
                ? 'text-neutral-400'
                : 'text-neutral-900 dark:text-neutral-100'
          "
        >
          {{ dayNum(c.date) }}
        </span>
        <span class="text-[10px] leading-tight" :class="c.date === todayStr ? 'text-white/85' : 'text-neutral-400'">
          {{ lunarLabel(c.date) }}
        </span>

        <span class="mt-1 h-1 w-7 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/10">
          <span
            class="block h-full rounded-full transition-all duration-300"
            :class="
              loads[c.date]?.over
                ? 'bg-apple-red'
                : c.date === todayStr
                  ? 'bg-white'
                  : 'bg-apple-blue'
            "
            :style="{ width: `${fillPct(c.date)}%` }"
          />
        </span>
        <span
          class="mt-0.5 text-[9px] leading-tight"
          :class="c.date === todayStr ? 'text-white/85' : 'text-neutral-400'"
        >
          {{ loads[c.date]?.planned ?? 0 }}h · {{ counts[c.date] ?? 0 }}条
        </span>
      </button>
    </div>

    <div class="mt-2 flex items-center justify-between text-[11px] text-neutral-400">
      <span>蓝条 = 当天已排占容量；红条 = 已超可排量</span>
      <Button variant="ghost" size="sm" class="text-apple-blue" @click="$emit('today')">今天</Button>
    </div>
  </div>
</template>
