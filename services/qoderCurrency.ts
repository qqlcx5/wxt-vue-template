import type { DisplayCurrency } from '@/types/qoder';

export const USD_PER_CREDIT = 0.0132;
export const CNY_PER_USD = 7.25;

/** credits → 显示单位 的换算系数 */
export function creditsFactor(currency: DisplayCurrency): number {
  if (currency === 'usd') return USD_PER_CREDIT;
  if (currency === 'cny') return USD_PER_CREDIT * CNY_PER_USD;
  return 1;
}

/** 把 credits 换算成当前显示单位的数值 */
export function toUnit(credits: number, currency: DisplayCurrency): number {
  if (!Number.isFinite(credits)) return 0;
  return credits * creditsFactor(currency);
}

/** 单位符号：credits 后缀，货币前缀 */
export function unitSymbol(currency: DisplayCurrency): string {
  if (currency === 'usd') return '$';
  if (currency === 'cny') return '¥';
  return 'cr';
}

/** 单位全称，用于表头/图例 */
export function unitName(currency: DisplayCurrency): string {
  if (currency === 'usd') return 'USD';
  if (currency === 'cny') return 'CNY';
  return 'Credits';
}

function trimZero(text: string): string {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}

/** 坐标轴/柱标签用的紧凑数字（已换算，不带单位符号） */
export function formatAxis(credits: number, currency: DisplayCurrency): string {
  const v = toUnit(credits, currency);
  const abs = Math.abs(v);
  if (abs === 0) return '0';
  if (abs >= 100) return String(Math.round(v));
  if (abs >= 1) return trimZero(v.toFixed(1));
  return trimZero(v.toFixed(2));
}

/** 带单位符号的完整金额文本；decimals 缺省时按量级自动取位 */
export function formatCredits(credits: number, currency: DisplayCurrency, decimals?: number): string {
  const v = toUnit(credits, currency);
  let text: string;
  if (decimals !== undefined) {
    text = v.toFixed(decimals);
  } else if (currency === 'credits') {
    text = Math.abs(v) >= 10 ? String(Math.round(v)) : v.toFixed(1);
  } else {
    text = Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
  }
  return currency === 'credits' ? `${text} cr` : `${unitSymbol(currency)}${text}`;
}

/** 每单位能买到多少 token（tok/cr → tok/$、tok/¥） */
export function formatTokensPerUnit(tokensPerCredit: number, currency: DisplayCurrency, formatTokens: (v: number) => string): string {
  const perUnit = tokensPerCredit / creditsFactor(currency);
  return `${formatTokens(perUnit)} tok/${unitSymbol(currency)}`;
}
