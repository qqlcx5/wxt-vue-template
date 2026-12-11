/** 图表配色：与 qoder 仪表盘同一套 indigo / emerald / amber / rose 色板，按主题切换 */
export interface ChartPalette {
  grid: string;
  axis: string;
  line: string;
  ok: string;
  warn: string;
  bad: string;
  planned: string;
  actual: string;
  local: string;
  dot: string;
  series: string[];
}

const DARK: ChartPalette = {
  grid: 'rgba(148,163,184,0.16)',
  axis: '#94a3b8',
  line: '#818cf8',
  ok: '#34d399',
  warn: '#fbbf24',
  bad: '#fb7185',
  planned: '#818cf8',
  actual: '#34d399',
  local: '#fbbf24',
  dot: '#151230',
  series: ['#818cf8', '#34d399', '#fbbf24', '#38bdf8', '#c084fc', '#fb7185', '#94a3b8'],
};

const LIGHT: ChartPalette = {
  grid: 'rgba(15,23,42,0.08)',
  axis: '#64748b',
  line: '#6366f1',
  ok: '#10b981',
  warn: '#f59e0b',
  bad: '#f43f5e',
  planned: '#6366f1',
  actual: '#10b981',
  local: '#f59e0b',
  dot: '#ffffff',
  series: ['#6366f1', '#10b981', '#f59e0b', '#0ea5e9', '#a855f7', '#f43f5e', '#64748b'],
};

export function chartPalette(isDark: boolean): ChartPalette {
  return isDark ? DARK : LIGHT;
}
