<script lang="ts" setup>
import { computed } from 'vue';
import { Badge, Button, Card, Empty } from '@/components/ui';
import type { ReconcileItem } from '@/services/aitop/writable';

const props = defineProps<{
  items: ReconcileItem[];
  hoursAvailable: boolean;
  copied: boolean;
  writingAll?: boolean;
}>();

defineEmits<{ (e: 'copy'): void; (e: 'write', row: ReconcileItem): void; (e: 'writeAll'): void }>();

const gapRows = computed(() => props.items.filter((r) => r.gap > 0));
const totalGap = computed(() => Math.round(gapRows.value.reduce((s, r) => s + r.gap, 0) * 10) / 10);
const staleCount = computed(() => gapRows.value.filter((r) => !r.fresh).length);
const writableRows = computed(() => gapRows.value.filter((r) => r.check.ok));
</script>

<template>
  <Card title="工时对账" :description="`待补登 ${gapRows.length} 条 · 合计 ${totalGap}h`" icon="i-lucide-scale">
    <p v-if="!hoursAvailable" class="mb-2 text-[11px] text-amber-600 dark:text-amber-400">
      AITOP 工时明细没取到（登录态失效），下面只列本地登记；重新打开一次 AITOP 页面再刷新即可。
    </p>

    <p v-if="staleCount" class="mb-2 text-[11px] text-amber-600 dark:text-amber-400">
      有 {{ staleCount }} 条是隔天才补的（低置信），写回前先核一下实际做了多久。
    </p>

    <div v-if="items.length" class="flex flex-col gap-2">
      <div
        v-for="p in items"
        :key="`${p.date}-${p.objectId}`"
        class="rounded-xl bg-black/[0.03] dark:bg-white/[0.05] px-2.5 py-2"
      >
        <div class="flex items-center gap-2">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 text-[11px] text-neutral-500">
              <span class="font-mono">{{ p.date }}</span>
              <span class="font-mono">{{ p.key }}</span>
              <Badge v-if="p.gap > 0 && !p.fresh" variant="warning">补记 · 低置信</Badge>
            </div>
            <p class="truncate text-xs">{{ p.name }}</p>
          </div>
          <div class="shrink-0 text-right text-[11px]">
            <div :class="p.gap > 0 ? 'font-semibold text-apple-red' : 'text-apple-green'">
              {{ p.gap > 0 ? `差 ${p.gap}h` : '已对齐' }}
            </div>
            <div class="text-neutral-400">本地 {{ p.local }} / AITOP {{ p.remote }}</div>
          </div>
        </div>

        <div v-if="p.gap > 0" class="mt-1.5 flex items-center justify-between gap-2">
          <span v-if="!p.check.ok" class="text-[11px] text-amber-600 dark:text-amber-400">
            {{ p.check.reason }}
          </span>
          <span v-else class="text-[11px] text-neutral-400">可写回 {{ p.local }}h</span>
          <Button
            variant="secondary"
            size="sm"
            icon="i-lucide-cloud-upload"
            :disabled="!p.check.ok || p.writing || writingAll"
            @click="$emit('write', p)"
          >
            {{ p.writing ? '写回中…' : '写回' }}
          </Button>
        </div>
      </div>

      <div class="mt-1 flex gap-2">
        <Button
          variant="primary"
          size="sm"
          icon="i-lucide-cloud-upload"
          class="flex-1"
          :disabled="!writableRows.length || writingAll"
          @click="$emit('writeAll')"
        >
          {{ writingAll ? '写回中…' : `全部写回（${writableRows.length} 条）` }}
        </Button>
        <Button variant="secondary" size="sm" icon="i-lucide-copy" @click="$emit('copy')">
          {{ copied ? '已复制' : '复制' }}
        </Button>
      </div>
    </div>

    <Empty v-else icon="i-lucide-check-check" title="没有需要对的账" description="本地还没登记任何工时" />
  </Card>
</template>
