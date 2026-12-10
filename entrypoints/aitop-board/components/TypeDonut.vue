<script lang="ts" setup>
import { computed } from 'vue';
import type { TypeSlice } from '@/services/aitop/plan';

const props = defineProps<{ slices: TypeSlice[] }>();

const COLORS = ['#0a84ff', '#34c759', '#ff9500', '#af52de', '#5ac8fa', '#ff3b30', '#8e8e93'];

const R = 42;
const C = 2 * Math.PI * R;

const segments = computed(() => {
  let offset = 0;
  return props.slices.map((s, i) => {
    const len = s.share * C;
    const seg = {
      key: s.name,
      color: COLORS[i % COLORS.length]!,
      dasharray: `${len} ${C - len}`,
      dashoffset: -offset,
    };
    offset += len;
    return seg;
  });
});

const total = computed(() => Math.round(props.slices.reduce((a, s) => a + s.hours, 0) * 10) / 10);
const colorOf = (i: number) => COLORS[i % COLORS.length]!;
</script>

<template>
  <div class="flex flex-wrap items-center gap-4">
    <div class="relative h-32 w-32 shrink-0">
      <svg viewBox="0 0 100 100" class="h-full w-full -rotate-90">
        <circle cx="50" cy="50" :r="R" fill="none" class="stroke-black/[0.06] dark:stroke-white/10" stroke-width="14" />
        <circle
          v-for="seg in segments"
          :key="seg.key"
          cx="50"
          cy="50"
          :r="R"
          fill="none"
          :stroke="seg.color"
          stroke-width="14"
          :stroke-dasharray="seg.dasharray"
          :stroke-dashoffset="seg.dashoffset"
        />
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center">
        <span class="font-mono text-sm font-semibold">{{ total }}h</span>
        <span class="text-[10px] text-neutral-400">近 4 周</span>
      </div>
    </div>

    <div class="flex min-w-[160px] flex-1 flex-col gap-1.5">
      <div v-for="(s, i) in slices" :key="s.name" class="flex items-center gap-2 text-xs">
        <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ background: colorOf(i) }" />
        <span class="truncate">{{ s.name }}</span>
        <span class="ml-auto font-mono text-[11px]">{{ s.hours }}h</span>
        <span class="w-10 text-right font-mono text-[11px] text-neutral-400">{{ Math.round(s.share * 100) }}%</span>
      </div>
      <p v-if="!slices.length" class="text-[11px] text-neutral-400">近 4 周还没有 AITOP 工时记录</p>
    </div>
  </div>
</template>
