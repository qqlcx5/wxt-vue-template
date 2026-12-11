<script lang="ts" setup>
import { computed, reactive, ref, watch } from 'vue';
import {
  Badge,
  Button,
  Checkbox,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  Empty,
  Input,
  RadioGroupIndicator,
  RadioGroupItem,
  RadioGroupRoot,
  Select,
  Textarea,
} from '@/components/ui';
import type { AitopItem, Handoff, PlanEntry, Priority, TriageAnswers } from '@/types/aitop';
import { GOAL } from '@/services/aitop/goal';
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
  /** 今天已经排了多少小时 */
  todayPlanned: number;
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
      handoff?: Handoff;
    },
  ): void;
}>();

const STEPS = [
  { id: 1, label: '分诊', hint: '这条有多急' },
  { id: 2, label: '顶掉谁', hint: '容量是固定的' },
  { id: 3, label: '交接', hint: '回来先做什么' },
] as const;

const step = ref<number>(1);
const answers = reactive<TriageAnswers>({ ...EMPTY_TRIAGE });
const priority = ref<string>('P1');
const priorityTouched = ref(false);
const bumped = ref('');
const nextStep = ref('');
const appetite = ref('2');
const fullHandoff = ref(false);
const handoff = reactive<Handoff>({ situation: '', background: '', recommendation: '', need: '' });

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    step.value = 1;
    Object.assign(answers, EMPTY_TRIAGE);
    priority.value = 'P2';
    priorityTouched.value = false;
    bumped.value = '';
    nextStep.value = '';
    appetite.value = '2';
    fullHandoff.value = false;
    Object.assign(handoff, { situation: '', background: '', recommendation: '', need: '' });
  },
);

const score = computed(() => triageScore(answers));
const suggested = computed(() => triagePriority(score.value));

watch(suggested, (next) => {
  if (!priorityTouched.value) priority.value = next;
});

const ranked = computed(() => rankCandidates(props.candidates));
const cheapest = computed(() => ranked.value[0] ?? null);
const picked = computed(() => ranked.value.find((r) => r.item.objectId === bumped.value) ?? null);

const appetiteHours = computed(() => Number(appetite.value) || 2);
/** 顶掉一条、插进一条之后，今天总共排了多少 */
const plannedAfter = computed(
  () =>
    Math.round(
      (props.todayPlanned - (picked.value?.entry.appetite ?? 0) + appetiteHours.value) * 10,
    ) / 10,
);
const afterTone = computed(() =>
  plannedAfter.value > GOAL.dailyMax ? 'bad' : plannedAfter.value > GOAL.dailyHours ? 'warn' : 'ok',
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

const canNext = computed(() => (step.value === 2 ? !!bumped.value : true));
const canConfirm = computed(() => !!bumped.value && nextStep.value.trim().length > 0);

function submit() {
  if (!canConfirm.value) return;
  emit('confirm', {
    priority: priority.value as Priority,
    bumpedObjectId: bumped.value,
    nextStep: nextStep.value.trim(),
    appetite: appetiteHours.value,
    triage: { ...answers },
    score: score.value,
    handoff: fullHandoff.value ? { ...handoff } : undefined,
  });
}
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="!flex !max-h-[min(600px,calc(100vh-2rem))] !w-[min(560px,calc(100vw-2rem))] !max-w-none !flex-col !gap-0 !overflow-hidden !border-slate-200 !bg-white !p-0 dark:!border-[#292556] dark:!bg-[#151230]"
    >
      <header class="flex shrink-0 items-start justify-between gap-2 border-b border-slate-100 px-4 pt-3.5 pb-2.5 dark:border-[#25204d]">
        <div class="min-w-0">
          <DialogTitle class="text-sm font-semibold">插单：先分诊，再顶掉一条</DialogTitle>
          <DialogDescription class="mt-0.5 text-[11px] opacity-60">
            每天就排 8h。插进来一条就得让出一条，并写下回来先做的那一步。
          </DialogDescription>
        </div>
        <DialogClose as-child>
          <Button variant="ghost" size="icon-sm" icon="i-lucide-x" />
        </DialogClose>
      </header>

      <!-- 后果账本：先看这一单要付什么代价，再决定要不要插 -->
      <div
        class="grid shrink-0 grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 dark:border-[#25204d] dark:bg-[#1d1942]/60"
      >
        <div>
          <div class="text-[10px] opacity-55">顶掉</div>
          <div class="flex items-baseline gap-1 font-mono text-xs">
            <span class="min-w-0 truncate" :title="picked?.item.key">{{ picked ? picked.item.key : '待选' }}</span>
            <span v-if="picked" class="shrink-0 opacity-55">腾 {{ picked.entry.appetite }}h</span>
          </div>
        </div>
        <div>
          <div class="text-[10px] opacity-55">今天已排</div>
          <div class="font-mono text-xs">{{ todayPlanned }} / {{ GOAL.dailyHours }}h</div>
        </div>
        <div>
          <div class="text-[10px] opacity-55">顶掉之后</div>
          <div
            class="font-mono text-xs"
            :class="
              afterTone === 'bad'
                ? 'text-rose-600 dark:text-rose-400'
                : afterTone === 'warn'
                  ? 'text-amber-600 dark:text-amber-400'
                  : ''
            "
          >
            {{ plannedAfter }}h
            <span v-if="afterTone === 'bad'" class="text-[10px]">超 {{ GOAL.dailyMax }}h</span>
            <span v-else-if="afterTone === 'warn'" class="text-[10px]">吃弹性</span>
          </div>
        </div>
      </div>

      <!-- 步骤条：每一步的结果决定下一步能不能选 -->
      <div class="flex shrink-0 items-center gap-1 px-4 pt-2.5">
        <div v-for="s in STEPS" :key="s.id" class="flex flex-1 items-center gap-1.5">
          <span
            class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold"
            :class="
              step === s.id
                ? 'bg-indigo-500 text-white'
                : step > s.id
                  ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-400'
            "
          >
            <i v-if="step > s.id" class="i-lucide-check text-[10px]" />
            <template v-else>{{ s.id }}</template>
          </span>
          <span class="truncate text-[11px]" :class="step === s.id ? 'font-semibold' : 'opacity-55'">
            {{ s.label }}
          </span>
          <i
            v-if="s.id < STEPS.length"
            class="i-lucide-chevron-right ml-auto text-[10px] opacity-30"
          />
        </div>
      </div>

      <div class="flex-1 overflow-y-auto px-4 py-3">
        <!-- 1 分诊 -->
        <div v-if="step === 1" class="flex flex-col gap-2.5">
          <div v-if="incoming" class="qoder-sub px-3 py-2">
            <div class="font-mono text-[11px] opacity-60">{{ incoming.key }}</div>
            <div class="truncate text-xs font-medium">{{ incoming.name }}</div>
          </div>

          <div class="flex flex-col gap-1">
            <label
              v-for="q in TRIAGE_QUESTIONS"
              :key="q.key"
              class="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
            >
              <Checkbox v-model="answers[q.key]" />
              <span class="text-xs">{{ q.label }}</span>
              <span class="ml-auto text-[11px] opacity-45">{{ q.hint }}</span>
            </label>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <Badge :variant="suggested === 'P0' ? 'destructive' : suggested === 'P1' ? 'warning' : 'secondary'">
              得分 {{ score }} · 建议 {{ suggested }}
            </Badge>
            <span class="text-[11px] opacity-45">可手动改</span>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <div class="mb-1 text-[11px] opacity-60">这条有多急</div>
              <Select v-model="priority" :options="priorityOptions" @update:model-value="priorityTouched = true" />
            </div>
            <div>
              <div class="mb-1 text-[11px] opacity-60">预计占多久</div>
              <Select v-model="appetite" :options="appetiteOptions" />
            </div>
          </div>
        </div>

        <!-- 2 顶掉谁 -->
        <div v-else-if="step === 2" class="flex flex-col gap-2">
          <p class="text-[11px] opacity-60">
            按延迟成本从低到高排：严重缺陷、被顶过多次的会被保护，别拿它们开刀。
          </p>

          <RadioGroupRoot v-if="ranked.length" v-model="bumped" class="!gap-1.5">
            <label
              v-for="r in ranked"
              :key="r.item.objectId"
              class="flex cursor-pointer items-start gap-2 rounded-xl border px-2.5 py-2 transition-colors"
              :class="
                bumped === r.item.objectId
                  ? 'border-indigo-500 bg-indigo-500/[0.06]'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-[#292556] dark:hover:bg-white/[0.04]'
              "
            >
              <RadioGroupItem
                :value="r.item.objectId"
                class="mt-0.5 flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/25 bg-white data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-500 dark:border-white/30 dark:bg-zinc-800"
              >
                <RadioGroupIndicator class="h-1.5 w-1.5 rounded-full bg-white" />
              </RadioGroupItem>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-mono text-[11px] opacity-60">{{ r.item.key }}</span>
                  <Badge
                    :variant="r.delayCost <= 1.5 ? 'success' : r.delayCost <= 3 ? 'warning' : 'destructive'"
                    class="!px-1.5 !py-0 font-mono !text-[10px]"
                  >
                    延迟成本 {{ r.delayCost }}
                  </Badge>
                  <Badge v-if="cheapest?.item.objectId === r.item.objectId" variant="indigo" class="!px-1.5 !py-0 !text-[10px]">
                    建议
                  </Badge>
                </div>
                <p class="truncate text-xs">{{ r.item.name || r.item.key }}</p>
                <p class="text-[11px] opacity-55">
                  占 {{ r.entry.appetite }}h<template v-if="r.reasons.length"> · {{ r.reasons.join(' / ') }}</template>
                </p>
              </div>
            </label>
          </RadioGroupRoot>

          <Empty
            v-else
            icon="i-lucide-calendar-x"
            title="今天没有在做的条目可顶"
            description="先把一条排进今天，插单才有得让"
          />
        </div>

        <!-- 3 交接 -->
        <div v-else class="flex flex-col gap-2.5">
          <div>
            <div class="mb-1 text-[11px] opacity-60">
              被顶掉的那条，回来第一件事做什么
              <span class="text-rose-500">*</span>
            </div>
            <Input v-model="nextStep" placeholder="例如：先把登录超时复现步骤补完" clearable />
          </div>

          <div>
            <label class="flex items-center gap-2 text-xs">
              <Checkbox v-model="fullHandoff" />
              顺手写完整交接单（现状 / 背景 / 建议动作 / 回来需要什么）
            </label>
            <div v-if="fullHandoff" class="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Textarea v-model="handoff.situation" :rows="2" placeholder="现状：做到哪一步了" />
              <Textarea v-model="handoff.background" :rows="2" placeholder="背景：为什么这么做、坑在哪" />
              <Textarea v-model="handoff.recommendation" :rows="2" placeholder="建议动作：回来先干这个" />
              <Textarea v-model="handoff.need" :rows="2" placeholder="需要什么：环境、权限、别人的答复" />
            </div>
          </div>
        </div>
      </div>

      <footer class="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 dark:border-[#25204d]">
        <Button variant="ghost" size="sm" @click="emit('update:open', false)">取消</Button>
        <div class="flex items-center gap-2">
          <Button v-if="step > 1" variant="neutral" size="sm" icon="i-lucide-arrow-left" @click="step -= 1">
            上一步
          </Button>
          <Button
            v-if="step < STEPS.length"
            variant="primary"
            size="sm"
            icon="i-lucide-arrow-right"
            :disabled="!canNext"
            @click="step += 1"
          >
            下一步
          </Button>
          <Button
            v-else
            variant="primary"
            size="sm"
            icon="i-lucide-arrow-left-right"
            :disabled="!canConfirm"
            @click="submit"
          >
            确认插单
          </Button>
        </div>
      </footer>
    </DialogContent>
  </DialogRoot>
</template>
