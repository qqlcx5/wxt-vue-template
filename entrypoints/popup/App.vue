<script lang="ts" setup>
import { browser } from 'wxt/browser';
import { Button } from '@/components/ui';
import AitopBoard from '@/entrypoints/aitop-board/App.vue';

function openFullPage() {
  void browser.tabs.create({ url: browser.runtime.getURL('/aitop-board.html') });
}
</script>

<template>
  <div
    class="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-black/[0.06] bg-white/90 px-3 py-1.5 backdrop-blur dark:border-white/[0.08] dark:bg-[#1C1C1E]/90"
  >
    <span class="text-[11px] text-neutral-500">弹窗上限 800×600，完整看板建议全屏看</span>
    <Button variant="primary" size="sm" icon="i-lucide-maximize-2" @click="openFullPage">全屏打开</Button>
  </div>
  <div class="min-w-[1280px]">
    <AitopBoard />
  </div>
</template>
