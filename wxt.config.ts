import { defineConfig } from 'wxt';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const chromeProfileDir = resolve(projectRoot, '.wxt/chrome-data');
mkdirSync(chromeProfileDir, { recursive: true });

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-vue', '@wxt-dev/unocss'],
  unocss: {
    excludeEntrypoints: ['background'],
  },
  manifest: {
    name: 'Qoder 用量统计助手',
    short_name: 'Qoder用量',
    version: '1.0.0',
    description: '实时监控 Qoder 算力消耗、团队共享池水位、燃烧率预测、53周热力图与每日模型成本分析的企业级看板扩展',
    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },
    permissions: [
      'storage',
      'sidePanel',
      'contextMenus',
      'alarms',
      'cookies',
    ],
    host_permissions: ['https://qoder.com/*'],
    commands: {
      _execute_action: {
        suggested_key: {
          default: 'Ctrl+Shift+Y',
          mac: 'Command+Shift+Y',
        },
        description: '打开 Qoder 用量统计弹窗',
      },
      'open-sidepanel': {
        suggested_key: {
          default: 'Ctrl+Shift+S',
          mac: 'Command+Shift+S',
        },
        description: '在侧边栏打开 Qoder 用量看板',
      },
    },
  },
  webExt: {
    keepProfileChanges: true,
    chromiumProfile: chromeProfileDir,
    openDevtools: true
  },
});
