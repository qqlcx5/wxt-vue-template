import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetTypography,
  presetWind3,
  transformerDirectives,
  transformerVariantGroup,
} from 'unocss';

// attributify 的 ignore 检查发生在剥离 `:` / `v-bind:` 前缀之前，
// 所以 `:opacity="0.85"` 这类 SVG 绑定属性照样会被抽成工具类，
// 生成 [opacity~="0.85"]{opacity:.0085} 把图形元素变成几乎透明。
// 下面这些名字在项目里只作为 SVG 呈现属性或组件 prop 出现，裸写与绑定写法都要忽略。
const IGNORED_ATTRIBUTES = [
  'placeholder', 'fill', 'fill-opacity', 'opacity', 'stroke', 'stroke-opacity', 'stroke-width',
  'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'font-size', 'font-weight', 'font-family',
  'text-anchor', 'dominant-baseline', 'viewBox', 'preserveAspectRatio', 'points', 'd', 'transform',
  'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'offset',
  'stop-color', 'stop-opacity', 'marker-start', 'marker-end', 'clip-path', 'mask',
  'gradientTransform', 'gradientUnits',
  'size', 'rows', 'align', 'text', 'px', 'accent',
];

export default defineConfig({
  presets: [
    presetWind3(),
    presetAttributify({
      ignoreAttributes: IGNORED_ATTRIBUTES.flatMap((name) => [name, `:${name}`, `v-bind:${name}`]),
    }),
    presetIcons({
      scale: 1.2,
      // 扫描器会把属性边界的文本拼到图标名后面（如 i-lucide-eye-h-7），产生大量假警告；
      // 真实图标都在 @iconify-json/lucide 里，这里关掉噪音。
      warn: false,
      extraProperties: {
        'display': 'inline-block',
        'vertical-align': 'middle',
      },
    }),
    presetTypography(),
  ],
  transformers: [
    transformerDirectives(),
    transformerVariantGroup(),
  ],
  shortcuts: [
    // 基础弹性盒常用类
    ['flex-center', 'flex items-center justify-center'],
    ['flex-between', 'flex items-center justify-between'],
    ['flex-col-center', 'flex flex-col items-center justify-center'],

    // 经典 Apple 风格设计令牌
    ['apple-glass', 'bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl border border-black/[0.08] dark:border-white/10'],
    ['apple-card', 'bg-white dark:bg-zinc-800/90 rounded-2xl border border-black/[0.06] dark:border-white/10 shadow-[0_2px_8px_rgba(0,0,0,0.04)] dark:shadow-none'],
    ['apple-subtle', 'bg-black/[0.04] dark:bg-white/[0.08]'],
    ['apple-segmented', 'inline-flex p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.04] dark:border-white/[0.04]'],
    ['apple-btn', 'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium text-sm transition-all duration-150 active:scale-[0.97] cursor-pointer select-none focus-visible:outline-none'],

    // Qoder 风格设计令牌（AITOP 看板与 qoder 仪表盘保持同一套视觉）
    ['qoder-shell', 'bg-[#f4f5f9] text-slate-900 dark:bg-[#100e24] dark:text-slate-100'],
    ['qoder-panel', 'rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-[#292556] dark:bg-[#151230] dark:shadow-none'],
    ['qoder-card', 'rounded-xl border border-slate-200 bg-white dark:border-[#292556] dark:bg-[#171433]'],
    ['qoder-sub', 'rounded-xl bg-slate-50 dark:bg-[#1d1942]'],
    ['qoder-kpi', 'relative flex flex-col justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-center dark:border-[#292556] dark:bg-[#171433]'],
    ['qoder-muted', 'text-slate-500 dark:text-indigo-200/60'],
    ['qoder-hairline', 'border-slate-100 dark:border-[#25204d]'],
    ['qoder-chip', 'inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold'],
  ],
  theme: {
    fontFamily: {
      sans: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "PingFang SC", "Helvetica Neue", sans-serif',
    },
    colors: {
      apple: {
        blue: {
          DEFAULT: '#007AFF',
          hover: '#0062CC',
          subtle: 'rgba(0, 122, 255, 0.1)',
        },
        green: {
          DEFAULT: '#34C759',
          hover: '#28A745',
          subtle: 'rgba(52, 199, 89, 0.1)',
        },
        red: {
          DEFAULT: '#FF3B30',
          hover: '#D72C21',
          subtle: 'rgba(255, 59, 48, 0.1)',
        },
        orange: {
          DEFAULT: '#FF9500',
          subtle: 'rgba(255, 149, 0, 0.1)',
        },
        purple: {
          DEFAULT: '#AF52DE',
          subtle: 'rgba(175, 82, 222, 0.1)',
        },
        indigo: {
          DEFAULT: '#5856D6',
          subtle: 'rgba(88, 86, 214, 0.1)',
        },
        teal: {
          DEFAULT: '#5AC8FA',
          subtle: 'rgba(90, 200, 250, 0.1)',
        },
        bg: '#F5F5F7',
        canvas: '#FBFBFD',
        card: '#FFFFFF',
      },
    },
  },
});
