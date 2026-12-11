<script lang="ts" setup>
import { computed } from 'vue';
import { useDark } from '@vueuse/core';
import { Card } from '@/components/ui';
import { chartPalette } from '../palette';

export interface RingItem {
  label: string;
  value: number;
  max: number;
  unit?: string;
  tone: 'ok' | 'warn' | 'bad';
  hint?: string;
}

defineProps<{ rings: RingItem[] }>();

const isDark = useDark({ initialValue: 'light' });
const palette = computed(() => chartPalette(isDark.value));

const R = 26;
const C = 2 * Math.PI * R;

const pct = (r: RingItem) => (r.max > 0 ? Math.min(100, Math.max(0, (r.value / r.max) * 100)) : 0);
const dash = (r: RingItem) => `${(pct(r) / 100) * C} ${C}`;
const strokeOf = (tone: RingItem['tone']) =>
  tone === 'bad' ? palette.value.bad : tone === 'warn' ? palette.value.warn : palette.value.ok;
</script>

<template>
  <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
    <Card
      v-for="r in rings"
      :key="r.label"
      class="!rounded-xl !border-slate-200 !p-2.5 !shadow-none dark:!border-[#292556] dark:!bg-[#171433]"
      content-class="flex flex-col items-center gap-1.5"
    >
      <div class="relative h-16 w-16">
        <svg viewBox="0 0 64 64" class="h-full w-full -rotate-90">
          <circle cx="32" cy="32" :r="R" fill="none" class="stroke-slate-200 dark:stroke-[#25204d]" stroke-width="6" />
          <circle
            cx="32"
            cy="32"
            :r="R"
            fill="none"
            :stroke="strokeOf(r.tone)"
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
        <div class="text-[11px] opacity-60">{{ r.label }}</div>
        <div class="font-mono text-xs font-semibold">{{ r.value }}{{ r.unit ?? '' }} / {{ r.max }}{{ r.unit ?? '' }}</div>
        <div v-if="r.hint" class="mt-0.5 text-[10px] opacity-55">{{ r.hint }}</div>
      </div>
    </Card>
  </div>
</template>
