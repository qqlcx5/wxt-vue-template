<script lang="ts" setup>
import { computed, reactive, watch } from 'vue';
import {
  Badge,
  Button,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  Textarea,
} from '@/components/ui';
import type { AitopItem, Handoff, PlanEntry } from '@/types/aitop';

const props = defineProps<{
  open: boolean;
  item: AitopItem | null;
  entry: PlanEntry | null;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'save', handoff: Handoff): void;
}>();

const form = reactive<Handoff>({ situation: '', background: '', recommendation: '', need: '' });

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    const h = props.entry?.handoff;
    form.situation = h?.situation ?? '';
    form.background = h?.background ?? '';
    form.recommendation = h?.recommendation ?? props.entry?.nextStep ?? '';
    form.need = h?.need ?? '';
  },
);

/** 交接单的价值在「回来先做什么」，没写这一行等于没交接 */
const canSave = computed(() => form.recommendation.trim().length > 0);
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="!flex !max-h-[min(600px,calc(100vh-2rem))] !w-[min(560px,calc(100vw-2rem))] !max-w-none !flex-col !gap-0 !overflow-hidden !border-slate-200 !bg-white !p-0 dark:!border-[#292556] dark:!bg-[#151230]"
    >
      <header class="flex shrink-0 items-start justify-between gap-2 border-b border-slate-100 px-4 pt-3.5 pb-2.5 dark:border-[#25204d]">
        <div class="min-w-0">
          <DialogTitle class="text-sm font-semibold">交接单：回来 5 分钟内能动手</DialogTitle>
          <DialogDescription class="mt-0.5 text-[11px] opacity-60">
            被顶掉的活之所以烂掉，是因为回来的人得重新回忆。写清这四行，脑子才能放下它。
          </DialogDescription>
        </div>
        <DialogClose as-child>
          <Button variant="ghost" size="icon-sm" icon="i-lucide-x" />
        </DialogClose>
      </header>

      <div class="flex-1 overflow-y-auto px-4 py-3">
        <div v-if="item" class="qoder-sub flex items-center gap-2 px-3 py-2">
          <div class="min-w-0 flex-1">
            <div class="font-mono text-[11px] opacity-60">{{ item.key }}</div>
            <div class="truncate text-xs font-medium">{{ item.name }}</div>
          </div>
          <Badge v-if="entry?.bumpedCount" variant="warning" class="!px-1.5 !py-0 !text-[10px]">
            被顶 {{ entry.bumpedCount }} 次
          </Badge>
        </div>

        <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <div class="mb-1 text-[11px] opacity-60">现状 · 做到哪一步</div>
            <Textarea v-model="form.situation" :rows="3" placeholder="已经改完 A，B 还差接口联调" />
          </div>
          <div>
            <div class="mb-1 text-[11px] opacity-60">背景 · 为什么这么做</div>
            <Textarea v-model="form.background" :rows="3" placeholder="超时是因为网关重试，不是代码逻辑" />
          </div>
          <div>
            <div class="mb-1 text-[11px] opacity-60">
              建议动作 · 回来先干这个
              <span class="text-rose-500">*</span>
            </div>
            <Textarea v-model="form.recommendation" :rows="3" placeholder="先跑一遍复现脚本，确认现象还在" />
          </div>
          <div>
            <div class="mb-1 text-[11px] opacity-60">需要什么 · 前置条件</div>
            <Textarea v-model="form.need" :rows="3" placeholder="等测试环境数据；需要张工确认字段含义" />
          </div>
        </div>
      </div>

      <footer class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 dark:border-[#25204d]">
        <span class="text-[11px] opacity-55">
          {{ canSave ? '建议动作已写，保存后这条会带着交接单进「待恢复」' : '先写「建议动作」，不然回来还是得从头回忆' }}
        </span>
        <div class="flex shrink-0 items-center gap-2">
          <Button variant="ghost" size="sm" @click="emit('update:open', false)">取消</Button>
          <Button
            variant="primary"
            size="sm"
            icon="i-lucide-save"
            :disabled="!canSave"
            @click="emit('save', { ...form })"
          >
            保存交接单
          </Button>
        </div>
      </footer>
    </DialogContent>
  </DialogRoot>
</template>
