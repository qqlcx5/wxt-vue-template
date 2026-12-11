<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useDark } from '@vueuse/core';
import type { WeekPoint } from '@/services/aitop/plan';
import { chartPalette } from '../palette';

const props = defineProps<{ weeks: WeekPoint[]; mean: number }>();

const isDark = useDark({ initialValue: 'light' });
const c = computed(() => chartPalette(isDark.value));
const hover = ref<number | null>(null);

const W = 1200;
const H = 200;
const padL = 52;
const padR = 20;
const padT = 14;
const padB = 28;
const plotW = W - padL - padR;
const plotH = H - padT - padB;

const maxVal = computed(() => Math.max(10, props.mean, ...props.weeks.map((w) => w.aitop)) * 1.15);
const groupW = computed(() => plotW / Math.max(1, props.weeks.length));
const barW = computed(() => Math.min(44, groupW.value / 2.6));
const toY = (v: number) => padT + plotH * (1 - Math.min(1, v / maxVal.value));
const centerX = (i: number) => padL + groupW.value * (i + 0.5);
const yTicks = computed(() => [0, 0.5, 1].map((r) => ({ val: Math.round(maxVal.value * r), y: toY(maxVal.value * r) })));
const active = computed(() => (hover.value === null ? null : (props.weeks[hover.value] ?? null)));
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-60">
      <span>近 {{ weeks.length }} 周实际工时（虚线 = 均值 {{ mean }}h）</span>
      <span v-if="active" class="font-mono">
        {{ active.label }} 周 · AITOP {{ active.aitop }}h · 本地 {{ active.local }}h · 插单 {{ active.interrupts }} 次
      </span>
    </div>

    <svg :viewBox="`0 0 ${W} ${H}`" class="h-auto w-full overflow-visible" @mouseleave="hover = null">
      <g v-for="t in yTicks" :key="`yt-${t.y}`">
        <line :x1="padL" :x2="W - padR" :y1="t.y" :y2="t.y" :stroke="c.axis" stroke-opacity="0.16" />
        <text :x="padL - 6" :y="t.y + 3" text-anchor="end" style="font-size: 10px" :fill="c.axis">{{ t.val }}h</text>
      </g>

      <line
        v-if="mean > 0"
        :x1="padL"
        :x2="W - padR"
        :y1="toY(mean)"
        :y2="toY(mean)"
        :stroke="c.axis"
        stroke-width="1"
        stroke-dasharray="4 4"
        opacity="0.7"
      />
      <text
        v-if="mean > 0"
        :x="W - padR"
        :y="toY(mean) - 4"
        text-anchor="end"
        style="font-size: 10px"
        :fill="c.axis"
      >
        均值 {{ mean }}h
      </text>

      <g v-for="(w, i) in weeks" :key="`b-${w.weekStart}`">
        <rect
          :x="centerX(i) - barW / 2"
          :y="toY(w.aitop)"
          :width="barW"
          :height="Math.max(0, padT + plotH - toY(w.aitop))"
          rx="2"
          :fill="c.actual"
          :opacity="hover === null || hover === i ? 0.9 : 0.35"
        />
        <circle v-if="w.interrupts > 0" :cx="centerX(i)" :cy="padT + 4" r="4" :fill="c.bad" />
        <text
          v-if="w.interrupts > 0"
          :x="centerX(i)"
          :y="padT + 7"
          text-anchor="middle"
          style="font-size: 9px; font-weight: 600"
          fill="#ffffff"
        >
          {{ w.interrupts }}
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
        <text :x="centerX(i)" :y="H - 8" text-anchor="middle" style="font-size: 10px" :fill="c.axis">
          {{ w.label }}
        </text>
      </g>
    </svg>
  </div>
</template>
