<script lang="ts" setup>
import { computed } from 'vue';
import { Badge, Card } from '@/components/ui';
import type { ReviewStats } from '@/services/aitop/plan';

const TILE = '!rounded-xl !border-slate-200 !p-2.5 !shadow-none dark:!border-[#292556] dark:!bg-[#171433]';

const props = defineProps<{ stats: ReviewStats }>();

const deviationText = computed(() => {
  const d = props.stats.planDeviation;
  if (d === null) return '—';
  return `${d > 0 ? '+' : ''}${Math.round(d * 100)}%`;
});

const deviationTone = computed(() => {
  const d = props.stats.planDeviation;
  if (d === null) return 'text-slate-500 dark:text-indigo-200/60';
  if (d < -0.2 || d > 0.2) return 'text-amber-600 dark:text-amber-400';
  return 'text-emerald-600 dark:text-emerald-400';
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
  if (interruptsThisWeek > interruptsAvg + 1) return '本周插单偏多：被顶掉的记得恢复';
  if (interruptsThisWeek < interruptsAvg - 1) return '本周插单少于往常';
  return '与近 4 周节奏一致';
});

const overMaxHint = computed(() =>
  props.stats.overMaxDays === 0
    ? '本周没有哪天排超 10h'
    : `本周有 ${props.stats.overMaxDays} 天排超 10h 软上限`,
);
</script>

<template>
  <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
    <Card :class="TILE">
      <div class="text-[11px] opacity-60">计划偏差（近 4 周）</div>
      <div class="mt-1 font-mono text-lg font-bold" :class="deviationTone">{{ deviationText }}</div>
      <div class="mt-1 text-[11px] opacity-60">{{ deviationHint }}</div>
    </Card>

    <Card :class="TILE">
      <div class="text-[11px] opacity-60">插单次数</div>
      <div class="mt-1 flex items-baseline gap-1.5">
        <span class="font-mono text-lg font-bold">{{ stats.interruptsThisWeek }}</span>
        <span class="font-mono text-[11px] opacity-55">本周 · 近 4 周均值 {{ stats.interruptsAvg }}</span>
      </div>
      <div class="mt-1 text-[11px] opacity-60">{{ interruptHint }}</div>
    </Card>

    <Card :class="TILE">
      <div class="text-[11px] opacity-60">超 10h 天数</div>
      <div class="mt-1 flex items-baseline gap-1.5">
        <span
          class="font-mono text-lg font-bold"
          :class="stats.overMaxDays > 0 ? 'text-amber-600 dark:text-amber-400' : ''"
        >
          {{ stats.overMaxDays }}
        </span>
        <span class="font-mono text-[11px] opacity-55">天</span>
        <Badge v-if="stats.overMaxDays > 0" variant="warning" class="!px-1.5 !py-0 !text-[10px]">
          该收口了
        </Badge>
      </div>
      <div class="mt-1 text-[11px] opacity-60">{{ overMaxHint }}</div>
    </Card>
  </div>
</template>
