<script lang="ts" setup>
export interface RingItem {
  label: string;
  value: number;
  max: number;
  unit?: string;
  tone: 'ok' | 'warn' | 'bad';
  hint?: string;
}

defineProps<{ rings: RingItem[] }>();

const R = 26;
const C = 2 * Math.PI * R;

const TONE_STROKE = {
  ok: '#34c759',
  warn: '#ff9500',
  bad: '#ff3b30',
} as const;

const pct = (r: RingItem) => (r.max > 0 ? Math.min(100, Math.max(0, (r.value / r.max) * 100)) : 0);
const dash = (r: RingItem) => `${(pct(r) / 100) * C} ${C}`;
</script>

<template>
  <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
    <div
      v-for="r in rings"
      :key="r.label"
      class="flex flex-col items-center gap-1.5 rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.04] p-3"
    >
      <div class="relative h-16 w-16">
        <svg viewBox="0 0 64 64" class="h-full w-full -rotate-90">
          <circle cx="32" cy="32" :r="R" fill="none" class="stroke-black/[0.08] dark:stroke-white/10" stroke-width="6" />
          <circle
            cx="32"
            cy="32"
            :r="R"
            fill="none"
            :stroke="TONE_STROKE[r.tone]"
            stroke-width="6"
            stroke-linecap="round"
            :stroke-dasharray="dash(r)"
          />
        </svg>
        <span class="absolute inset-0 flex items-center justify-center font-mono text-xs font-semibold">
          {{ Math.round(pct(r)) }}%
        </span>
      </div>

      <div class="text-center">
        <div class="text-[11px] text-neutral-500">{{ r.label }}</div>
        <div class="font-mono text-xs font-semibold">{{ r.value }}{{ r.unit ?? '' }} / {{ r.max }}{{ r.unit ?? '' }}</div>
        <div v-if="r.hint" class="mt-0.5 text-[10px] text-neutral-400">{{ r.hint }}</div>
      </div>
    </div>
  </div>
</template>
