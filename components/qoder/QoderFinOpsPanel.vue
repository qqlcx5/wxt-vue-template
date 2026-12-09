<script lang="ts" setup>
import { computed } from 'vue';
import dayjs from 'dayjs';
import { Badge, Empty, Progress, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui';
import type { DisplayCurrency, QoderAlertState, QoderDashboardData } from '@/types/qoder';

const props = withDefaults(
  defineProps<{
    dashboard: QoderDashboardData;
    isDark?: boolean;
    currency?: DisplayCurrency;
    numberUnit?: 'en' | 'zh';
    activeAlert?: QoderAlertState | null;
    alertMultiplier?: number;
  }>(),
  {
    isDark: true,
    currency: 'credits',
    numberUnit: 'en',
    activeAlert: null,
    alertMultiplier: 3,
  },
);

const emit = defineEmits<{
  (e: 'dismiss-alert'): void;
}>();

const USD_PER_CREDIT = 0.0132;
const CNY_PER_USD = 7.25;

const finops = computed(() => props.dashboard.finops);

function formatAmount(credits: number): string {
  if (!Number.isFinite(credits)) return '0';
  if (props.currency === 'usd') {
    const v = credits * USD_PER_CREDIT;
    return `$${v >= 100 ? v.toFixed(0) : v.toFixed(2)}`;
  }
  if (props.currency === 'cny') {
    const v = credits * USD_PER_CREDIT * CNY_PER_USD;
    return `¥${v >= 100 ? v.toFixed(0) : v.toFixed(1)}`;
  }
  return `${Math.round(credits)} cr`;
}

function formatTokens(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0';
  if (props.numberUnit === 'zh') {
    if (val >= 100_000_000) return `${(val / 100_000_000).toFixed(2)}亿`;
    if (val >= 10_000) return `${(val / 10_000).toFixed(1)}万`;
    return String(Math.round(val));
  }
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return String(Math.round(val));
}

const verdictMeta = computed(() => {
  const v = finops.value?.spikeVerdict ?? 'healthy';
  if (v === 'context-bloat') {
    return {
      icon: 'i-lucide-alert-octagon',
      badge: '坏脉冲预警',
      toneClass: 'text-rose-400',
      badgeTone: 'bg-rose-500/15 text-rose-400 border-rose-500/25',
    };
  }
  if (v === 'high-output') {
    return {
      icon: 'i-lucide-zap',
      badge: '良性高产出',
      toneClass: 'text-amber-400',
      badgeTone: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
    };
  }
  if (v === 'idle') {
    return {
      icon: 'i-lucide-coffee',
      badge: '待机中',
      toneClass: 'text-slate-400',
      badgeTone: 'bg-slate-500/15 text-slate-400 border-slate-500/25',
    };
  }
  return {
    icon: 'i-lucide-shield-check',
    badge: '结构健康',
    toneClass: 'text-emerald-400',
    badgeTone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
  };
});

const paceProgress = computed(() => {
  const ratio = finops.value?.todayPaceRatio ?? 0;
  return Math.min(100, Math.round(ratio * 100));
});

const cardClass = computed(() =>
  props.isDark
    ? 'rounded-xl border p-3 bg-[#151230]/80 border-[#292556]'
    : 'rounded-xl border p-3 bg-white border-slate-200',
);
</script>

<template>
  <TooltipProvider>
    <div v-if="finops" class="space-y-3">
      <!-- 激活的低打扰告警条（如果有未忽略的告警） -->
      <div
        v-if="activeAlert && !activeAlert.dismissedAt"
        class="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs"
        :class="
          activeAlert.level === 'critical'
            ? isDark
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-rose-50 border-rose-200 text-rose-800'
            : isDark
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-800'
        "
      >
        <div class="flex items-start gap-2 min-w-0">
          <span class="i-lucide-bell-ring w-4 h-4 shrink-0 mt-0.5" />
          <div class="min-w-0">
            <div class="font-semibold truncate">{{ activeAlert.title }}</div>
            <div class="text-[11px] opacity-80 truncate">{{ activeAlert.detail }}</div>
          </div>
        </div>
        <button
          type="button"
          class="text-[11px] px-2 py-0.5 rounded-md border shrink-0 transition-opacity hover:opacity-80 cursor-pointer"
          :class="isDark ? 'border-white/15 bg-white/5' : 'border-black/10 bg-white'"
          @click="emit('dismiss-alert')"
        >
          知道了
        </button>
      </div>

      <!-- 顶部 3 卡：重置倒计时与动态日均预算 / 1h 速率倍率 / 效率诊断 -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        <!-- 1. 周期重置倒计时 & 动态再平衡预算 -->
        <div :class="cardClass" class="space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="inline-flex items-center gap-1.5 font-medium opacity-75">
              <span class="i-lucide-timer w-3.5 h-3.5 text-indigo-400" />
              周期重置倒计时
            </span>
            <Tooltip>
              <TooltipTrigger as-child>
                <span class="font-mono text-[11px] opacity-65 cursor-help">
                  {{ dayjs(dashboard.kpi.nextResetAt).format('MM-DD HH:mm') }}
                </span>
              </TooltipTrigger>
              <TooltipContent>下个账单/额度周期重置时间点</TooltipContent>
            </Tooltip>
          </div>
          <div class="text-lg font-bold font-mono tracking-tight">
            {{ finops.resetCountdownText }}
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between text-[11px] opacity-75">
              <span>动态日均安全线</span>
              <span class="font-mono font-semibold text-indigo-400">
                {{ formatAmount(finops.dynamicDailyWorkdayCredits) }}/工作日
              </span>
            </div>
            <Progress :model-value="paceProgress" class="h-1.5" />
            <div class="flex items-center justify-between text-[10px] opacity-60 font-mono">
              <span>今日已占安全线 {{ paceProgress }}%</span>
              <span>自然日均 {{ formatAmount(finops.dynamicDailyCalendarCredits) }}</span>
            </div>
          </div>
        </div>

        <!-- 2. 1 小时实时速率倍率 (Burn Rate Multiplier) -->
        <div :class="cardClass" class="space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="inline-flex items-center gap-1.5 font-medium opacity-75">
              <span class="i-lucide-gauge w-3.5 h-3.5 text-cyan-400" />
              1h 实时速率倍率
            </span>
            <Badge
              variant="outline"
              class="text-[10px] px-1.5 py-0 font-mono"
              :class="
                finops.velocityMultiplier >= alertMultiplier
                  ? 'border-rose-500/40 text-rose-400'
                  : finops.velocityMultiplier >= 1.5
                    ? 'border-amber-500/40 text-amber-400'
                    : 'border-emerald-500/40 text-emerald-400'
              "
            >
              {{ finops.velocityMultiplier.toFixed(1) }}x 基线
            </Badge>
          </div>
          <div class="text-lg font-bold font-mono tracking-tight">
            {{ formatAmount(finops.recent1hCredits) }}
            <span class="text-[11px] font-normal opacity-60">/ 近1h</span>
          </div>
          <div class="text-[11px] opacity-70 space-y-1">
            <div class="flex items-center justify-between font-mono">
              <span>15m 短窗 (SRE防抖)</span>
              <span>{{ finops.velocity15mMultiplier.toFixed(1) }}x ({{ formatAmount(finops.recent15mCredits) }})</span>
            </div>
            <div class="flex items-center justify-between font-mono">
              <span>7日基线 · 阈值</span>
              <span>{{ formatAmount(finops.baseline1hCredits) }}/h · ≥{{ alertMultiplier }}x</span>
            </div>
          </div>
        </div>

        <!-- 3. 好/坏脉冲上下文效率诊断 -->
        <div :class="cardClass" class="space-y-1.5">
          <div class="flex items-center justify-between text-[11px]">
            <span class="inline-flex items-center gap-1.5 font-medium opacity-75">
              <span :class="[verdictMeta.icon, verdictMeta.toneClass]" class="w-3.5 h-3.5" />
              上下文效率诊断
            </span>
            <span class="text-[10px] px-1.5 py-0.5 rounded border font-medium" :class="verdictMeta.badgeTone">
              {{ verdictMeta.badge }}
            </span>
          </div>
          <div class="text-sm font-semibold truncate">{{ finops.spikeTitle }}</div>
          <p class="text-[11px] opacity-75 leading-relaxed line-clamp-2">
            {{ finops.spikeReason }}
          </p>
          <div
            class="text-[10px] px-2 py-1 rounded-md border flex items-start gap-1.5"
            :class="isDark ? 'bg-white/[0.03] border-white/10 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'"
          >
            <span class="i-lucide-lightbulb w-3 h-3 shrink-0 mt-0.5 text-amber-400" />
            <span class="leading-snug">{{ finops.actionHint }}</span>
          </div>
        </div>
      </div>

      <!-- 下方：模型单位经济性排行 + 上下文膨胀嫌疑会话 -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        <!-- 模型单位经济性 (Unit Economics) -->
        <div :class="cardClass" class="lg:col-span-2 space-y-2">
          <div class="flex items-center justify-between text-xs font-semibold">
            <span class="inline-flex items-center gap-1.5">
              <span class="i-lucide-coins w-3.5 h-3.5 text-amber-400" />
              模型单位经济性排行（今日）
            </span>
            <span class="text-[11px] font-normal opacity-60">每积分 Token 产出越高越划算</span>
          </div>

          <div v-if="finops.unitEconomics.length" class="space-y-1.5 max-h-[168px] overflow-y-auto pr-1">
            <div
              v-for="item in finops.unitEconomics"
              :key="item.model"
              class="flex items-center justify-between gap-2 text-[11px] py-1.5 px-2 rounded-lg border"
              :class="isDark ? 'bg-[#1b1740]/60 border-white/[0.06]' : 'bg-slate-50/70 border-slate-200/80'"
            >
              <div class="min-w-0 flex-1">
                <div class="font-medium truncate">{{ item.model }}</div>
                <div class="text-[10px] opacity-60 font-mono">
                  {{ item.calls }} 次 · 单次 {{ formatAmount(item.avgCreditsPerCall) }} · {{ Math.round(item.tokensPerSecond) }} tok/s
                </div>
              </div>
              <div class="text-right shrink-0 font-mono">
                <div class="font-semibold text-emerald-400">
                  {{ formatTokens(item.tokensPerCredit) }} tok/cr
                </div>
                <div class="text-[10px] opacity-65">
                  ${{ item.costPer1MTokensUsd.toFixed(2) }} / 1M tok
                </div>
              </div>
            </div>
          </div>
          <Empty v-else description="今日暂无模型调用记录" />
        </div>

        <!-- 上下文膨胀嫌疑会话 -->
        <div :class="cardClass" class="space-y-2">
          <div class="flex items-center justify-between text-xs font-semibold">
            <span class="inline-flex items-center gap-1.5">
              <span class="i-lucide-layers w-3.5 h-3.5 text-rose-400" />
              重型长上下文会话
            </span>
            <span class="text-[10px] font-mono opacity-60">≥11万 tok/次</span>
          </div>

          <div v-if="finops.bloatedSessions.length" class="space-y-1.5">
            <div
              v-for="s in finops.bloatedSessions"
              :key="s.sessionId"
              class="p-2 rounded-lg border text-[11px] space-y-0.5"
              :class="isDark ? 'bg-rose-500/[0.06] border-rose-500/20' : 'bg-rose-50 border-rose-200'"
            >
              <div class="flex items-center justify-between font-mono">
                <span class="font-semibold">#{{ s.shortId }}</span>
                <span class="text-rose-400 font-semibold">{{ formatAmount(s.credits) }}</span>
              </div>
              <div class="text-[10px] opacity-70 font-mono flex items-center justify-between">
                <span>{{ s.calls }} 轮对话</span>
                <span>均值 {{ formatTokens(s.avgTokensPerCall) }}/次</span>
              </div>
            </div>
          </div>
          <div
            v-else
            class="h-[120px] flex flex-col items-center justify-center text-center text-[11px] opacity-65 gap-1.5"
          >
            <span class="i-lucide-check-circle-2 w-5 h-5 text-emerald-400" />
            <span>今日无超长上下文空转会话</span>
          </div>
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>
