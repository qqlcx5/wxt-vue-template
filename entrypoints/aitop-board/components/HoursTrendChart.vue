<script lang="ts" setup>
import { computed, ref } from 'vue';
import type { WeekPoint } from '@/services/aitop/plan';

const props = defineProps<{
  weeks: WeekPoint[];
  baseline?: number;
}>();

const hover = ref<number | null>(null);

const W = 720;
const H = 240;
const padL = 40;
const padR = 16;
const padT = 22;
const padB = 26;
const plotW = W - padL - padR;
const plotH = H - padT - padB;

const maxVal = computed(() => {
  const raw = Math.max(10, props.baseline ?? 0, ...props.weeks.flatMap((w) => [w.planned, w.aitop, w.local]));
  return raw * 1.15;
});

const groupW = computed(() => plotW / Math.max(1, props.weeks.length));
const barW = computed(() => Math.min(16, groupW.value / 4.4));
const toY = (v: number) => padT + plotH * (1 - Math.min(1, v / maxVal.value));
const centerX = (i: number) => padL + groupW.value * (i + 0.5);

const bars = computed(() =>
  props.weeks.map((w, i) => {
    const cx = centerX(i);
    const offsets = [-1.6, -0.5, 0.6];
    const values = [w.planned, w.aitop, w.local];
    const colors = ['#0a84ff', '#34c759', '#ff9500'];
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
      <div class="flex items-center gap-3">
        <span class="flex items-center gap-1"><i class="h-2 w-2 rounded-sm bg-[#0a84ff] inline-block" />计划</span>
        <span class="flex items-center gap-1"><i class="h-2 w-2 rounded-sm bg-[#34c759] inline-block" />AITOP 实际</span>
        <span class="flex items-center gap-1"><i class="h-2 w-2 rounded-sm bg-[#ff9500] inline-block" />本地登记</span>
        <span class="flex items-center gap-1 text-apple-red">● 插单次数</span>
      </div>
      <div v-if="active" class="font-mono text-neutral-500">
        {{ active.label }} 周 · 计划 {{ active.planned }}h · AITOP {{ active.aitop }}h · 本地 {{ active.local }}h ·
        插单 {{ active.interrupts }} 次 · 缓冲 {{ active.buffer }}h
      </div>
    </div>

    <svg :viewBox="`0 0 ${W} ${H}`" class="w-full h-auto overflow-visible" @mouseleave="hover = null">
      <g v-for="t in yTicks" :key="`yt-${t.y}`">
        <line :x1="padL" :x2="W - padR" :y1="t.y" :y2="t.y" stroke="#8e8e93" stroke-opacity="0.16" />
        <text :x="padL - 6" :y="t.y + 3" text-anchor="end" style="font-size: 10px" fill="#8e8e93">
          {{ t.val }}h
        </text>
      </g>

      <line
        v-if="baseline"
        :x1="padL"
        :x2="W - padR"
        :y1="toY(baseline)"
        :y2="toY(baseline)"
        stroke="#8e8e93"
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
        fill="#8e8e93"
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
          :opacity="hover === null || hover === i ? 0.85 : 0.4"
        />
        <circle
          v-if="weeks[i]!.interrupts > 0"
          :cx="centerX(i)"
          :cy="padT + 6"
          r="4"
          fill="#ff3b30"
          opacity="0.85"
        />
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
        <text :x="centerX(i)" :y="H - 8" text-anchor="middle" style="font-size: 10px" fill="#8e8e93">
          {{ w.label }}
        </text>
      </g>
    </svg>
  </div>
</template>
