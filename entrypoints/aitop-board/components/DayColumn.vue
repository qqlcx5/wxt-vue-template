<script lang="ts" setup>
import { computed } from 'vue';
import dayjs from 'dayjs';
import { Badge } from '@/components/ui';
import type { AitopItem, PlanEntry } from '@/types/aitop';
import { isDefect, type DayLoad } from '@/services/aitop/plan';

const props = defineProps<{
  date: string;
  load: DayLoad;
  entries: Array<{ item: AitopItem; entry: PlanEntry }>;
  selected: boolean;
  isToday: boolean;
}>();

defineEmits<{ (e: 'select'): void }>();

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const label = computed(() => `${dayjs(props.date).format('MM-DD')} 周${WEEKDAYS[dayjs(props.date).day()]}`);
const capacity = computed(() => props.load.plannable + props.load.buffer);
const fillPct = computed(() => Math.min(100, (props.load.planned / capacity.value) * 100));
const plannablePct = computed(() => (props.load.plannable / capacity.value) * 100);
</script>

<template>
  <div
    role="button"
    tabindex="0"
    class="rounded-2xl bg-white dark:bg-[#1C1C1E] p-3 border transition-all cursor-pointer select-none focus:outline-none"
    :class="[
      selected
        ? 'border-apple-blue ring-2 ring-apple-blue/20'
        : 'border-black/[0.06] dark:border-white/[0.08] hover:border-black/[0.12]',
    ]"
    @click="$emit('select')"
    @keydown.enter.prevent="$emit('select')"
  >
    <div class="flex items-center justify-between">
      <span class="text-xs font-semibold">{{ label }}</span>
      <Badge v-if="isToday" variant="primary">今天</Badge>
    </div>

    <div class="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.1]">
      <div
        class="h-full rounded-full transition-all duration-300"
        :class="load.over ? 'bg-apple-red' : 'bg-apple-blue'"
        :style="{ width: `${fillPct}%` }"
      />
      <div class="absolute inset-y-0 w-px bg-black/25 dark:bg-white/30" :style="{ left: `${plannablePct}%` }" />
    </div>

    <div class="mt-1.5 flex items-center justify-between text-[11px]">
      <span :class="load.over ? 'text-apple-red font-semibold' : 'text-neutral-600 dark:text-neutral-300'">
        已排 {{ load.planned }}h / 可排 {{ load.plannable }}h
      </span>
      <span class="text-neutral-400">缓冲 {{ load.buffer }}h</span>
    </div>

    <div class="mt-1 text-[11px] text-neutral-500">
      AITOP {{ load.aitopLogged }}h · 本地 {{ load.localLogged }}h
    </div>

    <ul v-if="entries.length" class="mt-2 flex flex-col gap-1">
      <li v-for="e in entries" :key="e.item.objectId" class="flex items-center gap-1.5 text-[11px]">
        <i
          :class="isDefect(e.item) ? 'i-lucide-bug text-apple-red' : 'i-lucide-check-square text-neutral-400'"
          class="text-[11px] shrink-0"
        />
        <span class="flex-1 truncate">{{ e.item.name || e.item.key }}</span>
        <span class="shrink-0 text-neutral-400">{{ e.entry.appetite }}h</span>
      </li>
    </ul>
    <p v-else class="mt-2 text-[11px] text-neutral-400">未排期</p>
  </div>
</template>
