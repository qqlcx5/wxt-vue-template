<script lang="ts" setup>
import { reactive, watch } from 'vue';
import {
  Button,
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
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="max-w-lg">
      <DialogTitle class="text-sm font-semibold">交接单：回来 5 分钟内能动手</DialogTitle>
      <DialogDescription class="mt-1 text-xs text-neutral-500">
        被顶掉的活之所以烂掉，是因为回来的人得重新回忆。写清楚这四行，脑子才能放下它。
      </DialogDescription>

      <div v-if="item" class="mt-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2">
        <div class="font-mono text-[11px] text-neutral-500">{{ item.key }}</div>
        <div class="truncate text-xs font-medium">{{ item.name }}</div>
      </div>

      <div class="mt-3 grid grid-cols-2 gap-2">
        <div>
          <div class="mb-1 text-[11px] text-neutral-500">现状 · 做到哪一步</div>
          <Textarea v-model="form.situation" :rows="3" placeholder="已经改完 A，B 还差接口联调" />
        </div>
        <div>
          <div class="mb-1 text-[11px] text-neutral-500">背景 · 为什么这么做</div>
          <Textarea v-model="form.background" :rows="3" placeholder="超时是因为网关重试，不是代码逻辑" />
        </div>
        <div>
          <div class="mb-1 text-[11px] text-neutral-500">建议动作 · 回来先干这个</div>
          <Textarea v-model="form.recommendation" :rows="3" placeholder="先跑一遍复现脚本，确认现象还在" />
        </div>
        <div>
          <div class="mb-1 text-[11px] text-neutral-500">需要什么 · 前置条件</div>
          <Textarea v-model="form.need" :rows="3" placeholder="等测试环境数据；需要张工确认字段含义" />
        </div>
      </div>

      <div class="mt-4 flex justify-end gap-2">
        <Button variant="neutral" size="sm" @click="emit('update:open', false)">取消</Button>
        <Button variant="primary" size="sm" icon="i-lucide-save" @click="emit('save', { ...form })">
          保存交接单
        </Button>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
