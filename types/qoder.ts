export type TimeRangeKey =
  | 'yesterday'
  | 'day-before'
  | 'week'
  | 'last-week'
  | 'month'
  | 'last-month'
  | '7d'
  | '30d'
  | '60d'
  | '90d';

export type DayOffsetKey = 'today' | 'yesterday' | 'day-before';

export type ChartTabKey =
  | 'daily'
  | 'burndown'
  | 'today-detail'
  | 'today-model'
  | 'today-trend'
  | 'heatmap'
  | 'insights'
  | 'finops'
  | 'roi';

export type DisplayCurrency = 'credits' | 'usd' | 'cny';

export interface QoderUser {
  id: string;
  username: string;
  name: string;
  email: string;
  avatar?: string;
}

export interface QoderQuotaSummary {
  used_value: number;
  limit_value: number;
  remaining_value: number;
  usage_percentage: number;
  unit: string;
}

export interface QoderBigModelCredits {
  user_id: string;
  quota_key: string;
  status: string;
  plan_quota?: {
    quota_summary: QoderQuotaSummary;
  };
  resource_package_quota?: {
    quota_summary: QoderQuotaSummary;
  };
  dedicated_resource_package_quota?: {
    quota_summary: QoderQuotaSummary;
  };
  total_quota?: {
    quota_summary: QoderQuotaSummary;
  };
  lastResetAt?: number;
  nextResetAt?: number;
}

export interface QoderOrgSharedUsages {
  user_id: string;
  organization_id: string;
  quota_key: string;
  shared_quota?: {
    quota_summary: QoderQuotaSummary;
  };
  organization_pool?: QoderQuotaSummary;
}

export interface QoderJoinedOrg {
  joined: boolean;
  detail?: {
    id: string;
    name: string;
    role?: { id: string; name: string };
  };
}

export interface QoderUserPlan {
  id: string;
  plan_tier: string;
  plan_tier_name: string;
  status: string;
  start_date: number;
  end_date: number;
  billing_cycle: string;
  next_refresh_date: number;
}

export interface QoderDailyTrendItem {
  date: string; // YYYY-MM-DD
  groupKey: string;
  credits: number;
  referenceCost: number;
  messageCount: number;
}

export interface QoderDailyTrendResponse {
  groupBy: string;
  total: number;
  peak: number;
  peakDate: string;
  avgCreditsPerSession: number;
  avgCreditsPerConversation: number;
  trend: QoderDailyTrendItem[];
}

export interface QoderHeatmapItem {
  date: string;
  value: number;
}

export interface QoderHeatmapResponse {
  year: number;
  unit: string;
  levels: number[];
  items: QoderHeatmapItem[];
  total: number;
}

export interface QoderUsageHistoryItem {
  time: number;
  begin_at: number;
  finish_at: number;
  session_id: string;
  business_id: string;
  name: string;
  source: string;
  operation: string;
  kind: string;
  credits: number;
  original_credits: number;
  model_category: string;
  total_tokens: number;
  cost: number;
  original_cost: number;
  discount_factor: number;
  isAnomaly?: boolean;
  anomalyReason?: string;
}

export interface QoderUsageHistoriesResponse {
  data: QoderUsageHistoryItem[];
  summary: {
    credits: number;
    cost: number;
    original_credits: number;
    original_cost: number;
  };
  page_result: {
    prev_page: number;
    current_page: number;
    next_page: number;
    last_page: number;
    page_size: number;
    total_size: number;
    next_token?: string;
  };
}

export interface QoderModelStat {
  model: string;
  credits: number;
  calls: number;
  tokens: number;
  percentage: number;
  avgCredits: number;
  tokensPerCredit: number;
  tokensPerSecond: number;
  avgDurationSec: number;
}

export interface QoderSessionStat {
  sessionId: string;
  shortId: string;
  credits: number;
  calls: number;
  tokens: number;
  percentage: number;
  models: string[];
  sources: string[];
  firstAt: number;
  lastAt: number;
}

export interface QoderBurndownPoint {
  date: string;
  shortDate: string;
  idealRemaining: number;
  actualRemaining?: number;
  projectedRemaining?: number;
  isToday?: boolean;
  isWorkday?: boolean;
}

export interface QoderSourceStat {
  source: string;
  credits: number;
  calls: number;
  tokens: number;
  percentage: number;
}

export interface QoderHourlyPoint {
  hour: number;
  label: string;
  credits: number;
  cumulativeCredits: number;
  calls: number;
}

export interface QoderDailyPoint {
  date: string;
  shortDate: string;
  credits: number;
  messageCount: number;
  referenceCost: number;
  isToday?: boolean;
}

export interface QoderKpiStats {
  todayCredits: number;
  todayCalls: number;
  todayTokens: number;
  remainingCredits: number;
  effectiveRemainingCredits: number;
  isPoolConstrained: boolean;
  cycleElapsedPercentage: number;
  usedCredits: number;
  limitCredits: number;
  usagePercentage: number;
  remainingWorkdays: number;
  remainingCalendarDays: number;
  remainingDailyAvg: number;
  dailyMedian: number;
  dailyAvg: number;
  rangeTotalCredits: number;
  peakCredits: number;
  peakDate: string;
  isOrgShared: boolean;
  orgName?: string;
  orgPool?: QoderQuotaSummary;
  nextResetAt?: number;
  // 跨领域决策指标：Burn Rate 与耗尽预测
  workdayAvg7d: number;
  burnRate: number;
  projectedExhaustDate?: string;
  projectedSurplus: number;
  anomalyCountToday: number;
}

export interface QoderDaySnapshot {
  key: DayOffsetKey;
  date: string;
  label: string;
  credits: number;
  sameTimeCredits: number;
  calls: number;
  tokens: number;
  histories: QoderUsageHistoryItem[];
  modelStats: QoderModelStat[];
  sourceStats: QoderSourceStat[];
  topSessions: QoderSessionStat[];
  hourly: QoderHourlyPoint[];
}

export interface QoderFinOpsGovernance {
  resetMsLeft: number;
  resetCountdownText: string;
  dynamicDailyCalendarCredits: number;
  dynamicDailyWorkdayCredits: number;
  todayPaceRatio: number;
  recent1hCredits: number;
  baseline1hCredits: number;
  velocityMultiplier: number;
  avgTokensPerCall: number;
  avgCreditsPerCall: number;
  tokensPerCredit: number;
  spikeVerdict: 'healthy' | 'high-output' | 'context-bloat' | 'idle';
  spikeTitle: string;
  spikeReason: string;
  actionHint: string;
  bloatedSessions: Array<{
    sessionId: string;
    shortId: string;
    calls: number;
    credits: number;
    avgTokensPerCall: number;
  }>;
  unitEconomics: Array<{
    model: string;
    credits: number;
    calls: number;
    tokens: number;
    avgCreditsPerCall: number;
    tokensPerCredit: number;
    costPer1MTokensUsd: number;
    tokensPerSecond: number;
  }>;
  /** 近 15 分钟短窗口 vs 近 1 小时速率倍率 (Google SRE Multi-Window) */
  recent15mCredits: number;
  baseline15mCredits: number;
  velocity15mMultiplier: number;
  sreBurnSeverity: 'none' | 'slow' | 'fast';
  /** 运动科学 ACWR 急慢性负荷比 (近7天均值 ÷ 区间基线均值) */
  acwr: number;
  acwrZone: 'underload' | 'sweet-spot' | 'overload';
  /** 暗驾驶舱综合健康分 (0-100: 配额节奏40 + 上下文效率30 + 代码落袋ROI 30) */
  healthScore: number;
  healthLabel: string;
}

export interface QoderAlertState {
  triggeredAt: number;
  level: 'warning' | 'critical';
  title: string;
  detail: string;
  dismissedAt?: number;
}

export interface QoderAiCodeOverview {
  aiShareRate: number;
  acceptedLinesEdit: number;
  tabCompletionCount: number;
  weeklyActiveUserCount: number;
  aiLinesChanged: number;
  totalLinesChanged: number;
  aiLinesCommitted: number;
  totalLinesCommitted: number;
  cumulativeActiveDays: number;
  maxConsecutiveDays: number;
  lastActiveDate: string;
  sessionCount: number;
}

export interface QoderAiCodeDailyTrend {
  groupBy: string;
  total: number;
  aiShare: Array<{
    date: string;
    aiLinesModified: number;
    otherLinesModified: number;
    aiShareRate: number;
    commitCount: number;
  }>;
  agentEdit: {
    byLanguage: Array<{ date: string; series: Record<string, number> }>;
    byOutcome: Array<{
      date: string;
      suggestedLinesAdded: number;
      acceptedLinesAdded: number;
      suggestedLinesChanged: number;
      acceptedLinesChanged: number;
    }>;
  };
}

export interface QoderAiCodeRepoRankItem {
  displayName: string;
  aiLinesChanged: number;
  totalLinesChanged: number;
  aiShareRate: number;
  aiLinesRatio: number;
}

export interface QoderAiCodeRankingResponse {
  totalItems: number;
  page: number;
  pageSize: number;
  items: QoderAiCodeRepoRankItem[];
}

export interface QoderCodeRoiAnalytics {
  suggestedLines: number;
  acceptedLines: number;
  committedAiLines: number;
  totalCommittedLines: number;
  aiShareRate: number;
  acceptanceRate: number;
  survivalRate: number;
  reworkLossRate: number;
  creditsPer100CommittedLines: number;
  cnyPer100CommittedLines: number;
  committedLinesPerCny: number;
  sessionCount: number;
  dailyRoi: Array<{
    date: string;
    shortDate: string;
    credits: number;
    suggestedLines: number;
    acceptedLines: number;
    committedAiLines: number;
    aiShareRate: number;
    isLowYieldDay: boolean;
  }>;
  languageStats: Array<{
    language: string;
    lines: number;
    percentage: number;
  }>;
  repoRankings: QoderAiCodeRepoRankItem[];
}

export interface QoderDashboardData {
  fetchedAt: number;
  range: TimeRangeKey;
  user: QoderUser;
  plan?: QoderUserPlan;
  kpi: QoderKpiStats;
  dailySeries: QoderDailyPoint[];
  burndownSeries: QoderBurndownPoint[];
  daySnapshots: Record<DayOffsetKey, QoderDaySnapshot>;
  todayHistories: QoderUsageHistoryItem[];
  todayModelStats: QoderModelStat[];
  todaySourceStats: QoderSourceStat[];
  todayTopSessions: QoderSessionStat[];
  todayHourly: QoderHourlyPoint[];
  heatmap?: QoderHeatmapResponse;
  finops?: QoderFinOpsGovernance;
  analytics?: QoderCodeRoiAnalytics;
}

export interface QoderSettings {
  autoRefreshMinutes: number;
  badgeMode: 'today' | 'remaining' | 'off';
  dailyWarningThreshold: number;
  showFloatingOnQoder: boolean;
  currency: DisplayCurrency;
  dayStartHour: number; // 0..6
  numberUnit: 'en' | 'zh';
  enableSmartAlerts?: boolean;
  burnRateAlertMultiplier?: number;
}

export interface QoderSavedCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: string;
  expirationDate?: number;
}

export interface QoderAccountSnapshot {
  userId: string;
  name: string;
  email: string;
  orgName?: string;
  todayCredits: number;
  remainingCredits: number;
  effectiveRemainingCredits: number;
  usedCredits: number;
  limitCredits: number;
  usagePercentage: number;
  updatedAt: number;
  hasSavedSession?: boolean;
  sessionSavedAt?: number;
}
