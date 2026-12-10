<script lang="ts" setup>
import { Badge, Button } from '@/components/ui';
import type { AitopItem, PlanEntry } from '@/types/aitop';
import { isDefect } from '@/services/aitop/plan';
import type { WriteCheck } from '@/services/aitop/writable';

defineProps<{
  item: AitopItem;
  entry?: PlanEntry;
  localHours: number;
  remoteHours: number;
  dateLabel: string;
  writeCheck?: WriteCheck;
  writing?: boolean;
}>();

defineEmits<{ (e: 'log', delta: number): void; (e: 'write'): void }>();
</script>

<template>
  <div class="rounded-xl border border-black/[0.06] dark:border-white/[0.08] bg-white dark:bg-[#1C1C1E] p-3">
    <div class="flex items-center gap-1.5">
      <span class="font-mono text-[11px] text-neutral-500">{{ item.key }}</span>
      <Badge :variant="isDefect(item) ? 'destructive' : 'secondary'">{{ item.itemType }}</Badge>
      <Badge v-if="entry?.priority" variant="warning">{{ entry.priority }}</Badge>
      <span class="ml-auto text-[11px] text-neutral-400">{{ item.status }}</span>
    </div>

    <p class="mt-1 truncate text-[13px] font-medium">{{ item.name || item.key }}</p>

    <p class="mt-1 text-[11px] text-neutral-500">
      计划 {{ item.planHours ?? '-' }}h · 已完成 {{ item.doneHours ?? '-' }}h · 严重度 {{ item.severity ?? '-' }}
    </p>

    <p v-if="entry?.nextStep" class="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
      回来先做：{{ entry.nextStep }}（被顶 {{ entry.bumpedCount }} 次）
    </p>

    <div
      v-if="entry?.handoff && (entry.handoff.situation || entry.handoff.recommendation)"
      class="mt-1 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] px-2 py-1.5 text-[11px] text-neutral-600 dark:text-neutral-300"
    >
      <p v-if="entry.handoff.situation">现状：{{ entry.handoff.situation }}</p>
      <p v-if="entry.handoff.recommendation">建议：{{ entry.handoff.recommendation }}</p>
      <p v-if="entry.handoff.need" class="text-neutral-400">需要：{{ entry.handoff.need }}</p>
    </div>

    <div class="mt-2 flex items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <Button variant="neutral" size="icon-sm" icon="i-lucide-minus" @click="$emit('log', -0.5)" />
        <span class="w-16 text-center font-mono text-xs">{{ localHours }}h</span>
        <Button variant="neutral" size="icon-sm" icon="i-lucide-plus" @click="$emit('log', 0.5)" />
        <span class="ml-1 text-[11px] text-neutral-400">AITOP {{ remoteHours }}h · {{ dateLabel }}</span>
      </div>
      <div class="flex items-center gap-1">
        <Button
          v-if="localHours > 0 && localHours !== remoteHours"
          variant="secondary"
          size="sm"
          icon="i-lucide-cloud-upload"
          :disabled="writing || !writeCheck?.ok"
          @click="$emit('write')"
        >
          {{ writing ? '写回中…' : '写回 AITOP' }}
        </Button>
        <slot name="actions" />
      </div>
    </div>

    <p
      v-if="localHours > 0 && localHours !== remoteHours && writeCheck && !writeCheck.ok"
      class="mt-1 text-[11px] text-amber-600 dark:text-amber-400"
    >
      不能写回：{{ writeCheck.reason }}
    </p>
  </div>
</template>
