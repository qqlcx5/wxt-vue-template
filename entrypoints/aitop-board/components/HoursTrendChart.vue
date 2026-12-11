<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useDark } from '@vueuse/core';
import type { WeekPoint } from '@/services/aitop/plan';
import { chartPalette } from '../palette';

const props = defineProps<{
  weeks: WeekPoint[];
  baseline?: number;
}>();

const isDark = useDark({ initialValue: 'light' });
const c = computed(() => chartPalette(isDark.value));
const hover = ref<number | null>(null);

const W = 1200;
const H = 320;
const padL = 52;
const padR = 20;
const padT = 26;
const padB = 30;
const plotW = W - padL - padR;
const plotH = H - padT - padB;

const maxVal = computed(() => {
  const raw = Math.max(10, props.baseline ?? 0, ...props.weeks.flatMap((w) => [w.planned, w.aitop, w.local]));
  return raw * 1.15;
});

const groupW = computed(() => plotW / Math.max(1, props.weeks.length));
const barW = computed(() => Math.min(26, groupW.value / 4.4));
const toY = (v: number) => padT + plotH * (1 - Math.min(1, v / maxVal.value));
const centerX = (i: number) => padL + groupW.value * (i + 0.5);

const bars = computed(() =>
  props.weeks.map((w, i) => {
    const cx = centerX(i);
    const offsets = [-1.6, -0.5, 0.6];
    const values = [w.planned, w.aitop, w.local];
    const colors = [c.value.planned, c.value.actual, c.value.local];
    return values.map((v, k) => ({
      key: `${w.weekStart}-${k}`,
      x: cx + offsets[k]! * barW.value,
      y: toY(v),
      h: Math.max(0, padT + plotH - toY(v)),
      color: colors[k]!,
      value: v,
    }));
  }),
);

const yTicks = computed(() => [0, 0.5, 1].map((r) => ({ val: Math.round(maxVal.value * r), y: toY(maxVal.value * r) })));
const active = computed(() => (hover.value === null ? null : props.weeks[hover.value] ?? null));
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <div class="flex flex-wrap items-center gap-3">
        <span class="flex items-center gap-1">
          <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: c.planned }" />计划
        </span>
        <span class="flex items-center gap-1">
          <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: c.actual }" />AITOP 实际
        </span>
        <span class="flex items-center gap-1">
          <i class="inline-block h-2 w-2 rounded-sm" :style="{ background: c.local }" />本地登记
        </span>
        <span class="flex items-center gap-1 text-rose-500 dark:text-rose-400">● 插单次数</span>
      </div>
      <div v-if="active" class="font-mono opacity-70">
        {{ active.label }} 周 · 计划 {{ active.planned }}h · AITOP {{ active.aitop }}h · 本地 {{ active.local }}h ·
        插单 {{ active.interrupts }} 次
      </div>
    </div>

    <svg :viewBox="`0 0 ${W} ${H}`" class="h-auto w-full overflow-visible" @mouseleave="hover = null">
      <g v-for="t in yTicks" :key="`yt-${t.y}`">
        <line :x1="padL" :x2="W - padR" :y1="t.y" :y2="t.y" :stroke="c.axis" stroke-opacity="0.16" />
        <text :x="padL - 6" :y="t.y + 3" text-anchor="end" style="font-size: 10px" :fill="c.axis">
          {{ t.val }}h
        </text>
      </g>

      <line
        v-if="baseline"
        :x1="padL"
        :x2="W - padR"
        :y1="toY(baseline)"
        :y2="toY(baseline)"
        :stroke="c.axis"
        stroke-width="1"
        stroke-dasharray="4 4"
        opacity="0.7"
      />
      <text
        v-if="baseline"
        :x="W - padR"
        :y="toY(baseline) - 4"
        text-anchor="end"
        style="font-size: 10px"
        :fill="c.axis"
      >
        基线 {{ baseline }}h
      </text>

      <g v-for="(group, i) in bars" :key="`g-${i}`">
        <rect
          v-for="b in group"
          :key="b.key"
          :x="b.x"
          :y="b.y"
          :width="barW"
          :height="b.h"
          rx="2"
          :fill="b.color"
          :opacity="hover === null || hover === i ? 0.9 : 0.35"
        />
        <circle v-if="weeks[i]!.interrupts > 0" :cx="centerX(i)" :cy="padT + 6" r="4" :fill="c.bad" />
        <text
          v-if="weeks[i]!.interrupts > 0"
          :x="centerX(i)"
          :y="padT + 9"
          text-anchor="middle"
          style="font-size: 9px; font-weight: 600"
          fill="#ffffff"
        >
          {{ weeks[i]!.interrupts }}
        </text>
        <rect
          :x="padL + groupW * i"
          :y="padT"
          :width="groupW"
          :height="plotH"
          fill="transparent"
          class="cursor-pointer"
          @mouseenter="hover = i"
        />
      </g>

      <g v-for="(w, i) in weeks" :key="`xt-${w.weekStart}`">
        <text :x="centerX(i)" :y="H - 8" text-anchor="middle" style="font-size: 10px" :fill="c.axis">
          {{ w.label }}
        </text>
      </g>
    </svg>
  </div>
</template>
