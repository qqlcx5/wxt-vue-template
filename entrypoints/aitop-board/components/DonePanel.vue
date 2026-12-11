<script lang="ts" setup>
import { computed } from 'vue';
import dayjs from 'dayjs';
import { Badge, Button, Empty } from '@/components/ui';
import type { AitopItem } from '@/types/aitop';
import { isDefect, itemLoggedOn } from '@/services/aitop/plan';
import Panel from './Panel.vue';

const props = defineProps<{
  items: AitopItem[];
  /** 当前登记日：这一栏只关心这天记了多少工时 */
  date: string;
  /** 还在排期里的事项：可以顺手清掉排期 */
  plannedIds: string[];
}>();

defineEmits<{ (e: 'unplan', objectId: string): void }>();

const planned = computed(() => new Set(props.plannedIds));
const closedAt = (item: AitopItem): string => {
  const raw = item.actualEnd || item.updatedAt;
  return raw && dayjs(raw).isValid() ? dayjs(raw).format('MM-DD HH:mm') : '-';
};
</script>

<template>
  <Panel
    title="已完成"
    :description="`${items.length} 条`"
    icon="i-lucide-check-check"
    content-class="flex flex-col gap-2 max-h-[520px] overflow-y-auto"
  >
    <div v-for="item in items" :key="item.objectId" class="qoder-sub px-2.5 py-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="font-mono text-[11px] opacity-60">{{ item.key }}</span>
        <Badge :variant="isDefect(item) ? 'destructive' : 'indigo'" class="!px-1.5 !py-0 !text-[10px]">
          {{ item.itemType }}
        </Badge>
        <Badge variant="success" class="!px-1.5 !py-0 !text-[10px]">{{ item.status }}</Badge>
      </div>
      <p class="mt-1 truncate text-xs font-medium">{{ item.name || item.key }}</p>
      <div class="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-60">
        <span class="font-mono">
          完成 {{ item.doneHours ?? '-' }}h · 结束 {{ closedAt(item) }} · {{ date }} 记 {{ itemLoggedOn(item, date) }}h
        </span>
        <Button
          v-if="planned.has(item.objectId)"
          variant="ghost"
          size="sm"
          icon="i-lucide-x"
          class="!h-6 !rounded-md !px-1.5 !text-[11px]"
          @click="$emit('unplan', item.objectId)"
        >
          清掉排期
        </Button>
      </div>
    </div>

    <Empty
      v-if="!items.length"
      icon="i-lucide-check"
      title="还没有已完成的"
      description="扭转状态到「已处理」的单据会落到这里"
    />
  </Panel>
</template>
