import path from 'node:path';
import { toDateKey } from '../../../src/shared/utils/dateUtils.ts';

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const INVALID_FILENAME_CHARS_RE = /[<>:"/\\|?*\x00-\x1F]/g;

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function getServerTodayKey(overrideToday?: unknown): string {
  if (isValidDateString(overrideToday)) {
    return overrideToday;
  }
  return toDateKey(new Date());
}

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLen);
}

export function assertInsideDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const cmpBase =
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase;
  const cmpTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;
  if (cmpTarget !== cmpBase && !cmpTarget.startsWith(cmpBase + path.sep)) {
    throw new Error('Storage path escapes configured data directory');
  }
  return resolvedTarget;
}

export function assertInsideVaultDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const cmpBase =
    process.platform === 'win32' ? resolvedBase.toLowerCase() : resolvedBase;
  const cmpTarget =
    process.platform === 'win32' ? resolvedTarget.toLowerCase() : resolvedTarget;

  if (cmpTarget !== cmpBase && !cmpTarget.startsWith(cmpBase + path.sep)) {
    throw new Error('Vault path escapes configured Music directory');
  }
  return resolvedTarget;
}

export function sanitizeVaultPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('\0') || trimmed.length > 500) {
    return '';
  }
  return /^[a-zA-Z]:[\\/]/.test(trimmed) && process.platform !== 'win32'
    ? trimmed
    : path.normalize(trimmed);
}

export function toSafeMarkdownBaseName(raw: string): string {
  return raw
    .trim()
    .replace(INVALID_FILENAME_CHARS_RE, ' ')
    .replace(/\.md$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 120);
}
