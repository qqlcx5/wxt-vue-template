import { browser } from 'wxt/browser';

const SESSION_KEY = 'aitop_session';
const CURRENT_USER_KEY = 'Parse/ANTA/currentUser';

interface FetchMessage {
  type: 'AITOP_FETCH';
  url: string;
  method: string;
  body?: string;
}

function readSession(): { token: string; username?: string; userId?: string } | null {
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as { sessionToken?: string; username?: string; objectId?: string };
    if (!user.sessionToken) return null;
    return { token: user.sessionToken, username: user.username, userId: user.objectId };
  } catch {
    return null;
  }
}

/** 把登录态存进扩展存储：之后即使没有打开 AITOP 标签页，看板也能直接取数 */
function persistSession(): void {
  const session = readSession();
  if (!session) return;
  void browser.storage.local.set({ [SESSION_KEY]: { ...session, savedAt: new Date().toISOString() } });
}

export default defineContentScript({
  matches: ['https://aitop.anta.com/*'],
  runAt: 'document_start',
  main() {
    persistSession();

    browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      const msg = message as FetchMessage;
      if (msg?.type !== 'AITOP_FETCH') return undefined;

      const session = readSession();
      if (!session) {
        sendResponse({ ok: false, status: 0, error: 'AITOP 页面未登录' });
        return undefined;
      }
      persistSession();

      fetch(msg.url, {
        method: msg.method,
        headers: {
          'Content-Type': 'application/json',
          'X-Parse-Application-Id': 'ANTA',
          'X-Parse-Session-Token': session.token,
          'X-PROXIMA-IN-SETTINGS': 'false',
          lang: 'zh-CN',
        },
        body: msg.method === 'GET' ? undefined : msg.body,
        credentials: 'include',
      })
        .then(async (res) => {
          const text = await res.text();
          let json: unknown;
          try {
            json = JSON.parse(text);
          } catch {
            sendResponse({ ok: false, status: res.status, error: `响应不是 JSON（HTTP ${res.status}）` });
            return;
          }
          sendResponse({ ok: res.ok, status: res.status, json });
        })
        .catch((err: unknown) => sendResponse({ ok: false, status: 0, error: String(err) }));
      return true;
    });
  },
});
