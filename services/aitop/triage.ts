import dayjs from 'dayjs';
import type { AitopItem, PlanEntry, Priority, TriageAnswers } from '@/types/aitop';
import { isDefect } from './plan';

export interface TriageQuestion {
  key: keyof TriageAnswers;
  label: string;
  hint: string;
  weight: number;
}

/** 急诊分诊式 5 问：标准化才能复现，别每次凭感觉判断 */
export const TRIAGE_QUESTIONS: TriageQuestion[] = [
  { key: 'production', label: '线上故障 / 已影响用户', hint: '已经在出血', weight: 3 },
  { key: 'blocksOthers', label: '正在阻塞别人', hint: '别人在等这条', weight: 2 },
  { key: 'hardDeadline', label: '有硬期限', hint: '今天或明天到期', weight: 2 },
  { key: 'onlyMe', label: '只有我能做', hint: '换人成本很高', weight: 1 },
  { key: 'deferrable', label: '可以推到明天', hint: '是的话优先别插', weight: -2 },
];

export const EMPTY_TRIAGE: TriageAnswers = {
  production: false,
  blocksOthers: false,
  hardDeadline: false,
  onlyMe: false,
  deferrable: false,
};

export function triageScore(answers: TriageAnswers): number {
  return TRIAGE_QUESTIONS.reduce((sum, q) => sum + (answers[q.key] ? q.weight : 0), 0);
}

export function triagePriority(score: number): Priority {
  if (score >= 4) return 'P0';
  if (score >= 2) return 'P1';
  if (score >= 0) return 'P2';
  return 'P3';
}

export interface RankedCandidate {
  item: AitopItem;
  entry: PlanEntry;
  delayCost: number;
  reasons: string[];
}

/** 顶掉谁：延迟成本最低的排最前，被顶过多次的受保护 */
export function rankCandidates(
  candidates: Array<{ item: AitopItem; entry: PlanEntry }>,
  todayStr: string,
): RankedCandidate[] {
  return candidates
    .map(({ item, entry }) => {
      const reasons: string[] = [];
      let cost =
        entry.priority === 'P0' ? 5 : entry.priority === 'P1' ? 3 : entry.priority === 'P2' ? 2 : 1;

      if (isDefect(item) && /致命|严重/.test(item.severity ?? '')) {
        cost += 2;
        reasons.push('严重缺陷');
      }
      if (item.planEnd) {
        const days = dayjs(item.planEnd).diff(dayjs(todayStr), 'day');
        if (days <= 3) {
          cost += 2;
          reasons.push(days <= 0 ? '已到期' : `${days} 天后到期`);
        }
      }
      if (entry.bumpedCount > 0) {
        cost += entry.bumpedCount * 1.5;
        reasons.push(`已被顶 ${entry.bumpedCount} 次`);
      }
      if (entry.appetite >= 3) {
        cost -= 0.5;
        reasons.push('大块活好拆');
      }
      return { item, entry, delayCost: Math.round(cost * 10) / 10, reasons };
    })
    .sort((a, b) => a.delayCost - b.delayCost);
}
