export interface AitopManHour {
  workDate: string;
  hours: number;
}

export type AitopRole = 'repair' | 'owner' | 'both';

export interface AitopItem {
  objectId: string;
  key: string;
  name: string;
  itemType: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
  role: AitopRole;
  planHours?: number;
  doneHours?: number;
  aiHours?: number;
  workloadDays?: number;
  planStart?: string;
  planEnd?: string;
  actualStart?: string;
  actualEnd?: string;
  severity?: string;
  defectType?: string;
  version?: string;
  itemTypeId?: string;
  itemTypeKey?: string;
  /** 角色字段名 -> 该字段上的工号列表，用于登记工时的权限判断 */
  roleUsers?: Record<string, string[]>;
  manHours: AitopManHour[];
  syncedAt?: string;
}

export interface AitopBlock {
  id: string;
  label: string;
  role: Exclude<AitopRole, 'both'>;
  iql: string;
}

/** 从 AITOP 页面 localStorage 里读到的登录态，供没有打开 AITOP 标签页时直连取数 */
export interface AitopSession {
  token: string;
  username?: string;
  userId?: string;
  savedAt: string;
}

export type Lane = 'doing' | 'resume' | 'backlog';
export type Priority = 'P0' | 'P1' | 'P2' | 'P3';

/** 被顶掉的事项回来时要用的交接单（SBAR） */
export interface Handoff {
  situation: string;
  background: string;
  recommendation: string;
  need: string;
}

export interface PlanEntry {
  date: string;
  appetite: number;
  lane: Lane;
  priority?: Priority;
  nextStep?: string;
  handoff?: Handoff;
  bumpedCount: number;
  bumpedAt?: string;
}

/** 插单分诊 5 问 */
export interface TriageAnswers {
  production: boolean;
  blocksOthers: boolean;
  hardDeadline: boolean;
  onlyMe: boolean;
  deferrable: boolean;
}

export interface InterruptRecord {
  date: string;
  at: string;
  incomingId: string;
  bumpedId: string;
  appetite: number;
  priority: Priority;
  triage: TriageAnswers;
  score: number;
  /** 令牌用完仍强行插单 */
  overrode: boolean;
}

/** date -> objectId -> 本地登记工时 */
export type LocalLogs = Record<string, Record<string, number>>;

export interface BoardState {
  plan: Record<string, PlanEntry>;
  logs: LocalLogs;
  capacity: { dayHours: number; bufferHours: number };
  interrupts: InterruptRecord[];
}
