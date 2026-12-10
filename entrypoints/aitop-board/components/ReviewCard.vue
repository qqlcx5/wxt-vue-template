<script lang="ts" setup>
import { computed } from 'vue';
import { Badge } from '@/components/ui';
import type { ReviewStats } from '@/services/aitop/plan';

const props = defineProps<{ stats: ReviewStats }>();

const deviationText = computed(() => {
  const d = props.stats.planDeviation;
  if (d === null) return '—';
  return `${d > 0 ? '+' : ''}${Math.round(d * 100)}%`;
});

const deviationHint = computed(() => {
  const d = props.stats.planDeviation;
  if (d === null) return '还没有可比对的计划';
  if (d < -0.2) return '实际明显少于计划：估大了，或被插单挤掉';
  if (d > 0.2) return '实际明显多于计划：估小了';
  return '计划与实际基本吻合';
});

const interruptHint = computed(() => {
  const { interruptsThisWeek, interruptsAvg } = props.stats;
  if (interruptsThisWeek > interruptsAvg + 1) return '本周插单偏多，缓冲会被吃掉';
  if (interruptsThisWeek < interruptsAvg - 1) return '本周插单少于往常';
  return '与近 4 周节奏一致';
});

const bufferHint = computed(() =>
  props.stats.exhaustedDays === 0 ? '本周缓冲没被耗尽' : `本周有 ${props.stats.exhaustedDays} 天缓冲被耗尽`,
);
</script>

<template>
  <div class="grid grid-cols-3 gap-2.5">
    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">计划偏差（近 4 周）</div>
      <div class="mt-1 text-sm font-semibold">{{ deviationText }}</div>
      <div class="mt-1 text-[11px] text-neutral-400">{{ deviationHint }}</div>
    </div>

    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">插单次数</div>
      <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold">
        本周 {{ stats.interruptsThisWeek }}
        <span class="text-[11px] font-normal text-neutral-400">近 4 周均值 {{ stats.interruptsAvg }}</span>
      </div>
      <div class="mt-1 text-[11px] text-neutral-400">{{ interruptHint }}</div>
    </div>

    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">缓冲耗尽天数</div>
      <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold">
        {{ stats.exhaustedDays }} 天
        <Badge v-if="stats.exhaustedDays > 0" variant="warning">该收口了</Badge>
      </div>
      <div class="mt-1 text-[11px] text-neutral-400">{{ bufferHint }}</div>
    </div>
  </div>
</template>
