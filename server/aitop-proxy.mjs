// AITOP 本地代理（兜底数据源）。
// 扩展页面优先走「已登录 AITOP 标签页内重放页面搜索请求」；
// 当页面接口不可用时，退回到这里：经 aitop-bridge 调 MCP，带磁盘缓存与 get_item 限流队列。
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BRIDGE = resolve(ROOT, '.agents/mcp/aitop-bridge.mjs');
const CACHE_DIR = resolve(ROOT, '.cache');
const CACHE_FILE = resolve(CACHE_DIR, 'aitop-items.json');

const PORT = Number(process.env.AITOP_PROXY_PORT ?? 8787);
const HOST = '127.0.0.1';
const WORKSPACE_KEY = process.env.AITOP_WORKSPACE ?? 'application-148';
const JOB_NUM = process.env.AITOP_JOB_NUM ?? 'W2025051497';
const GET_ITEM_MIN_GAP_MS = 5200; // 平台限流：同一操作人 5 秒 1 次
const SEARCH_PAGE_SIZE = 200;
const SYNC_LIMIT = Number(process.env.AITOP_SYNC_LIMIT ?? 0); // 0 = 不限；用于首次试跑

const PREFIX = 'post_apps_api_v1_tenant_apps_anta_team_plugin_open_environments_production_webtriggers_';
const TOOL = {
  search: PREFIX + 'search_item',
  getItem: PREFIX + 'get_item',
  confirmWorkspace: PREFIX + 'confirm_workspace',
};

// 标签块：与用户给的两条看板 URL 的 iql 一致
const BLOCKS = [
  { id: 'repair', label: '我修的缺陷', role: 'repair', iql: `'修复人' in ["${JOB_NUM}"]` },
  {
    id: 'owner',
    label: '我负责的事项',
    role: 'owner',
    iql: `('开发负责人' in ["${JOB_NUM}"]) or ('事务负责人' in ["${JOB_NUM}"])`,
  },
];

// ---------- MCP 会话 ----------
let child = null;
let buf = '';
let nextId = 1;
const pending = new Map();
let ready = null;

function ensureSession() {
  if (ready) return ready;
  ready = new Promise((resolveReady, rejectReady) => {
    child = spawn('node', [BRIDGE], { stdio: ['pipe', 'pipe', 'inherit'] });
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString();
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        const w = pending.get(msg.id);
        if (w) {
          pending.delete(msg.id);
          w(msg);
        }
      }
    });
    child.on('exit', (code) => {
      ready = null;
      child = null;
      for (const w of pending.values()) w({ error: { message: `bridge exited: ${code}` } });
      pending.clear();
    });
    const send = (method, params) =>
      new Promise((res) => {
        const id = nextId++;
        pending.set(id, res);
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
    (async () => {
      await send('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'aitop-proxy', version: '1' },
      });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      resolveReady(send);
    })().catch(rejectReady);
  });
  return ready;
}

let lastGetItemAt = 0;
let queueTail = Promise.resolve();

// 串行队列：search 不限流，get_item 强制最小间隔
function enqueue(kind, fn) {
  const run = queueTail.then(async () => {
    if (kind === 'getItem') {
      const wait = GET_ITEM_MIN_GAP_MS - (Date.now() - lastGetItemAt);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    const out = await fn();
    if (kind === 'getItem') lastGetItemAt = Date.now();
    return out;
  });
  queueTail = run.catch(() => {});
  return run;
}

async function callTool(name, args) {
  const send = await ensureSession();
  const res = await send('tools/call', { name, arguments: args });
  if (res?.error) return { ok: false, error: res.error.message ?? String(res.error) };
  const text = (res?.result?.content ?? []).map((c) => c.text ?? '').join('\n');
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'non-json tool payload' };
  }
  return { ok: true, json };
}

const searchItem = (iql, from) =>
  enqueue('search', async () => {
    const r = await callTool(TOOL.search, { workspaceKey: WORKSPACE_KEY, iql, size: SEARCH_PAGE_SIZE, from });
    if (!r.ok) return r;
    const data = r.json?.data;
    if (!Array.isArray(data)) return { ok: false, error: r.json?.data?.message ?? r.json?.message ?? 'search failed' };
    return { ok: true, rows: data };
  });

const getItem = (objectId) =>
  enqueue('getItem', async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await callTool(TOOL.getItem, { itemObjectId: objectId });
      if (!r.ok) return r;
      const data = r.json?.data;
      if (data?.values) return { ok: true, item: data };
      const code = data?.errorCode;
      if (code === 'TOO_MANY_REQUESTS') {
        await new Promise((res) => setTimeout(res, GET_ITEM_MIN_GAP_MS));
        continue;
      }
      return { ok: false, error: data?.message ?? 'get_item failed' };
    }
    return { ok: false, error: 'rate limited' };
  });

// ---------- 归一化 ----------
const day = (ms) => (typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString().slice(0, 10) : undefined);
const firstLabel = (v) => {
  if (Array.isArray(v)) {
    const x = v[0];
    if (x == null) return undefined;
    return typeof x === 'object' ? (x.label ?? x.name ?? x.value) : String(x);
  }
  return typeof v === 'string' ? v : undefined;
};

function normalize(row, values, role) {
  const v = values ?? {};
  const records = Array.isArray(v.manHours?.records) ? v.manHours.records : [];
  return {
    objectId: row.objectId,
    key: row.key,
    name: row.name,
    itemType: row.itemType?.name ?? '未知',
    status: row.status?.name ?? '未知',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    role,
    planHours: typeof v.PlanTime === 'number' ? v.PlanTime : undefined,
    doneHours: typeof v.Completion_time === 'number' ? v.Completion_time : undefined,
    aiHours: typeof v.AiEstimatedHours === 'number' ? v.AiEstimatedHours : undefined,
    workloadDays: typeof v.Workload_estimation === 'number' ? v.Workload_estimation : undefined,
    planStart: day(v.PlanStartTime),
    planEnd: day(v.Planned_completion_time ?? v.PlanFinishTime),
    actualStart: day(v.Actual_start_time),
    actualEnd: day(v.Actual_end_time),
    severity: firstLabel(v.Orderofeverity),
    defectType: firstLabel(v.Defect_type),
    version: firstLabel(v.CustomVersion ?? v.version),
    manHours: records
      .filter((r) => r && typeof r.workDate === 'string')
      .map((r) => ({ workDate: r.workDate, hours: Number(r.hours) || 0 })),
    syncedAt: values ? new Date().toISOString() : undefined,
  };
}

// ---------- 缓存 ----------
function loadCache() {
  try {
    if (existsSync(CACHE_FILE)) return JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
  } catch {
    /* 缓存损坏时按空处理 */
  }
  return { items: {}, lastSyncAt: null };
}

function saveCache(cache) {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify(cache));
}

let cache = loadCache();

// ---------- 同步 ----------
export const sync = { running: false, phase: 'idle', total: 0, done: 0, failed: 0, startedAt: null, lastError: null };

export async function runSync() {
  if (sync.running) return;
  sync.running = true;
  sync.phase = 'search';
  sync.startedAt = new Date().toISOString();
  sync.done = 0;
  sync.failed = 0;
  sync.lastError = null;

  try {
    await callTool(TOOL.confirmWorkspace, { workspaceKey: WORKSPACE_KEY });

    const seen = new Map();
    for (const block of BLOCKS) {
      for (let from = 0; ; from += SEARCH_PAGE_SIZE) {
        const r = await searchItem(block.iql, from);
        if (!r.ok) throw new Error(`search ${block.id}: ${r.error}`);
        for (const row of r.rows) {
          const prev = seen.get(row.objectId);
          seen.set(row.objectId, { row, role: prev ? 'both' : block.role });
        }
        if (r.rows.length < SEARCH_PAGE_SIZE) break;
      }
    }

    const stale = [];
    for (const { row, role } of seen.values()) {
      const cached = cache.items[row.objectId];
      const fresh = cached && cached.updatedAt === row.updatedAt && cached.syncedAt;
      cache.items[row.objectId] = {
        ...(fresh ? cached : normalize(row, null, role)),
        role,
        updatedAt: row.updatedAt,
      };
      if (!fresh) stale.push({ row, role });
    }
    stale.sort((a, b) => (b.row.updatedAt ?? '').localeCompare(a.row.updatedAt ?? ''));

    sync.phase = 'detail';
    sync.total = stale.length;
    const todo = SYNC_LIMIT > 0 ? stale.slice(0, SYNC_LIMIT) : stale;
    for (const { row, role } of todo) {
      const r = await getItem(row.objectId);
      if (r.ok) {
        cache.items[row.objectId] = normalize(row, r.item.values, role);
      } else {
        sync.failed++;
        sync.lastError = r.error;
      }
      sync.done++;
      if (sync.done % 10 === 0) saveCache(cache);
    }

    cache.lastSyncAt = new Date().toISOString();
    saveCache(cache);
    sync.phase = 'idle';
  } catch (err) {
    sync.phase = 'error';
    sync.lastError = err?.message ?? String(err);
  } finally {
    sync.running = false;
    saveCache(cache);
  }
}

// ---------- HTTP ----------
const json = (res, code, body) => {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  const url = new URL(req.url, `http://${HOST}:${PORT}`);

  if (url.pathname === '/api/health') {
    return json(res, 200, { ok: true, workspace: WORKSPACE_KEY, jobNum: JOB_NUM, cacheFile: CACHE_FILE });
  }
  if (url.pathname === '/api/board') {
    const items = Object.values(cache.items);
    return json(res, 200, { blocks: BLOCKS, items, lastSyncAt: cache.lastSyncAt, sync });
  }
  if (url.pathname === '/api/sync') {
    if (req.method === 'POST') {
      runSync();
      return json(res, 202, { started: true, sync });
    }
    return json(res, 200, { sync, lastSyncAt: cache.lastSyncAt });
  }
  if (url.pathname === '/api/manhours') {
    // 页面搜索接口不返回工时登记明细，这里按需补齐（get_item 走限流队列）
    const ids = (url.searchParams.get('ids') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    const manHours = {};
    for (const id of ids) {
      const cached = cache.items[id];
      if (cached?.manHours?.length) {
        manHours[id] = cached.manHours;
        continue;
      }
      const r = await getItem(id);
      if (!r.ok) continue;
      const records = Array.isArray(r.item.values?.manHours?.records) ? r.item.values.manHours.records : [];
      const hours = records
        .filter((x) => x && typeof x.workDate === 'string')
        .map((x) => ({ workDate: x.workDate, hours: Number(x.hours) || 0 }));
      cache.items[id] = { ...(cached ?? { objectId: id }), manHours: hours };
      manHours[id] = hours;
    }
    saveCache(cache);
    return json(res, 200, { manHours });
  }
  return json(res, 404, { error: 'not found' });
}).listen(PORT, HOST, () => {
  console.log(`[aitop-proxy] http://${HOST}:${PORT}  workspace=${WORKSPACE_KEY} job=${JOB_NUM}`);
  console.log(`[aitop-proxy] cache=${CACHE_FILE} items=${Object.keys(cache.items).length}`);
});
