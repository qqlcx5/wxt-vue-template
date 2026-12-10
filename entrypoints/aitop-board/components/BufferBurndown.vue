<script lang="ts" setup>
import { computed } from 'vue';
import type { BurnPoint } from '@/services/aitop/plan';

const props = defineProps<{ points: BurnPoint[]; total: number }>();

const W = 720;
const H = 220;
const padL = 36;
const padR = 16;
const padT = 16;
const padB = 26;
const plotW = W - padL - padR;
const plotH = H - padT - padB;

const maxVal = computed(() => Math.max(1, props.total));
const toX = (i: number) =>
  padL + (props.points.length > 1 ? (i / (props.points.length - 1)) * plotW : plotW / 2);
const toY = (v: number) => padT + plotH * (1 - Math.min(1, Math.max(0, v / maxVal.value)));

const idealPath = computed(() =>
  props.points.map((p, i) => `${i ? 'L' : 'M'} ${toX(i).toFixed(1)} ${toY(p.ideal).toFixed(1)}`).join(' '),
);

const actuals = computed(() =>
  props.points
    .map((p, i) => ({ i, label: p.label, value: p.actual, ideal: p.ideal }))
    .filter((x): x is { i: number; label: string; value: number; ideal: number } => x.value !== null),
);

const actualPath = computed(() =>
  actuals.value.map((a, k) => `${k ? 'L' : 'M'} ${toX(a.i).toFixed(1)} ${toY(a.value).toFixed(1)}`).join(' '),
);

const last = computed(() => actuals.value[actuals.value.length - 1] ?? null);
const behind = computed(() => (last.value ? last.value.value < last.value.ideal - 0.2 : false));
const yTicks = computed(() => [0, 0.5, 1].map((r) => ({ val: Math.round(maxVal.value * r * 10) / 10, y: toY(maxVal.value * r) })));
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <div class="flex items-center gap-3">
        <span class="flex items-center gap-1">
          <i class="inline-block h-2 w-2 rounded-sm bg-[#0a84ff]" />实际剩余
        </span>
        <span class="flex items-center gap-1 text-neutral-400">
          <i class="inline-block h-0.5 w-3 bg-neutral-400" />匀速理想线
        </span>
      </div>
      <span v-if="last" :class="behind ? 'text-apple-red' : 'text-neutral-500'">
        截至 {{ last.label }}：还剩 {{ last.value }}h（理想 {{ last.ideal }}h）·
        {{ behind ? '消耗快于计划，别再往里塞活' : '消耗在计划内' }}
      </span>
    </div>

    <svg :viewBox="`0 0 ${W} ${H}`" class="h-auto w-full overflow-visible">
      <g v-for="t in yTicks" :key="`y-${t.y}`">
        <line :x1="padL" :x2="W - padR" :y1="t.y" :y2="t.y" stroke="#8e8e93" stroke-opacity="0.16" />
        <text :x="padL - 6" :y="t.y + 3" text-anchor="end" style="font-size: 10px" fill="#8e8e93">{{ t.val }}h</text>
      </g>

      <path :d="idealPath" fill="none" stroke="#8e8e93" stroke-width="1.5" stroke-dasharray="4 4" />

      <path v-if="actualPath" :d="actualPath" fill="none" stroke="#0a84ff" stroke-width="2.5" stroke-linejoin="round" />

      <g v-for="a in actuals" :key="`p-${a.i}`">
        <circle
          :cx="toX(a.i)"
          :cy="toY(a.value)"
          :r="a.i === last?.i ? 4.5 : 3"
          :fill="a.value < a.ideal - 0.2 ? '#ff3b30' : '#0a84ff'"
          stroke="#ffffff"
          stroke-width="1.5"
        />
      </g>

      <g v-for="(p, i) in points" :key="`x-${p.date}`">
        <text :x="toX(i)" :y="H - 8" text-anchor="middle" style="font-size: 10px" fill="#8e8e93">
          {{ p.label }}
        </text>
      </g>
    </svg>

    <p v-if="!actuals.length" class="text-[11px] text-neutral-400">本周还没有缓冲消耗记录</p>
  </div>
</template>
