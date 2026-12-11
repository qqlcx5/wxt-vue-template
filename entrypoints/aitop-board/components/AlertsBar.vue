<script lang="ts" setup>
import { computed } from 'vue';
import { Badge, Button, Card } from '@/components/ui';
import { cn } from '@/utils/cn';
import type { PlanAlert } from '@/services/aitop/plan';

const props = defineProps<{
  bumped: PlanAlert[];
  unlogged: PlanAlert[];
}>();

const emit = defineEmits<{
  (e: 'today'): void;
  (e: 'restore', objectId: string): void;
  (e: 'remove', objectId: string): void;
}>();

const hasAny = computed(() => props.bumped.length + props.unlogged.length > 0);

const WARN =
  '!border-amber-300 !bg-amber-50 dark:!border-amber-500/40 dark:!bg-amber-500/12';
const ALERT = '!rounded-xl !p-3 !text-xs !leading-snug !shadow-none';
const ROW = 'rounded-lg bg-white/70 px-2 py-1.5 dark:bg-black/25';
</script>

<template>
  <div v-if="hasAny" class="grid grid-cols-1 items-start gap-2 xl:grid-cols-2">
    <!-- 今天还没记工时 -->
    <Card v-if="unlogged.length" :class="cn(ALERT, WARN)" content-class="flex flex-col gap-1.5">
      <div class="flex flex-wrap items-center gap-2">
        <i class="i-lucide-clock-alert h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
        <span class="font-semibold">今天还没记工时</span>
        <Badge variant="warning" class="!px-1.5 !py-0 font-mono !text-[10px]">
          {{ unlogged.length }} 条已排但 0 工时
        </Badge>
        <Button
          variant="secondary"
          size="sm"
          icon="i-lucide-calendar-check"
          class="ml-auto !h-7 !rounded-lg !text-[11px]"
          @click="emit('today')"
        >
          定位到今天
        </Button>
      </div>
      <p class="text-[11px] opacity-80">当天记最准；隔天补记会失真，写回时会被标成低置信。</p>
      <div class="flex flex-col gap-1">
        <div v-for="a in unlogged" :key="a.objectId" class="flex items-center gap-2 text-[11px]">
          <span class="font-mono opacity-60">{{ a.item.key }}</span>
          <span class="flex-1 truncate">{{ a.item.name || a.item.key }}</span>
          <span class="shrink-0 font-mono opacity-60">计划 {{ a.entry.appetite }}h</span>
        </div>
      </div>
    </Card>

    <!-- 被顶太久 -->
    <Card v-if="bumped.length" :class="cn(ALERT, WARN)" content-class="flex flex-col gap-1.5">
      <div class="flex flex-wrap items-center gap-2">
        <i class="i-lucide-rotate-ccw h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" />
        <span class="font-semibold">被顶太久</span>
        <Badge variant="warning" class="!px-1.5 !py-0 font-mono !text-[10px]">
          {{ bumped.length }} 条被顶掉后一直没恢复
        </Badge>
      </div>
      <p class="text-[11px] opacity-80">
        插单可以顶，但被顶的不能一直躺着：被顶两次以上或超过 3 天没恢复，就要给个交代。
      </p>
      <div class="flex flex-col gap-1.5">
        <div v-for="a in bumped" :key="a.objectId" :class="ROW">
          <div class="flex items-center gap-2">
            <span class="font-mono text-[11px] opacity-60">{{ a.item.key }}</span>
            <Badge variant="warning" class="!px-1.5 !py-0 !text-[10px]">
              被顶 {{ a.entry.bumpedCount }} 次
            </Badge>
            <span v-if="a.days" class="font-mono text-[11px] opacity-60">已躺 {{ a.days }} 天</span>
          </div>
          <p class="mt-1 truncate">{{ a.item.name || a.item.key }}</p>
          <p v-if="a.entry.nextStep" class="mt-1 text-[11px] font-medium">
            回来先做：{{ a.entry.nextStep }}
          </p>
          <div class="mt-1.5 flex justify-end gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              icon="i-lucide-undo-2"
              class="!h-7 !rounded-lg !text-[11px]"
              @click="emit('restore', a.objectId)"
            >
              恢复今天
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon="i-lucide-x"
              class="!h-7 !rounded-lg !text-[11px]"
              @click="emit('remove', a.objectId)"
            >
              移出
            </Button>
          </div>
        </div>
      </div>
    </Card>
  </div>
</template>
