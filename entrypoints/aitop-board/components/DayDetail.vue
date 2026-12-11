<script lang="ts" setup>
import { computed } from 'vue';
import dayjs from 'dayjs';
import { lunarLabel } from '@/utils/lunar';
import type { DayItem } from '@/types/aitop';

const props = defineProps<{
  date: string;
  isToday: boolean;
  isRest: boolean;
  over: boolean;
  stretch: boolean;
  planned: number;
  target: number;
  max: number;
  aitop: number;
  local: number;
  gap: number;
  interrupts: number;
  items: DayItem[];
}>();

const WEEKDAY_OF = ['日', '一', '二', '三', '四', '五', '六'];

const fullDate = (date: string) => `${dayjs(date).format('MM-DD')} 周${WEEKDAY_OF[dayjs(date).day()]}`;

const short = computed(() => Math.max(0, Math.round((props.target - props.planned) * 10) / 10));
const under = computed(() => !props.isRest && !props.over && !props.stretch && short.value > 0);

const defects = computed(() => props.items.filter((i) => i.planned && i.defect));
const tasks = computed(() => props.items.filter((i) => i.planned && !i.defect));
const unplanned = computed(() => props.items.filter((i) => !i.planned));
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-semibold">{{ fullDate(date) }} · {{ lunarLabel(date) }}</span>
      <span v-if="isToday" class="rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] text-white">今天</span>
    </div>

    <div class="font-mono text-[11px] text-white/70">
      已排 {{ planned }}h / 目标 {{ target }}h（软上限 {{ max }}h） · AITOP {{ aitop }}h · 本地 {{ local }}h
    </div>
    <div v-if="isRest" class="text-[11px] text-white/60">休息日：今天不排</div>
    <div v-else-if="over" class="text-[11px] text-rose-300">
      超 {{ max }}h 软上限：只是提醒，不会拦你
    </div>
    <div v-else-if="stretch" class="text-[11px] text-amber-300">
      {{ target }}–{{ max }}h：在吃弹性，还在软上限内
    </div>
    <div v-else-if="under" class="text-[11px] text-white/60">还没排满，还差 {{ short }}h</div>
    <div v-if="gap > 0" class="text-[11px] text-amber-300">本地已记 {{ gap }}h 还没写回 AITOP</div>
    <div v-if="interrupts" class="text-[11px] text-rose-300">插单 {{ interrupts }} 次</div>

    <div v-if="defects.length" class="flex flex-col gap-1">
      <span class="text-[10px] text-white/50">缺陷 {{ defects.length }}</span>
      <div v-for="d in defects" :key="d.objectId" class="flex items-center gap-1.5 text-[11px]">
        <i class="i-lucide-bug shrink-0 text-[11px] text-rose-400" />
        <span class="flex-1 truncate">{{ d.name }}</span>
        <span class="shrink-0 font-mono text-white/50">{{ d.appetite }}h</span>
      </div>
    </div>

    <div v-if="tasks.length" class="flex flex-col gap-1">
      <span class="text-[10px] text-white/50">任务 {{ tasks.length }}</span>
      <div v-for="t in tasks" :key="t.objectId" class="flex items-center gap-1.5 text-[11px]">
        <i class="i-lucide-check-square shrink-0 text-[11px] text-white/60" />
        <span class="flex-1 truncate">{{ t.name }}</span>
        <span class="shrink-0 font-mono text-white/50">{{ t.appetite }}h</span>
      </div>
    </div>

    <div v-if="unplanned.length" class="flex flex-col gap-1">
      <span class="text-[10px] text-white/50">有工时但没排期 {{ unplanned.length }}</span>
      <div v-for="u in unplanned" :key="u.objectId" class="flex items-center gap-1.5 text-[11px]">
        <i
          class="shrink-0 text-[11px]"
          :class="u.defect ? 'i-lucide-bug text-rose-400' : 'i-lucide-clock text-white/60'"
        />
        <span class="flex-1 truncate">{{ u.name }}</span>
        <span class="shrink-0 font-mono text-white/50">{{ u.logged }}h</span>
      </div>
    </div>

    <div v-if="!items.length" class="text-[11px] text-white/60">这天没有排期，也没有工时记录</div>
  </div>
</template>
