<script lang="ts" setup>
import { computed, reactive, ref, watch } from 'vue';
import {
  Badge,
  Button,
  Checkbox,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  Input,
  Select,
  Textarea,
} from '@/components/ui';
import type { AitopItem, Handoff, PlanEntry, Priority, TriageAnswers } from '@/types/aitop';
import {
  EMPTY_TRIAGE,
  TRIAGE_QUESTIONS,
  rankCandidates,
  triagePriority,
  triageScore,
} from '@/services/aitop/triage';

const props = defineProps<{
  open: boolean;
  incoming: AitopItem | null;
  candidates: Array<{ item: AitopItem; entry: PlanEntry }>;
  tokensLeft: number;
  tokenQuota: number;
  today: string;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (
    e: 'confirm',
    payload: {
      priority: Priority;
      bumpedObjectId: string;
      nextStep: string;
      appetite: number;
      triage: TriageAnswers;
      score: number;
      overrode: boolean;
      handoff?: Handoff;
    },
  ): void;
}>();

const answers = reactive<TriageAnswers>({ ...EMPTY_TRIAGE });
const priority = ref<string>('P1');
const priorityTouched = ref(false);
const bumped = ref('');
const nextStep = ref('');
const appetite = ref('2');
const overrode = ref(false);
const fullHandoff = ref(false);
const handoff = reactive<Handoff>({ situation: '', background: '', recommendation: '', need: '' });

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    Object.assign(answers, EMPTY_TRIAGE);
    priority.value = 'P2';
    priorityTouched.value = false;
    bumped.value = '';
    nextStep.value = '';
    appetite.value = '2';
    overrode.value = false;
    fullHandoff.value = false;
    Object.assign(handoff, { situation: '', background: '', recommendation: '', need: '' });
  },
);

const score = computed(() => triageScore(answers));
const suggested = computed(() => triagePriority(score.value));

watch(suggested, (next) => {
  if (!priorityTouched.value) priority.value = next;
});

const ranked = computed(() => rankCandidates(props.candidates, props.today));
const cheapest = computed(() => ranked.value[0] ?? null);

const candidateOptions = computed(() =>
  ranked.value.map((r) => ({
    value: r.item.objectId,
    label: `${r.item.key} · 延迟成本 ${r.delayCost}${r.reasons.length ? ` · ${r.reasons.join(' / ')}` : ''}`.slice(
      0,
      64,
    ),
  })),
);

const priorityOptions = [
  { value: 'P0', label: 'P0 · 今天必须做完' },
  { value: 'P1', label: 'P1 · 本周必须做完' },
  { value: 'P2', label: 'P2 · 可以顺延' },
  { value: 'P3', label: 'P3 · 有空再说' },
];

const appetiteOptions = [
  { value: '0.5', label: '0.5 小时' },
  { value: '1', label: '1 小时' },
  { value: '2', label: '2 小时' },
  { value: '3', label: '3 小时' },
  { value: '4', label: '4 小时' },
  { value: '6', label: '6 小时' },
];

const noTokens = computed(() => props.tokensLeft <= 0);

const canConfirm = computed(
  () =>
    !!bumped.value &&
    nextStep.value.trim().length > 0 &&
    (!noTokens.value || overrode.value),
);

function submit() {
  if (!canConfirm.value) return;
  emit('confirm', {
    priority: priority.value as Priority,
    bumpedObjectId: bumped.value,
    nextStep: nextStep.value.trim(),
    appetite: Number(appetite.value) || 2,
    triage: { ...answers },
    score: score.value,
    overrode: noTokens.value && overrode.value,
    handoff: fullHandoff.value ? { ...handoff } : undefined,
  });
}
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="max-w-lg">
      <div class="flex items-center justify-between gap-2">
        <DialogTitle class="text-sm font-semibold">插单：先分诊，再顶掉一条</DialogTitle>
        <Badge :variant="noTokens ? 'destructive' : 'secondary'">
          今日令牌 {{ tokensLeft }}/{{ tokenQuota }}
        </Badge>
      </div>
      <DialogDescription class="mt-1 text-xs text-neutral-500">
        容量是固定的。插进来一条就得让出一条，并写下回来先做的那一步；令牌从缓冲里扣，用完就该拒绝。
      </DialogDescription>

      <div v-if="incoming" class="mt-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] px-3 py-2">
        <div class="font-mono text-[11px] text-neutral-500">{{ incoming.key }}</div>
        <div class="truncate text-xs font-medium">{{ incoming.name }}</div>
      </div>

      <div class="mt-3 flex flex-col gap-2.5">
        <div>
          <div class="mb-1 text-[11px] text-neutral-500">分诊 5 问（勾完自动给优先级）</div>
          <div class="flex flex-col gap-1.5">
            <label
              v-for="q in TRIAGE_QUESTIONS"
              :key="q.key"
              class="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-black/[0.03] dark:hover:bg-white/[0.05]"
            >
              <Checkbox v-model="answers[q.key]" />
              <span class="text-xs">{{ q.label }}</span>
              <span class="ml-auto text-[11px] text-neutral-400">{{ q.hint }}</span>
            </label>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <Badge :variant="suggested === 'P0' ? 'destructive' : suggested === 'P1' ? 'warning' : 'secondary'">
            分诊得分 {{ score }} · 建议 {{ suggested }}
          </Badge>
          <span class="text-[11px] text-neutral-400">可手动改</span>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <div class="mb-1 text-[11px] text-neutral-500">这条有多急</div>
            <Select v-model="priority" :options="priorityOptions" @update:model-value="priorityTouched = true" />
          </div>
          <div>
            <div class="mb-1 text-[11px] text-neutral-500">预计占多久</div>
            <Select v-model="appetite" :options="appetiteOptions" />
          </div>
        </div>

        <div>
          <div class="mb-1 text-[11px] text-neutral-500">顶掉谁（按延迟成本从低到高排）</div>
          <Select v-model="bumped" :options="candidateOptions" placeholder="必须选一条" />
          <p v-if="cheapest" class="mt-1 text-[11px] text-neutral-500">
            建议顶掉 {{ cheapest.item.key }}（延迟成本 {{ cheapest.delayCost }}）
            <template v-if="cheapest.reasons.length">· {{ cheapest.reasons.join(' / ') }}</template>
          </p>
          <p v-if="!candidateOptions.length" class="mt-1 text-[11px] text-apple-red">
            今天没有在做的条目可顶，先把一条排进今天。
          </p>
        </div>

        <div>
          <div class="mb-1 text-[11px] text-neutral-500">被顶掉的那条，回来第一件事做什么</div>
          <Input v-model="nextStep" placeholder="例如：先把登录超时复现步骤补完" clearable />
        </div>

        <div>
          <label class="flex items-center gap-2 text-xs">
            <Checkbox v-model="fullHandoff" />
            顺手写完整交接单（现状 / 背景 / 建议动作 / 回来需要什么）
          </label>
          <div v-if="fullHandoff" class="mt-2 grid grid-cols-2 gap-2">
            <Textarea v-model="handoff.situation" :rows="2" placeholder="现状：做到哪一步了" />
            <Textarea v-model="handoff.background" :rows="2" placeholder="背景：为什么这么做、坑在哪" />
            <Textarea v-model="handoff.recommendation" :rows="2" placeholder="建议动作：回来先干这个" />
            <Textarea v-model="handoff.need" :rows="2" placeholder="需要什么：环境、权限、别人的答复" />
          </div>
        </div>

        <div v-if="noTokens" class="rounded-xl bg-apple-red/10 px-3 py-2">
          <p class="text-[11px] text-apple-red">
            今日插单令牌已用完。正确做法是拒绝并给出最早可接时间；确实必须插，就记一笔例外。
          </p>
          <label class="mt-1.5 flex items-center gap-2 text-xs">
            <Checkbox v-model="overrode" />
            仍然插单（记为例外）
          </label>
        </div>
      </div>

      <div class="mt-4 flex justify-end gap-2">
        <Button variant="neutral" size="sm" @click="emit('update:open', false)">取消</Button>
        <Button variant="primary" size="sm" icon="i-lucide-arrow-left-right" :disabled="!canConfirm" @click="submit">
          确认插单
        </Button>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
