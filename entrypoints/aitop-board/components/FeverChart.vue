<script lang="ts" setup>
import { computed } from 'vue';
import { Badge } from '@/components/ui';
import type { FeverPoint, Zone } from '@/services/aitop/plan';

const props = defineProps<{
  points: FeverPoint[];
  bufferTotal: number;
  consumedHours: number;
  zone: Zone;
}>();

const W = 360;
const H = 240;
const padL = 34;
const padR = 14;
const padT = 14;
const padB = 26;
const plotW = W - padL - padR;
const plotH = H - padT - padB;

const toX = (p: number) => padL + Math.min(1, Math.max(0, p)) * plotW;
const toY = (c: number) => padT + (1 - Math.min(1, Math.max(0, c))) * plotH;
const poly = (pts: Array<[number, number]>) =>
  pts.map(([x, y]) => `${toX(x).toFixed(1)},${toY(y).toFixed(1)}`).join(' ');

/** 三色区：消耗 − 进度的差值 ≤0.15 绿、≤0.4 黄、>0.4 红 */
const zones = computed(() => ({
  green: poly([[0, 0], [1, 0], [1, 1], [0.85, 1], [0, 0.15]]),
  yellow: poly([[0, 0.15], [0.85, 1], [0.6, 1], [0, 0.4]]),
  red: poly([[0, 0.4], [0.6, 1], [0, 1]]),
}));

const path = computed(() =>
  props.points
    .map((p, i) => `${i ? 'L' : 'M'} ${toX(p.progress).toFixed(1)} ${toY(p.consumed).toFixed(1)}`)
    .join(' '),
);

const zoneColor = (z: Zone) => (z === 'red' ? '#ff3b30' : z === 'yellow' ? '#ff9500' : '#34c759');

const remain = computed(() => Math.max(0, Math.round((props.bufferTotal - props.consumedHours) * 10) / 10));

const verdict = computed(() =>
  props.zone === 'red'
    ? '红区：禁止新排期，只允许插单替换（顶一条进一条）'
    : props.zone === 'yellow'
      ? '黄区：消耗快于进度，新活必须先顶掉一条'
      : '绿区：缓冲消耗跟得上进度，可以正常排',
);
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between gap-2">
      <div class="text-xs font-semibold">
        缓冲还剩 <span class="font-mono">{{ remain }}h</span> / {{ bufferTotal }}h
      </div>
      <Badge :variant="zone === 'red' ? 'destructive' : zone === 'yellow' ? 'warning' : 'success'">
        {{ zone === 'red' ? '红区' : zone === 'yellow' ? '黄区' : '绿区' }}
      </Badge>
    </div>

    <p class="text-[11px]" :class="zone === 'green' ? 'text-neutral-500' : 'text-apple-red'">{{ verdict }}</p>

    <svg :viewBox="`0 0 ${W} ${H}`" class="w-full h-auto overflow-visible">
      <polygon :points="zones.green" fill="#34c759" opacity="0.1" />
      <polygon :points="zones.yellow" fill="#ff9500" opacity="0.14" />
      <polygon :points="zones.red" fill="#ff3b30" opacity="0.14" />

      <line
        :x1="toX(0)"
        :y1="toY(0)"
        :x2="toX(1)"
        :y2="toY(1)"
        stroke="#8e8e93"
        stroke-width="1"
        stroke-dasharray="4 4"
        opacity="0.6"
      />

      <g v-for="t in [0, 0.5, 1]" :key="`y-${t}`">
        <line
          :x1="padL"
          :x2="W - padR"
          :y1="toY(t)"
          :y2="toY(t)"
          stroke="#8e8e93"
          stroke-opacity="0.18"
        />
        <text :x="padL - 6" :y="toY(t) + 3" text-anchor="end" style="font-size: 10px" fill="#8e8e93">
          {{ Math.round(t * 100) }}%
        </text>
      </g>

      <path v-if="path" :d="path" fill="none" stroke="#0a84ff" stroke-width="2" stroke-linejoin="round" />

      <circle
        v-for="p in points"
        :key="p.date"
        :cx="toX(p.progress)"
        :cy="toY(p.consumed)"
        :r="p.isToday ? 5 : 3"
        :fill="zoneColor(p.zone)"
        stroke="#ffffff"
        stroke-width="1.5"
      />

      <text :x="padL" :y="H - 8" style="font-size: 10px" fill="#8e8e93">本周进度 →</text>
      <text
        :x="W - padR"
        :y="H - 8"
        text-anchor="end"
        style="font-size: 10px"
        fill="#8e8e93"
      >
        ↑ 缓冲消耗
      </text>
    </svg>

    <p v-if="!points.length" class="text-[11px] text-neutral-400">本周还没有缓冲消耗记录</p>
  </div>
</template>
