<script lang="ts" setup>
import { computed } from 'vue';
import { Badge, Button, Card, Input, Tooltip } from '@/components/ui';
import type { AitopItem, PlanEntry } from '@/types/aitop';
import { isClosed, isDefect, itemAgeDays } from '@/services/aitop/plan';
import { remainingHours } from '@/services/aitop/goal';
import type { WriteCheck } from '@/services/aitop/writable';

const props = defineProps<{
  item: AitopItem;
  entry?: PlanEntry;
  localHours: number;
  remoteHours: number;
  dateLabel: string;
  writeCheck?: WriteCheck;
  writing?: boolean;
  /** 只差状态就能登记工时：给一条「扭转状态」的入口 */
  statusBlocked?: boolean;
  /** 写回工时要求的状态名 */
  requiredStatus?: string;
  /** 这条在待排期里的身份：排到了哪天、还是被顶掉了 */
  planNote?: { text: string; warn?: boolean };
}>();

const emit = defineEmits<{
  (e: 'log', delta: number): void;
  (e: 'write'): void;
  (e: 'reason', text: string): void;
  (e: 'transition'): void;
}>();

const reason = computed({
  get: () => props.entry?.reason ?? '',
  set: (text: string) => emit('reason', text),
});

const age = computed(() => (isClosed(props.item) ? null : itemAgeDays(props.item)));
const remaining = computed(() => remainingHours(props.item));
const severityVariant = computed(() =>
  props.item.severity === '致命' ? 'destructive' : props.item.severity === '严重' ? 'warning' : 'secondary',
);
</script>

<template>
  <Card
    class="!rounded-xl !border-slate-200 !p-2.5 !shadow-none dark:!border-[#292556] dark:!bg-[#171433]"
  >
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="font-mono text-[11px] opacity-60">{{ item.key }}</span>
      <Badge :variant="isDefect(item) ? 'destructive' : 'indigo'" class="!px-1.5 !py-0 !text-[10px]">
        {{ item.itemType }}
      </Badge>
      <Badge v-if="entry?.priority" variant="warning" class="!px-1.5 !py-0 !text-[10px]">
        {{ entry.priority }}
      </Badge>
      <Badge v-if="item.severity" :variant="severityVariant" class="!px-1.5 !py-0 !text-[10px]">
        {{ item.severity }}
      </Badge>
      <Badge
        v-if="planNote"
        :variant="planNote.warn ? 'warning' : 'secondary'"
        class="!px-1.5 !py-0 !text-[10px]"
      >
        {{ planNote.text }}
      </Badge>
      <Tooltip v-if="age !== null" content="没有截止日期：只看每天排满 8h，这条早晚要清掉">
        <Badge variant="secondary" class="!px-1.5 !py-0 font-mono !text-[10px]">已开 {{ age }} 天</Badge>
      </Tooltip>
      <Badge v-if="remaining !== null" variant="indigo" class="!px-1.5 !py-0 font-mono !text-[10px]">
        剩 {{ remaining }}h
      </Badge>
      <Button
        variant="ghost"
        size="sm"
        icon="i-lucide-git-branch"
        class="ml-auto !h-6 !gap-1 !rounded-md !px-1.5 !text-[11px] !opacity-60 hover:!opacity-100"
        @click="$emit('transition')"
      >
        {{ item.status }}
      </Button>
    </div>

    <p class="mt-1 truncate text-[13px] font-medium">{{ item.name || item.key }}</p>

    <p class="mt-1 text-[11px] opacity-60">
      计划 {{ item.planHours ?? '-' }}h · 已完成 {{ item.doneHours ?? '-' }}h
      <span v-if="remaining === null" class="text-amber-600 dark:text-amber-400">· 没估时，先估一下</span>
    </p>

    <p v-if="entry?.nextStep" class="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
      回来先做：{{ entry.nextStep }}（被顶 {{ entry.bumpedCount }} 次）
    </p>

    <div
      v-if="entry?.handoff && (entry.handoff.situation || entry.handoff.recommendation)"
      class="qoder-sub mt-1.5 px-2 py-1.5 text-[11px] opacity-85"
    >
      <p v-if="entry.handoff.situation">现状：{{ entry.handoff.situation }}</p>
      <p v-if="entry.handoff.recommendation">建议：{{ entry.handoff.recommendation }}</p>
      <p v-if="entry.handoff.need" class="opacity-60">需要：{{ entry.handoff.need }}</p>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <Button
          variant="secondary"
          size="icon-sm"
          icon="i-lucide-minus"
          class="!h-7 !w-7 !rounded-lg"
          @click="$emit('log', -0.5)"
        />
        <span class="w-12 text-center font-mono text-xs font-semibold">{{ localHours }}h</span>
        <Button
          variant="secondary"
          size="icon-sm"
          icon="i-lucide-plus"
          class="!h-7 !w-7 !rounded-lg"
          @click="$emit('log', 0.5)"
        />
        <span class="ml-1 font-mono text-[11px] opacity-55">AITOP {{ remoteHours }}h · {{ dateLabel }}</span>
      </div>
      <div class="ml-auto flex flex-wrap items-center gap-1">
        <Button
          v-if="localHours > 0 && localHours !== remoteHours"
          variant="secondary"
          size="sm"
          icon="i-lucide-cloud-upload"
          class="!h-7 !rounded-lg !text-[11px]"
          :disabled="writing || !writeCheck?.ok"
          @click="$emit('write')"
        >
          {{ writing ? '写回中…' : '写回 AITOP' }}
        </Button>
        <slot name="actions" />
      </div>
    </div>

    <div
      v-if="statusBlocked"
      class="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-amber-500/[0.08] px-2 py-1"
    >
      <span class="text-[11px] text-amber-600 dark:text-amber-400">
        状态要到「{{ requiredStatus }}」才能登记工时
      </span>
      <Button
        variant="secondary"
        size="sm"
        icon="i-lucide-git-branch"
        class="!h-6 !rounded-md !px-1.5 !text-[11px]"
        @click="$emit('transition')"
      >
        扭转状态
      </Button>
    </div>

    <p
      v-if="localHours > 0 && localHours !== remoteHours && writeCheck && !writeCheck.ok"
      class="mt-1 text-[11px] text-amber-600 dark:text-amber-400"
    >
      不能写回：{{ writeCheck.reason }}
    </p>

    <div v-if="entry" class="mt-2">
      <Input
        v-model="reason"
        class="!h-7 !text-[11px]"
        placeholder="估时理由（可选）：为什么觉得要这么久"
        clearable
      />
    </div>
  </Card>
</template>
