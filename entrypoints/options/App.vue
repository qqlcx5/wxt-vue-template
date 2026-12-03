<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useDark } from '@vueuse/core';
import dayjs from 'dayjs';
import QoderDashboard from '@/components/qoder/QoderDashboard.vue';
import { Badge, Card, Input, Progress, SegmentedControl, Select, Switch, Toast } from '@/components/ui';
import { sendToBackground } from '@/utils/messaging';
import type { DisplayCurrency, QoderAccountSnapshot, QoderSettings } from '@/types/qoder';

const isDark = useDark({ initialValue: 'dark' });

const accounts = ref<QoderAccountSnapshot[]>([]);
const settings = ref<QoderSettings>({
  autoRefreshMinutes: 15,
  badgeMode: 'today',
  dailyWarningThreshold: 8000,
  showFloatingOnQoder: true,
  currency: 'credits',
  dayStartHour: 0,
  numberUnit: 'en',
});
const toastVisible = ref(false);
const toastMessage = ref('');

const badgeOptions = [
  { value: 'today', label: '当日消耗 Credits', icon: 'i-lucide-flame' },
  { value: 'remaining', label: '有效剩余 Credits', icon: 'i-lucide-wallet' },
  { value: 'off', label: '关闭角标', icon: 'i-lucide-bell-off' },
];

const refreshOptions = [
  { value: '5', label: '每 5 分钟', icon: 'i-lucide-zap' },
  { value: '15', label: '每 15 分钟', icon: 'i-lucide-clock' },
  { value: '30', label: '每 30 分钟', icon: 'i-lucide-clock' },
  { value: '60', label: '每 60 分钟', icon: 'i-lucide-clock' },
  { value: '0', label: '仅手动抓取', icon: 'i-lucide-hand' },
];

const currencyOptions = [
  { value: 'credits', label: 'Credits' },
  { value: 'usd', label: '$ 美元' },
  { value: 'cny', label: '¥ 人民币' },
];

const dayStartOptions = [0, 1, 2, 3, 4, 5, 6].map((h) => ({
  value: String(h),
  label: `${h}:00`,
}));

const numberUnitOptions = [
  { value: 'en', label: '英文 (K / M / B)' },
  { value: 'zh', label: '中文 (万 / 亿)' },
];

const refreshStr = computed({
  get: () => String(settings.value.autoRefreshMinutes),
  set: (v: string) => {
    settings.value.autoRefreshMinutes = Number(v);
    saveSettings();
  },
});

const badgeStr = computed({
  get: () => settings.value.badgeMode,
  set: (v: string) => {
    settings.value.badgeMode = v as QoderSettings['badgeMode'];
    saveSettings();
  },
});

const currencyStr = computed({
  get: () => settings.value.currency,
  set: (v: string) => {
    settings.value.currency = v as DisplayCurrency;
    saveSettings();
  },
});

const dayStartStr = computed({
  get: () => String(settings.value.dayStartHour),
  set: (v: string) => {
    settings.value.dayStartHour = Number(v);
    saveSettings();
  },
});

const numberUnitStr = computed({
  get: () => settings.value.numberUnit,
  set: (v: string) => {
    settings.value.numberUnit = v as 'en' | 'zh';
    saveSettings();
  },
});

async function loadSettings() {
  try {
    const res = await sendToBackground('qoder-get-cached');
    if (res?.settings) {
      settings.value = { ...settings.value, ...res.settings };
    }
    if (res?.accounts) {
      accounts.value = res.accounts;
    }
  } catch {}
}

async function saveSettings() {
  try {
    const res = await sendToBackground('qoder-update-settings', settings.value);
    if (res?.success) {
      settings.value = res.settings;
      toastMessage.value = '设置已保存并立即生效';
      toastVisible.value = true;
      setTimeout(() => {
        toastVisible.value = false;
      }, 2000);
    }
  } catch {}
}

onMounted(() => {
  loadSettings();
  if (window.location.hash === '#settings') {
    setTimeout(() => {
      document.getElementById('qoder-settings-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 150);
  }
});
</script>

<template>
  <div
    class="min-h-screen transition-colors"
    :class="isDark ? 'bg-[#100e24] text-slate-100' : 'bg-[#f4f5f9] text-slate-900'"
  >
    <Toast :show="toastVisible" :message="toastMessage" type="success" />

    <QoderDashboard mode="full" />

    <div id="qoder-settings-section" class="w-full max-w-6xl mx-auto px-6 pb-10 space-y-4">
      <!-- 多账号快照对比 -->
      <Card v-if="accounts.length > 0" title="已登录账号额度快照（自动存档）">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-1 text-xs">
          <div
            v-for="acc in accounts"
            :key="acc.userId"
            class="rounded-xl border p-3 space-y-2"
            :class="isDark ? 'bg-[#191538] border-[#2c275b]' : 'bg-slate-50 border-slate-200'"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="font-semibold truncate">
                {{ acc.name }}
                <span v-if="acc.orgName" class="opacity-60 font-normal">· {{ acc.orgName }}</span>
              </div>
              <Badge variant="primary" class="font-mono shrink-0">
                余 {{ Math.round(acc.effectiveRemainingCredits) }}
              </Badge>
            </div>
            <Progress :model-value="acc.usagePercentage" accent="blue" />
            <div class="flex items-center justify-between text-[11px] opacity-70 font-mono">
              <span>今日 {{ Math.round(acc.todayCredits) }} · 已用 {{ acc.usagePercentage }}%</span>
              <span>{{ dayjs(acc.updatedAt).format('MM-DD HH:mm') }}</span>
            </div>
          </div>
        </div>
      </Card>

      <!-- 显示与统计规则（货币 / 一天从几点开始 / 数字单位） -->
      <Card title="显示与统计规则">
        <div class="flex flex-col text-xs">
          <div class="flex flex-wrap items-center justify-between gap-3 py-2">
            <div>
              <div class="font-medium">货币</div>
              <div class="text-[11px] opacity-60 mt-0.5">切换看板默认显示的算力与金额单位</div>
            </div>
            <SegmentedControl v-model="currencyStr" :options="currencyOptions" class="!w-auto" />
          </div>

          <div class="my-1 border-b border-black/[0.05] dark:border-white/[0.06]" />

          <div class="flex flex-wrap items-center justify-between gap-3 py-2">
            <div>
              <div class="font-medium">一天从几点开始</div>
              <div class="text-[11px] opacity-60 mt-0.5">凌晨时段归入前一逻辑日（适合夜猫子开发统计）</div>
            </div>
            <SegmentedControl v-model="dayStartStr" :options="dayStartOptions" class="!w-auto" />
          </div>

          <div class="my-1 border-b border-black/[0.05] dark:border-white/[0.06]" />

          <div class="flex flex-wrap items-center justify-between gap-3 py-2">
            <div>
              <div class="font-medium">数字单位</div>
              <div class="text-[11px] opacity-60 mt-0.5">Tokens 与大额数值的缩写格式</div>
            </div>
            <SegmentedControl v-model="numberUnitStr" :options="numberUnitOptions" class="!w-auto" />
          </div>
        </div>
      </Card>

      <!-- 监控与角标偏好设置 -->
      <Card title="插件监控与角标偏好设置">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs p-1">
          <div class="space-y-1.5">
            <span class="opacity-75 block font-medium">扩展图标角标显示</span>
            <Select v-model="badgeStr" :options="badgeOptions" />
          </div>

          <div class="space-y-1.5">
            <span class="opacity-75 block font-medium">后台自动同步间隔</span>
            <Select v-model="refreshStr" :options="refreshOptions" />
          </div>

          <div class="space-y-1.5">
            <span class="opacity-75 block font-medium">当日消耗预警线 (角标变红)</span>
            <Input
              v-model="settings.dailyWarningThreshold"
              type="number"
              icon="i-lucide-alert-triangle"
              placeholder="例如 8000"
              @change="saveSettings"
            />
          </div>

          <div class="flex items-center justify-between pt-4 sm:pt-5">
            <div>
              <div class="font-medium">Qoder 网页悬浮胶囊</div>
              <div class="text-[11px] opacity-60 mt-0.5">在 qoder.com 显示贴边挂件</div>
            </div>
            <Switch v-model="settings.showFloatingOnQoder" @update:model-value="saveSettings" />
          </div>
        </div>
      </Card>

      <!-- 企业级底部状态栏 -->
      <footer class="pt-2 pb-4 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-55">
        <span class="inline-flex items-center gap-1.5">
          <span class="i-lucide-shield-check w-3.5 h-3.5 text-emerald-400" />
          Qoder 用量统计助手 v1.0.0 · 数据仅本地缓存，直连 qoder.com
        </span>
        <span class="font-mono">快捷键: Ctrl+Shift+Y (弹窗) · Ctrl+Shift+S (侧边栏)</span>
      </footer>
    </div>
  </div>
</template>
