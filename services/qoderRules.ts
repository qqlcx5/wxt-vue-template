import type { QoderAdvice, QoderAdviceLevel, QoderDashboardData } from '@/types/qoder';

export interface QoderRuleContext {
  poolPct: number;
  burnRate: number;
  /** 今日可烧（按工作日口径） */
  safeToSpend: number;
  /** 今日已占安全线比例 */
  paceRatio: number;
  z1h: number;
  z15m: number;
  burnSeverity: 'none' | 'slow' | 'fast';
  spikeVerdict: 'healthy' | 'high-output' | 'context-bloat' | 'idle';
  acwrZone: 'underload' | 'sweet-spot' | 'overload';
  roiAvailable: boolean;
  commitConversionRate: number;
  daysToReset: number;
}

export interface QoderRule {
  id: string;
  when: (c: QoderRuleContext) => boolean;
  level: QoderAdviceLevel;
  title: string;
  detail: (c: QoderRuleContext) => string;
  reason: (c: QoderRuleContext) => string;
}

/** 顺序即优先级：命中第一条作为主建议，其余命中项作为理由列出 */
export const QODER_RULES: QoderRule[] = [
  {
    id: 'pool-critical',
    when: (c) => c.poolPct >= 90,
    level: 'slow',
    title: '额度池告急，建议降速',
    detail: (c) => `额度池已用 ${Math.round(c.poolPct)}%，距重置还有 ${Math.round(c.daysToReset)} 天。`,
    reason: (c) => `额度池使用率 ${Math.round(c.poolPct)}% ≥ 90%`,
  },
  {
    id: 'burn-fast',
    when: (c) => c.burnSeverity === 'fast',
    level: 'slow',
    title: '正在快烧，建议降速',
    detail: () => '短/长窗口同时显著高于同刻基线，优先排查长会话上下文或切换轻量模型。',
    reason: (c) => `15m ${c.z15m.toFixed(1)}σ · 1h ${c.z1h.toFixed(1)}σ 双窗口越限`,
  },
  {
    id: 'overspend-today',
    when: (c) => c.safeToSpend < 0,
    level: 'slow',
    title: '今日已超安全线',
    detail: (c) => `今日超出安全线 ${Math.abs(Math.round(c.safeToSpend))} cr，剩余额度需按剩余工作日重新摊。`,
    reason: (c) => `今日可烧 ${Math.round(c.safeToSpend)} cr < 0`,
  },
  {
    id: 'burn-slow',
    when: (c) => c.burnSeverity === 'slow',
    level: 'hold',
    title: '消耗偏快，保持观察',
    detail: () => '高于同刻基线但未到快烧，先确认当前任务是否确实需要这个强度。',
    reason: (c) => `15m ${c.z15m.toFixed(1)}σ · 1h ${c.z1h.toFixed(1)}σ`,
  },
  {
    id: 'context-bloat',
    when: (c) => c.spikeVerdict === 'context-bloat',
    level: 'hold',
    title: '长上下文空转，先拆会话',
    detail: () => '大量积分花在重复输入历史上，对已完成阶段的任务开新会话最省。',
    reason: () => '单次调用均值或重型会话数超阈值',
  },
  {
    id: 'overload',
    when: (c) => c.acwrZone === 'overload' && c.paceRatio > 1.2,
    level: 'hold',
    title: '负荷偏高，注意恢复',
    detail: () => '近 7 日均值明显高于区间基线，连续高强度容易透支额度。',
    reason: (c) => `ACWR 处于 overload · 今日已占安全线 ${Math.round(c.paceRatio * 100)}%`,
  },
  {
    id: 'idle',
    when: (c) => c.spikeVerdict === 'idle',
    level: 'push',
    title: '今日尚未开始',
    detail: () => '额度充裕，可以直接推进重任务。',
    reason: () => '今日暂无调用',
  },
  {
    id: 'all-clear',
    when: () => true,
    level: 'push',
    title: '节奏健康，可以推进',
    detail: () => '配额节奏与上下文效率都在甜区，按当前配速继续即可。',
    reason: (c) => `燃烧率 ${c.burnRate.toFixed(2)}x · 今日可烧 ${Math.max(0, Math.round(c.safeToSpend))} cr`,
  },
];

export function buildRuleContext(
  data: Pick<QoderDashboardData, 'kpi' | 'finops' | 'analytics'>,
  burnSeverity: 'none' | 'slow' | 'fast',
): QoderRuleContext {
  const { kpi, finops, analytics } = data;
  const roiAvailable = Boolean(
    analytics && (analytics.acceptedLines > 0 || analytics.committedAiLines > 0),
  );
  return {
    poolPct: kpi.orgPool?.usage_percentage ?? kpi.usagePercentage,
    burnRate: kpi.burnRate,
    safeToSpend: (finops?.dynamicDailyWorkdayCredits ?? 0) - kpi.todayCredits,
    paceRatio: finops?.todayPaceRatio ?? 0,
    z1h: finops?.z1h ?? 0,
    z15m: finops?.z15m ?? 0,
    burnSeverity,
    spikeVerdict: finops?.spikeVerdict ?? 'healthy',
    acwrZone: finops?.acwrZone ?? 'sweet-spot',
    roiAvailable,
    commitConversionRate: analytics?.commitConversionRate ?? 0,
    daysToReset: Math.max(0, Math.ceil(((kpi.nextResetAt ?? Date.now()) - Date.now()) / 86_400_000)),
  };
}

export function evaluateAdvice(ctx: QoderRuleContext): QoderAdvice {
  const matched = QODER_RULES.filter((r) => r.when(ctx)).slice(0, 3);
  const primary = matched[0] ?? QODER_RULES[QODER_RULES.length - 1]!;
  return {
    ruleId: primary.id,
    level: primary.level,
    title: primary.title,
    detail: primary.detail(ctx),
    reasons: matched.map((r) => r.reason(ctx)),
  };
}
