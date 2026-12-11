import { browser } from 'wxt/browser';
import type { AitopBlock, AitopItem, AitopManHour, AitopSession, AitopWorkflow } from '@/types/aitop';
import { normalizeItem } from './items';

const SESSION_KEY = 'aitop_session';
const SETTINGS_KEY = 'aitop_board_settings';
const CACHE_KEY = 'aitop_board_cache';
const PROXY_BASE = 'http://127.0.0.1:8787';
const AITOP_ORIGIN = 'https://aitop.anta.com';
const SEARCH_URL = `${AITOP_ORIGIN}/api/team/parse/api/search`;
const manHoursUrl = (objectId: string) => `${AITOP_ORIGIN}/api/team/parse/api/man-hours/items/${objectId}`;
const MAN_HOURS_RECORD_URL = `${AITOP_ORIGIN}/api/team/parse/api/man-hours/record`;
const itemUrl = (objectId: string) => `${AITOP_ORIGIN}/api/team/parse/api/v2/items/${objectId}`;
const itemDetailUrl = (objectId: string) => `${AITOP_ORIGIN}/api/team/parse/api/items/${objectId}`;
const itemWorkflowUrl = (objectId: string) => `${AITOP_ORIGIN}/api/team/parse/api/workflows/item/${objectId}`;
const CHECK_TRANSITION_URL = `${AITOP_ORIGIN}/api/team/parse/api/workflows/checkTransition`;
/** 状态流转走 Parse 云函数，不是 REST 封装接口 */
const TRANSITION_FN_URL = `${AITOP_ORIGIN}/api/team/parse/functions/transition`;
const AITOP_TAB_PATTERN = `${AITOP_ORIGIN}/*`;
const PAGE_SIZE = 200;
const MAX_PAGES = 10;
const HOURS_CONCURRENCY = 8;

/** 看板自身请求的字段，接口必然接受 */
const BASE_FIELDS = [
  'id', 'key', 'name', 'itemType', 'status', 'createdAt', 'updatedAt', 'assignee', 'priority', 'workspace',
];

/** 追加排期与估时字段：搜索接口接受任意字段并放进 values，不存在的字段会被忽略 */
const ITEM_FIELDS = [
  ...BASE_FIELDS,
  'PlanTime',
  'Completion_time',
  'AiEstimatedHours',
  'Workload_estimation',
  'PlanStartTime',
  'PlanFinishTime',
  'Planned_completion_time',
  'Actual_start_time',
  'Actual_end_time',
  'Orderofeverity',
  'Defect_type',
  'CustomVersion',
  'repairUser',
  'Head_of_development',
  'headOfAffairs',
  'Countersigning_officer',
  'productManagers',
];

export interface BoardSettings {
  jobNum: string;
  workspaceKey: string;
  workspaceName: string;
}

const DEFAULT_SETTINGS: BoardSettings = {
  jobNum: 'W2025051497',
  workspaceKey: 'application-148',
  workspaceName: '质量管理系统迭代项目',
};

export async function loadSettings(): Promise<BoardSettings> {
  const raw = await browser.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(raw[SETTINGS_KEY] as Partial<BoardSettings> | undefined) };
}

export async function saveSettings(next: BoardSettings): Promise<void> {
  await browser.storage.local.set({ [SETTINGS_KEY]: next });
}

export function buildBlocks(s: BoardSettings): AitopBlock[] {
  const scope = `(所属空间 = '${s.workspaceName}')`;
  const mine = (field: string) => `('${field}' in ["${s.jobNum}"])`;
  return [
    // 缺陷只认修复人；任务/事务认开发负责人与事务负责人，不看「负责人」
    { id: 'repair', label: '我修的缺陷', role: 'repair', iql: `${mine('修复人')} and ${scope}` },
    {
      id: 'owner',
      label: '我负责的事项',
      role: 'owner',
      iql: `(${mine('开发负责人')} or ${mine('事务负责人')}) and ${scope}`,
    },
  ];
}

async function loadSession(): Promise<AitopSession | null> {
  const raw = await browser.storage.local.get(SESSION_KEY);
  return (raw[SESSION_KEY] as AitopSession | undefined) ?? null;
}

interface FetchResult {
  ok: boolean;
  status: number;
  json?: unknown;
  error?: string;
}

/**
 * 优先让已登录的 AITOP 标签页同源代发；没有标签页时用扩展里存的登录态直连。
 * 两条路都只用当前用户的 session token，不依赖任何本地服务。
 */
async function send(url: string, method: 'GET' | 'POST' | 'PUT', body?: string): Promise<FetchResult> {
  const tabs = await browser.tabs.query({ url: AITOP_TAB_PATTERN });
  const tab = tabs.find((t) => t.id != null);
  if (tab?.id != null) {
    try {
      const res = await browser.tabs.sendMessage(tab.id, { type: 'AITOP_FETCH', url, method, body });
      if (res && typeof res === 'object' && 'ok' in res) return res as FetchResult;
    } catch {
      /* 内容脚本未就绪，退回直连 */
    }
  }

  const session = await loadSession();
  if (!session?.token) return { ok: false, status: 0, error: '没有 AITOP 登录态' };
  try {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Parse-Application-Id': 'ANTA',
        'X-Parse-Session-Token': session.token,
        'X-PROXIMA-IN-SETTINGS': 'false',
        lang: 'zh-CN',
      },
      body,
    });
    const text = await res.text();
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, status: res.status, error: `响应不是 JSON（HTTP ${res.status}，登录态可能已过期）` };
    }
    return { ok: res.ok, status: res.status, json };
  } catch (err) {
    return { ok: false, status: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

interface SearchResult {
  ok: boolean;
  rows: Record<string, any>[];
  count?: number;
  error?: string;
}

async function search(settings: BoardSettings, iql: string, from: number): Promise<SearchResult> {
  const res = await send(
    SEARCH_URL,
    'POST',
    JSON.stringify({
      iql,
      size: PAGE_SIZE,
      from,
      extend: {},
      fields: ITEM_FIELDS,
      refererInfo: { workspaceKey: settings.workspaceKey },
    }),
  );
  if (!res.ok || res.json == null) return { ok: false, rows: [], error: res.error ?? `HTTP ${res.status}` };
  const body = res.json as { code?: number; message?: string; payload?: { count?: number; items?: Record<string, any>[] } };
  if (typeof body.code === 'number' && body.code !== 0) {
    return { ok: false, rows: [], error: body.message ?? `接口返回 code ${body.code}` };
  }
  return { ok: true, rows: body.payload?.items ?? [], count: body.payload?.count };
}

export interface ItemsResult {
  source: 'page' | 'proxy' | 'none';
  items: AitopItem[];
  error?: string;
}

export async function fetchItemsViaPage(settings: BoardSettings, blocks: AitopBlock[]): Promise<ItemsResult> {
  const byId = new Map<string, AitopItem>();
  let firstError = '';

  for (const block of blocks) {
    let from = 0;
    let total = Number.POSITIVE_INFINITY;
    while (from < total && from < MAX_PAGES * PAGE_SIZE) {
      const res = await search(settings, block.iql, from);
      if (!res.ok) {
        if (!firstError) firstError = `${block.label}：${res.error}`;
        break;
      }
      for (const row of res.rows) {
        const item = normalizeItem(row, block.role);
        if (!item.objectId) continue;
        const prev = byId.get(item.objectId);
        byId.set(item.objectId, prev ? { ...item, role: 'both' } : item);
      }
      total = res.count ?? res.rows.length;
      if (res.rows.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
  }

  if (byId.size === 0) return { source: 'none', items: [], error: firstError || '接口未返回事项' };
  return { source: 'page', items: [...byId.values()] };
}

export async function fetchItemsViaProxy(): Promise<ItemsResult> {
  try {
    const res = await fetch(`${PROXY_BASE}/api/board`);
    if (!res.ok) return { source: 'none', items: [], error: `代理 HTTP ${res.status}` };
    const json = (await res.json()) as { items?: AitopItem[] };
    return { source: 'proxy', items: json.items ?? [] };
  } catch (err) {
    return { source: 'none', items: [], error: err instanceof Error ? err.message : String(err) };
  }
}

/** 工时登记明细：逐事项取，接口本身不限流，控制并发即可 */
export async function fetchManHours(
  objectIds: string[],
): Promise<{ ok: boolean; manHours: Record<string, AitopManHour[]> }> {
  const queue = [...new Set(objectIds.filter(Boolean))];
  const manHours: Record<string, AitopManHour[]> = {};
  let ok = true;

  const worker = async () => {
    while (queue.length) {
      const objectId = queue.shift()!;
      const res = await send(manHoursUrl(objectId), 'GET');
      if (!res.ok) {
        ok = false;
        continue;
      }
      const records = (res.json as { records?: unknown[] })?.records ?? [];
      manHours[objectId] = records
        .map((r): AitopManHour | null => {
          if (!r || typeof r !== 'object') return null;
          const rec = r as { workDate?: unknown; hours?: unknown };
          if (typeof rec.workDate !== 'string') return null;
          return { workDate: rec.workDate.slice(0, 10), hours: Number(rec.hours) || 0 };
        })
        .filter((r): r is AitopManHour => r !== null);
    }
  };

  await Promise.all(Array.from({ length: HOURS_CONCURRENCY }, worker));
  return { ok, manHours };
}

/** 核心路径：登录态直连；取不到再退到本地 Node 代理（仅在它被单独启动时） */
export async function fetchItems(): Promise<ItemsResult> {
  const settings = await loadSettings();
  const viaPage = await fetchItemsViaPage(settings, buildBlocks(settings));
  if (viaPage.items.length > 0) return viaPage;
  const viaProxy = await fetchItemsViaProxy();
  if (viaProxy.items.length > 0) return viaProxy;
  return { source: 'none', items: [], error: viaPage.error ?? viaProxy.error };
}

/** 看板快照：弹窗和全屏页共用，新鲜期内直接用，不再重新抓一遍 */
export interface BoardCache {
  at: number;
  source: ItemsResult['source'];
  items: AitopItem[];
}

/** 缓存多久算新鲜：重复打开看板不该再打一轮搜索 + 逐事项工时 */
export const CACHE_TTL_MS = 5 * 60 * 1000;

export async function loadCache(): Promise<BoardCache | null> {
  const raw = await browser.storage.local.get(CACHE_KEY);
  const cache = raw[CACHE_KEY] as BoardCache | undefined;
  if (!cache || !Array.isArray(cache.items) || typeof cache.at !== 'number') return null;
  return cache;
}

export async function saveCache(cache: BoardCache): Promise<void> {
  await browser.storage.local.set({ [CACHE_KEY]: cache });
}

export interface SaveManHoursInput {
  objectId: string;
  itemTypeId: string;
  workDate: string;
  /** null 表示清掉这一天的记录 */
  hours: number | null;
}

/** 登记工时：接口本身不校验日期与权限，规则由 writable.ts 在调用前拦 */
export async function saveManHours(input: SaveManHoursInput): Promise<{ ok: boolean; error?: string }> {
  const settings = await loadSettings();
  const res = await send(
    MAN_HOURS_RECORD_URL,
    'PUT',
    JSON.stringify({
      itemId: input.objectId,
      itemTypeId: input.itemTypeId,
      workDate: input.workDate,
      hours: input.hours,
      workspaceKey: settings.workspaceKey,
    }),
  );
  if (!res.ok) {
    const body = res.json as { error?: string; message?: string } | undefined;
    return { ok: false, error: body?.error ?? body?.message ?? res.error ?? `HTTP ${res.status}` };
  }
  return { ok: true };
}

const errorOf = (res: FetchResult): string => {
  const body = res.json as { error?: string; message?: string } | undefined;
  return body?.error ?? body?.message ?? res.error ?? `HTTP ${res.status}`;
};

/** 事项所属工作流：nodes 是状态，transitions 是允许的流转 */
export async function fetchItemWorkflow(
  objectId: string,
): Promise<{ ok: boolean; workflow?: AitopWorkflow; error?: string }> {
  const res = await send(itemWorkflowUrl(objectId), 'GET');
  if (!res.ok || !res.json || typeof res.json !== 'object') return { ok: false, error: errorOf(res) };
  const workflow = res.json as AitopWorkflow;
  if (!workflow.objectId || !Array.isArray(workflow.transitions)) {
    return { ok: false, error: '工作流结构不对（登录态可能已过期）' };
  }
  return { ok: true, workflow };
}

export interface TransitionCheckInput {
  itemId: string;
  workflowId: string;
  transitionId: string;
}

/** 平台批量校验这些流转现在能不能点：返回 `{ itemId$workflowId$transitionId: { result, message } }` */
export async function checkTransitions(
  list: TransitionCheckInput[],
): Promise<{ ok: boolean; results?: Record<string, { result?: boolean; message?: string }>; error?: string }> {
  if (!list.length) return { ok: true, results: {} };
  const res = await send(CHECK_TRANSITION_URL, 'POST', JSON.stringify({ itemWorkflowTransitionList: list }));
  if (!res.ok || !res.json || typeof res.json !== 'object') return { ok: false, error: errorOf(res) };
  return { ok: true, results: res.json as Record<string, { result?: boolean; message?: string }> };
}

export interface RunTransitionInput {
  itemId: string;
  workflowId: string;
  /** 当前状态 objectId */
  currentState: string;
  /** 流转名，例如「进入处理」 */
  transition: string;
}

/** 执行状态流转：与 AITOP 页面同一个 Parse 云函数，成功后返回事项的新状态 */
export async function runItemTransition(
  input: RunTransitionInput,
): Promise<{ ok: boolean; status?: { objectId?: string; name?: string; type?: string }; error?: string }> {
  const res = await send(TRANSITION_FN_URL, 'POST', JSON.stringify(input));
  if (!res.ok) return { ok: false, error: errorOf(res) };
  const result = (res.json as { result?: { status?: { objectId?: string; name?: string; type?: string } } } | undefined)
    ?.result;
  return { ok: true, status: result?.status };
}

export interface UpdateItemFieldsInput {
  objectId: string;
  /** schema key → 值，日期字段是毫秒时间戳 */
  values: Record<string, number | string>;
}

/** 部分更新事项业务字段：与 AITOP 页面保存同一条 PUT，body 是 values（不是 fields），流转前补「实际开始时间」用 */
export async function updateItemFields(input: UpdateItemFieldsInput): Promise<{ ok: boolean; error?: string }> {
  const res = await send(
    itemUrl(input.objectId),
    'PUT',
    JSON.stringify({ values: { ...input.values, __screen_type: 'view' } }),
  );
  if (!res.ok) return { ok: false, error: errorOf(res) };
  const body = res.json as { code?: number; error?: string; message?: string } | undefined;
  if (typeof body?.code === 'number' && body.code !== 0) {
    return { ok: false, error: body.error ?? body.message ?? `接口返回 code ${body.code}` };
  }
  return { ok: true };
}

/** 读回事项的某个业务字段：网关对不存在的路由会回 200 + HTML，写完必须回读确认真的落库 */
export async function fetchItemValue(
  objectId: string,
  key: string,
): Promise<{ ok: boolean; value?: unknown; error?: string }> {
  const res = await send(itemDetailUrl(objectId), 'GET');
  if (!res.ok || !res.json || typeof res.json !== 'object') return { ok: false, error: errorOf(res) };
  const body = res.json as { item?: { values?: Record<string, unknown> } };
  return { ok: true, value: body.item?.values?.[key] };
}
