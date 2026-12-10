<script lang="ts" setup>
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    values: number[];
    /** 需要高亮的柱子下标（-1 表示无） */
    highlightIndex?: number;
    /** 均值线，0 表示不画 */
    mean?: number;
    /** 标准差带宽，0 表示不画 */
    sd?: number;
    isDark?: boolean;
    height?: number;
  }>(),
  {
    highlightIndex: -1,
    mean: 0,
    sd: 0,
    isDark: true,
    height: 44,
  },
);

const W = 200;
const PAD_B = 2;
const plotH = computed(() => props.height - PAD_B - 2);

const axisMax = computed(() => {
  let m = 0;
  for (const v of props.values) if (v > m) m = v;
  if (props.mean + props.sd > m) m = props.mean + props.sd;
  return m > 0 ? m : 1;
});

const colW = computed(() => W / Math.max(1, props.values.length));

const bars = computed(() =>
  props.values.map((v, i) => {
    const h = v > 0 ? Math.max(1.5, (v / axisMax.value) * plotH.value) : 0;
    return {
      x: i * colW.value + colW.value * 0.15,
      w: Math.max(1, colW.value * 0.7),
      y: props.height - PAD_B - h,
      h,
      isHighlight: i === props.highlightIndex,
      isEmpty: v <= 0,
    };
  }),
);

const bandY = computed(() => {
  if (props.sd <= 0) return null;
  return {
    top: props.height - PAD_B - ((props.mean + props.sd) / axisMax.value) * plotH.value,
    bottom:
      props.height - PAD_B - (Math.max(0, props.mean - props.sd) / axisMax.value) * plotH.value,
  };
});

const meanY = computed(() =>
  props.mean > 0 ? props.height - PAD_B - (props.mean / axisMax.value) * plotH.value : null,
);

function fillOf(bar: { isHighlight: boolean; isEmpty: boolean }): string {
  if (bar.isHighlight) return '#f43f5e';
  if (bar.isEmpty) return props.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)';
  return props.isDark ? 'rgba(99,102,241,0.85)' : 'rgba(79,70,229,0.8)';
}
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${height}`" class="w-full h-auto overflow-visible select-none">
    <rect
      v-if="bandY"
      :x="0"
      :y="bandY.top"
      :width="W"
      :height="Math.max(1, bandY.bottom - bandY.top)"
      :fill="isDark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.12)'"
    />
    <rect
      v-for="(bar, i) in bars"
      :key="i"
      :x="bar.x"
      :y="bar.isEmpty ? height - PAD_B - 1 : bar.y"
      :width="bar.w"
      :height="bar.isEmpty ? 1 : bar.h"
      rx="1"
      :fill="fillOf(bar)"
    />
    <line
      v-if="meanY !== null"
      :x1="0"
      :x2="W"
      :y1="meanY"
      :y2="meanY"
      :stroke="isDark ? 'rgba(226,232,240,0.6)' : 'rgba(51,65,85,0.55)'"
      stroke-dasharray="3 2"
      stroke-width="1"
    />
  </svg>
</template>
