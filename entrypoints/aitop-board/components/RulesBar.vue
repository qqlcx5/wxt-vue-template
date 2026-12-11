<script lang="ts" setup>
import { computed } from 'vue';
import { useDark } from '@vueuse/core';
import { Badge, Button, Card, Tooltip } from '@/components/ui';
import QoderBulletChart from '@/components/qoder/QoderBulletChart.vue';
import { RULES, type WipStatus } from '@/services/aitop/plan';
import { GOAL, type Clearance, type TodayProgress } from '@/services/aitop/goal';
import type { AitopItem } from '@/types/aitop';

const props = defineProps<{
  open: { count: number; hours: number; pendingCount: number; noEstimate: number };
  progress: TodayProgress;
  clearance: Clearance;
  next: { item: AitopItem | null; reasons: string[]; needsTransition: boolean };
  wip: WipStatus;
  fill: { filled: number; total: number };
  coverage: { withEstimate: number; total: number };
  hoursAvailable: boolean;
  restToday: boolean;
}>();

const emit = defineEmits<{
  (e: 'planToday', objectId: string): void;
  (e: 'transition', objectId: string): void;
}>();

type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'sky';

const isDark = useDark({ initialValue: 'light' });

const TILE =
  '!relative !h-full !rounded-xl !border-slate-200/90 !p-2.5 !shadow-none dark:!border-[#292556] dark:!bg-[#171433]';

const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-emerald-600 dark:text-emerald-400',
  warn: 'text-amber-600 dark:text-amber-400',
  bad: 'text-rose-600 dark:text-rose-400',
  info: 'text-indigo-600 dark:text-indigo-300',
  sky: 'text-sky-600 dark:text-sky-300',
};

const progressTone = computed<Tone>(() =>
  props.progress.over ? 'bad' : props.progress.stretch || props.progress.under ? 'warn' : 'ok',
);

const progressAlert = computed(() => {
  if (props.restToday) return '休息日：今天不排';
  if (props.progress.over) return `超 ${GOAL.dailyMax}h 软上限：只是提醒，不会拦你`;
  if (props.progress.stretch) return `已排满，超出部分在吃弹性（上限 ${GOAL.dailyMax}h）`;
  return `今天还没排满，还差 ${props.progress.short}h`;
});

const openTone = computed<Tone>(() => (props.open.count === 0 ? 'ok' : props.open.pendingCount > 0 ? 'warn' : 'info'));

const clearanceTone = computed<Tone>(() => (props.clearance.workdays > 20 ? 'warn' : 'info'));

const wipTone = computed<Tone>(() => (props.wip.overTask || props.wip.overDefect ? 'bad' : 'ok'));
const wipAlert = computed(() => (wipTone.value === 'bad' ? '并行太多，每件都会变慢' : ''));

const fillValue = computed(() => (props.hoursAvailable ? `${props.fill.filled}/${props.fill.total}` : '—'));
const fillTone = computed<Tone>(() => {
  if (!props.hoursAvailable) return 'sky';
  if (props.fill.total > 0 && props.fill.filled / props.fill.total < 0.6) return 'warn';
  return 'sky';
});
const fillLow = computed(
  () => props.hoursAvailable && props.fill.total > 0 && props.fill.filled / props.fill.total < 0.6,
);
</script>

<template>
  <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
    <!-- 1. 在办清空 -->
    <Card :class="TILE" content-class="flex flex-col items-center gap-1 text-center">
      <Tooltip content="名下「待处理 + 处理中」的事项必须全部做完；没有截止日期，只看每天排满 8h">
        <span class="i-lucide-help-circle absolute right-1.5 top-1.5 h-3 w-3 cursor-help opacity-45 hover:opacity-100" />
      </Tooltip>
      <div class="flex items-center justify-center gap-1 pr-2 leading-tight">
        <span class="font-mono text-lg font-bold" :class="TONE_TEXT[openTone]">{{ open.count }}</span>
        <span class="font-mono text-[11px] opacity-60">条 · 剩 {{ open.hours }}h</span>
      </div>
      <div class="text-[10px] leading-snug opacity-80">在办待清空</div>
      <div class="flex flex-wrap items-center justify-center gap-1">
        <Badge :variant="open.pendingCount > 0 ? 'warning' : 'secondary'" class="!px-1.5 !py-0 font-mono !text-[10px]">
          待处理 {{ open.pendingCount }}
        </Badge>
        <Badge v-if="open.noEstimate > 0" variant="secondary" class="!px-1.5 !py-0 font-mono !text-[10px]">
          无估时 {{ open.noEstimate }}
        </Badge>
      </div>
      <div v-if="open.pendingCount > 0" class="text-[10px] leading-snug" :class="TONE_TEXT.warn">
        待处理要先扭到处理中才能登工时
      </div>
      <div v-else-if="open.count === 0" class="text-[10px] leading-snug" :class="TONE_TEXT.ok">名下没有在办的了</div>
    </Card>

    <!-- 2. 今日 8h 进度 -->
    <Card :class="TILE" content-class="flex flex-col items-center gap-1 text-center">
      <Tooltip content="每天排满 8h，最多 10h：8–10h 算吃弹性，超 10h 只提醒不拦。竖线是 8h 目标，条形顶到头是 10h">
        <span class="i-lucide-help-circle absolute right-1.5 top-1.5 h-3 w-3 cursor-help opacity-45 hover:opacity-100" />
      </Tooltip>
      <div class="flex items-center justify-center gap-1 pr-2 leading-tight">
        <span class="font-mono text-lg font-bold" :class="TONE_TEXT[progressTone]">{{ progress.planned }}</span>
        <span class="font-mono text-[11px] opacity-60">/ {{ progress.target }}h</span>
      </div>
      <div class="text-[10px] leading-snug opacity-80">今日 8h 进度</div>
      <QoderBulletChart
        class="mx-auto mt-1 w-full"
        :value="progress.planned"
        :marker="progress.target"
        :max="progress.max || 1"
        :tone="progressTone === 'bad' ? 'bad' : progressTone === 'warn' ? 'warn' : 'ok'"
        :is-dark="isDark"
      />
      <div class="text-[10px] leading-snug" :class="TONE_TEXT[progressTone]">{{ progressAlert }}</div>
      <div class="text-[10px] leading-snug opacity-55">已登记 {{ progress.logged }}h</div>
    </Card>

    <!-- 3. 预计清空 -->
    <Card :class="TILE" content-class="flex flex-col items-center gap-1 text-center">
      <Tooltip content="剩余估时 ÷ 每天 8h；只算有估时的事项，没估时的要靠你自己估">
        <span class="i-lucide-help-circle absolute right-1.5 top-1.5 h-3 w-3 cursor-help opacity-45 hover:opacity-100" />
      </Tooltip>
      <div class="flex items-center justify-center gap-1 pr-2 leading-tight">
        <span class="font-mono text-lg font-bold" :class="TONE_TEXT[clearanceTone]">{{ clearance.workdays }}</span>
        <span class="font-mono text-[11px] opacity-60">个工作日</span>
      </div>
      <div class="text-[10px] leading-snug opacity-80">按 8h/天预计清空</div>
      <div class="font-mono text-[10px] leading-snug opacity-60">
        剩 {{ clearance.hours }}h ÷ {{ GOAL.dailyHours }}h
      </div>
      <div v-if="clearance.noEstimate > 0" class="text-[10px] leading-snug" :class="TONE_TEXT.warn">
        另有 {{ clearance.noEstimate }} 条无估时未计入
      </div>
    </Card>

    <!-- 4. 下一条该做谁 -->
    <Card :class="TILE" content-class="flex flex-col items-center gap-1 text-center">
      <Tooltip content="排序规则：先待处理（要扭到处理中才能登工时）→ 严重度致命/严重优先 → 剩余工时最少优先">
        <span class="i-lucide-help-circle absolute right-1.5 top-1.5 h-3 w-3 cursor-help opacity-45 hover:opacity-100" />
      </Tooltip>
      <template v-if="next.item">
        <div class="w-full truncate pr-2 font-mono text-[11px] opacity-60">{{ next.item.key }}</div>
        <div class="line-clamp-2 w-full pr-2 text-[11px] font-medium leading-snug">
          {{ next.item.name || next.item.key }}
        </div>
        <div class="text-[10px] leading-snug opacity-80">下一条该做谁</div>
        <div class="flex flex-wrap items-center justify-center gap-1">
          <Badge
            v-for="reason in next.reasons"
            :key="reason"
            :variant="reason.startsWith('待处理') ? 'warning' : 'indigo'"
            class="!px-1.5 !py-0 !text-[10px]"
          >
            {{ reason }}
          </Badge>
        </div>
        <Button
          v-if="next.needsTransition"
          variant="secondary"
          size="sm"
          icon="i-lucide-git-branch"
          class="!h-6 !rounded-md !px-1.5 !text-[11px]"
          @click="emit('transition', next.item.objectId)"
        >
          扭转状态
        </Button>
        <Button
          v-else
          variant="secondary"
          size="sm"
          icon="i-lucide-calendar-plus"
          class="!h-6 !rounded-md !px-1.5 !text-[11px]"
          @click="emit('planToday', next.item.objectId)"
        >
          排今天
        </Button>
      </template>
      <template v-else>
        <div class="font-mono text-lg font-bold" :class="TONE_TEXT.ok">—</div>
        <div class="text-[10px] leading-snug opacity-80">下一条该做谁</div>
        <div class="text-[10px] leading-snug" :class="TONE_TEXT.ok">今天该做的都排上了</div>
      </template>
    </Card>

    <!-- 5. 并行在做（WIP） -->
    <Card :class="TILE" content-class="flex flex-col items-center gap-1 text-center">
      <Tooltip content="同时在做的任务/缺陷上限；并行越多，每件收尾越慢。少接一件比干快一点更有效">
        <span class="i-lucide-help-circle absolute right-1.5 top-1.5 h-3 w-3 cursor-help opacity-45 hover:opacity-100" />
      </Tooltip>
      <div class="flex items-center justify-center gap-1 pr-2 leading-tight">
        <span class="font-mono text-lg font-bold" :class="TONE_TEXT[wipTone]">{{ wip.tasks + wip.defects }}</span>
        <span class="font-mono text-[11px] opacity-60">/ {{ RULES.wipTask + RULES.wipDefect }}</span>
      </div>
      <div class="text-[10px] leading-snug opacity-80">同时在做（WIP）</div>
      <div class="flex flex-wrap items-center justify-center gap-1">
        <Badge :variant="props.wip.overTask ? 'destructive' : 'indigo'" class="!px-1.5 !py-0 font-mono !text-[10px]">
          任务 {{ wip.tasks }}/{{ RULES.wipTask }}
        </Badge>
        <Badge :variant="props.wip.overDefect ? 'destructive' : 'indigo'" class="!px-1.5 !py-0 font-mono !text-[10px]">
          缺陷 {{ wip.defects }}/{{ RULES.wipDefect }}
        </Badge>
      </div>
      <div v-if="wipAlert" class="text-[10px] leading-snug" :class="TONE_TEXT.bad">{{ wipAlert }}</div>
    </Card>

    <!-- 6. 数据质量 -->
    <Card :class="TILE" content-class="flex flex-col items-center gap-1 text-center">
      <Tooltip content="近 14 个工作日里有多少天有 AITOP 工时；当天记最准，隔天补会失真">
        <span class="i-lucide-help-circle absolute right-1.5 top-1.5 h-3 w-3 cursor-help opacity-45 hover:opacity-100" />
      </Tooltip>
      <div class="flex items-center justify-center gap-1 pr-2 leading-tight">
        <span class="font-mono text-lg font-bold" :class="TONE_TEXT[fillTone]">{{ fillValue }}</span>
        <span class="font-mono text-[11px] opacity-60">天</span>
      </div>
      <div class="text-[10px] leading-snug opacity-80">填报率</div>
      <div class="flex flex-wrap items-center justify-center gap-1">
        <Badge variant="secondary" class="!px-1.5 !py-0 font-mono !text-[10px]">
          估时 {{ coverage.withEstimate }}/{{ coverage.total }}
        </Badge>
        <Badge v-if="fillLow" variant="warning" class="!px-1.5 !py-0 !text-[10px]">先补填报</Badge>
      </div>
      <div v-if="fillLow" class="text-[10px] leading-snug" :class="TONE_TEXT.warn">隔天补记会失真</div>
      <div v-else class="text-[10px] leading-snug opacity-55">
        {{ hoursAvailable ? '近 14 个工作日' : 'AITOP 明细待加载' }}
      </div>
    </Card>
  </div>
</template>
