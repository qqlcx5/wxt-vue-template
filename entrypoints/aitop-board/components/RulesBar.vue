<script lang="ts" setup>
import { computed } from 'vue';
import { Badge } from '@/components/ui';
import { RULES, type DayLoad, type WipStatus } from '@/services/aitop/plan';

const props = defineProps<{
  wip: WipStatus;
  todayLoad: DayLoad;
  weekPlanned: number;
  baseline: number;
  fill: { filled: number; total: number };
  coverage: { withEstimate: number; total: number };
  hoursAvailable: boolean;
  tokensLeft: number;
  tokenQuota: number;
  suggestedPlannable: number;
  zone: 'green' | 'yellow' | 'red';
}>();

const guard = computed(() => Math.round(props.baseline * RULES.weeklyGuardRatio * 10) / 10);
const weekOver = computed(() => props.hoursAvailable && props.baseline > 0 && props.weekPlanned > guard.value);
const wipOver = computed(() => props.wip.overTask || props.wip.overDefect);
const todayHint = computed(() =>
  props.todayLoad.over
    ? '已超可排量，新活必须先顶掉一条'
    : `留 ${props.todayLoad.buffer}h 缓冲给插单`,
);
const weekHint = computed(() => {
  if (!props.hoursAvailable) return '基线需工时明细';
  return weekOver.value ? `超过警戒线 ${guard.value}h` : `警戒线 ${guard.value}h（1.3×）`;
});
const weekValue = computed(() =>
  props.hoursAvailable ? `${props.weekPlanned}h / ${props.baseline}h` : `${props.weekPlanned}h / —`,
);
const fillValue = computed(() =>
  props.hoursAvailable ? `填报 ${props.fill.filled}/${props.fill.total} 天` : '填报率待加载',
);
</script>

<template>
  <div class="grid grid-cols-5 gap-2.5">
    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">今日容量</div>
      <div class="mt-1 text-sm font-semibold">{{ todayLoad.planned }}h / {{ todayLoad.plannable }}h</div>
      <div class="mt-1 text-[11px]" :class="todayLoad.over ? 'text-apple-red' : 'text-neutral-400'">
        {{ todayHint }}
      </div>
      <div class="mt-0.5 text-[10px] text-neutral-400">
        按近 4 周实际，建议可排 {{ suggestedPlannable }}h
      </div>
    </div>

    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">同时在做（WIP）</div>
      <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold">
        任务 {{ wip.tasks }}/{{ RULES.wipTask }} · 缺陷 {{ wip.defects }}/{{ RULES.wipDefect }}
      </div>
      <div class="mt-1 text-[11px]" :class="wipOver ? 'text-apple-red' : 'text-neutral-400'">
        {{ wipOver ? '超出上限，并行越多越慢' : '并行越少，交付越快' }}
      </div>
    </div>

    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">本周已排 vs 基线</div>
      <div class="mt-1 text-sm font-semibold">{{ weekValue }}</div>
      <div class="mt-1 text-[11px]" :class="weekOver ? 'text-apple-red' : 'text-neutral-400'">
        {{ weekHint }}
      </div>
    </div>

    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">数据质量</div>
      <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold">{{ fillValue }}</div>
      <div class="mt-1 flex items-center gap-1 text-[11px] text-neutral-400">
        估时覆盖 {{ coverage.withEstimate }}/{{ coverage.total }}
        <Badge
          v-if="hoursAvailable && fill.total > 0 && fill.filled / fill.total < 0.6"
          variant="warning"
        >
          先补填报
        </Badge>
      </div>
    </div>

    <div class="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
      <div class="text-[11px] text-neutral-500">今日插单令牌</div>
      <div class="mt-1 flex items-center gap-1.5 text-sm font-semibold">
        {{ tokensLeft }} / {{ tokenQuota }}
        <Badge :variant="zone === 'red' ? 'destructive' : zone === 'yellow' ? 'warning' : 'success'">
          缓冲{{ zone === 'red' ? '红区' : zone === 'yellow' ? '黄区' : '绿区' }}
        </Badge>
      </div>
      <div class="mt-1 text-[11px]" :class="tokensLeft > 0 ? 'text-neutral-400' : 'text-apple-red'">
        {{ tokensLeft > 0 ? '用完就该拒绝，并给最早可接时间' : '令牌已用完：只接必须插的' }}
      </div>
    </div>
  </div>
</template>
