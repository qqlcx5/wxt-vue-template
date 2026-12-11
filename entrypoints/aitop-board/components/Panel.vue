<script lang="ts" setup>
import type { HTMLAttributes } from 'vue';
import { cn } from '@/utils/cn';

interface Props {
  title?: string;
  description?: string;
  icon?: string;
  class?: HTMLAttributes['class'];
  contentClass?: HTMLAttributes['class'];
}

defineProps<Props>();
</script>

<template>
  <section :class="cn('qoder-panel p-2.5', $props.class)">
    <header v-if="title || description || $slots.extra" class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-1.5">
        <i v-if="icon" :class="icon" class="h-3.5 w-3.5 shrink-0 text-indigo-400" />
        <h2 class="truncate text-xs font-semibold tracking-tight">{{ title }}</h2>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <span v-if="description" class="font-mono text-[11px] opacity-60">{{ description }}</span>
        <slot name="extra" />
      </div>
    </header>
    <div :class="contentClass">
      <slot />
    </div>
  </section>
</template>
