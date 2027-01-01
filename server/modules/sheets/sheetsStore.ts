import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type {
  SheetAccountLocation,
  SheetConfiguration,
  SheetGoalSplit,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetSavingsGoal,
  SheetsStore,
} from '../../../src/shared/types/index.ts';
import {
  MOVEMENT_TYPE_LABELS,
  computeGoalSplitAmounts,
  computeSheetsDerivedState,
  formatMonthLabel,
  getCurrentMonthKey,
  normalizeMonthKey,
  roundEur,
  roundPercentage,
} from '../../../src/modules/sheets/sheetsEngine.ts';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const VALID_TYPES: ReadonlySet<SheetMovementType> = new Set([
  'income',
  'expense',
  'transfer',
  'reserve',
]);

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function escapeSpreadsheetFormulaCell(text: string): string {
  if (!text) return '';
  const trimmed = text.replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function normalizeToken(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function assertInsideDir(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error('Storage path escapes configured data directory');
  }
  return resolvedTarget;
}

export function createDefaultSheetsStore(): SheetsStore {
  const now = new Date().toISOString();
  return {
    version: 1,
    configuration: {
      startMonth: getCurrentMonthKey(),
      currency: 'EUR',
      extraFutureMonths: 0,
      lowBalanceThresholdEur: 0,
    },
    locations: [
      {
        id: 'loc-mbway',
        name: 'MB Way',
        initialBalanceEur: 0,
        archived: false,
        order: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'loc-cash',
        name: 'Cash',
        initialBalanceEur: 0,
        archived: false,
        order: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    goals: [
      {
        id: 'goal-free',
        name: 'Free',
        initialBalanceEur: 0,
        targetEur: null,
        isDefaultFree: true,
        archived: false,
        order: 0,
        createdAt: now,
        updatedAt: now,
      },
    ],
    movements: [],
    recurringRules: [],
    dismissedRecurringKeys: [],
    updatedAt: now,
  };
}

export function sanitizeSheetsStore(raw: unknown): SheetsStore {
  const fallback = createDefaultSheetsStore();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;
  const now = new Date().toISOString();

  const rawConfig =
    obj.configuration && typeof obj.configuration === 'object' && !Array.isArray(obj.configuration)
      ? (obj.configuration as Record<string, unknown>)
      : {};
  const configuration: SheetConfiguration = {
    startMonth: normalizeMonthKey(String(rawConfig.startMonth ?? '')) ?? fallback.configuration.startMonth,
    currency: 'EUR',
    extraFutureMonths: Number.isFinite(Number(rawConfig.extraFutureMonths))
      ? Math.max(0, Math.min(36, Math.round(Number(rawConfig.extraFutureMonths))))
      : 0,
    lowBalanceThresholdEur: Number.isFinite(Number(rawConfig.lowBalanceThresholdEur))
      ? Math.max(0, Math.min(1_000_000, roundEur(Number(rawConfig.lowBalanceThresholdEur))))
      : 0,
  };

  const locations: SheetAccountLocation[] = Array.isArray(obj.locations)
    ? obj.locations
        .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object' && !Array.isArray(l)))
        .slice(0, 100)
        .map((l, idx) => ({
          id: cleanText(l.id, 80) || `loc-${crypto.randomUUID()}`,
          name: cleanText(l.name, 80) || `Account ${idx + 1}`,
          initialBalanceEur: Number.isFinite(Number(l.initialBalanceEur))
            ? roundEur(Number(l.initialBalanceEur))
            : 0,
          archived: Boolean(l.archived),
          order: Number.isFinite(Number(l.order)) ? Number(l.order) : idx,
          createdAt: typeof l.createdAt === 'string' && l.createdAt ? l.createdAt : now,
          updatedAt: typeof l.updatedAt === 'string' && l.updatedAt ? l.updatedAt : now,
        }))
    : fallback.locations;

  const safeLocations = locations.length > 0 ? locations : fallback.locations;

  const goalsRaw: SheetSavingsGoal[] = Array.isArray(obj.goals)
    ? obj.goals
        .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object' && !Array.isArray(g)))
        .slice(0, 150)
        .map((g, idx) => {
          const targetNum =
            g.targetEur === null || g.targetEur === undefined || g.targetEur === ''
              ? null
              : Number(g.targetEur);
          return {
            id: cleanText(g.id, 80) || `goal-${crypto.randomUUID()}`,
            name: cleanText(g.name, 80) || `Goal ${idx + 1}`,
            initialBalanceEur: Number.isFinite(Number(g.initialBalanceEur))
              ? roundEur(Number(g.initialBalanceEur))
              : 0,
            targetEur:
              targetNum !== null && Number.isFinite(targetNum) && targetNum > 0
                ? roundEur(targetNum)
                : null,
            isDefaultFree: Boolean(g.isDefaultFree),
            archived: Boolean(g.archived),
            order: Number.isFinite(Number(g.order)) ? Number(g.order) : idx,
            createdAt: typeof g.createdAt === 'string' && g.createdAt ? g.createdAt : now,
            updatedAt: typeof g.updatedAt === 'string' && g.updatedAt ? g.updatedAt : now,
          };
        })
    : fallback.goals;

  const safeGoals = goalsRaw.length > 0 ? [...goalsRaw] : [...fallback.goals];
  if (!safeGoals.some((g) => g.isDefaultFree)) {
    const existingFree = safeGoals.find((g) => normalizeToken(g.name) === 'free' || normalizeToken(g.name) === 'livre');
    if (existingFree) {
      existingFree.isDefaultFree = true;
      existingFree.archived = false;
    } else {
      safeGoals.unshift({ ...fallback.goals[0] });
    }
  }

  const freeGoalId = safeGoals.find((g) => g.isDefaultFree)?.id ?? safeGoals[0].id;
  const locationIds = new Set(safeLocations.map((l) => l.id));
  const goalIds = new Set(safeGoals.map((g) => g.id));

  const sanitizeSplits = (
    rawSplits: unknown,
    amountEur: number
  ): SheetGoalSplit[] | undefined => {
    if (!Array.isArray(rawSplits) || rawSplits.length === 0) return undefined;
    const merged = new Map<string, { percentage: number; amountEur: number; hasAllExact: boolean }>();
    for (const item of rawSplits) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const gid = cleanText(rec.goalId, 80);
      if (!gid || !goalIds.has(gid)) continue;
      const pct = roundPercentage(Math.max(0, Math.min(100, Number(rec.percentage) || 0)));
      const rawAmt = Number(rec.amountEur);
      const hasExact =
        rec.amountEur !== undefined &&
        rec.amountEur !== null &&
        Number.isFinite(rawAmt) &&
        rawAmt >= 0;
      if (pct <= 0 && (!hasExact || rawAmt <= 0)) continue;
      const prev = merged.get(gid);
      if (prev) {
        merged.set(gid, {
          percentage: roundPercentage(prev.percentage + pct),
          amountEur: roundEur(prev.amountEur + (hasExact ? rawAmt : 0)),
          hasAllExact: prev.hasAllExact && hasExact,
        });
      } else {
        merged.set(gid, {
          percentage: pct,
          amountEur: hasExact ? roundEur(rawAmt) : 0,
          hasAllExact: hasExact,
        });
      }
    }
    if (merged.size === 0) return undefined;
    const list = Array.from(merged.entries()).map(([goalId, v]) => ({
      goalId,
      percentage: v.percentage,
      ...(v.hasAllExact ? { amountEur: v.amountEur } : {}),
    }));
    const computed = computeGoalSplitAmounts(amountEur, list, freeGoalId);
    return computed.length > 0 ? computed : undefined;
  };

  const movements: SheetMovement[] = Array.isArray(obj.movements)
    ? obj.movements
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object' && !Array.isArray(m)))
        .slice(0, 25_000)
        .map((m) => {
          const type: SheetMovementType = VALID_TYPES.has(m.type as SheetMovementType)
            ? (m.type as SheetMovementType)
            : 'expense';
          const rawAmount = Number(m.amountEur);
          const amountEur = Number.isFinite(rawAmount) ? Math.max(0, roundEur(Math.abs(rawAmount))) : 0;
          const locId = typeof m.locationId === 'string' && locationIds.has(m.locationId)
            ? m.locationId
            : cleanText(m.locationId, 80);
          const toLocId = typeof m.toLocationId === 'string' && locationIds.has(m.toLocationId)
            ? m.toLocationId
            : cleanText(m.toLocationId, 80);
          const gId = typeof m.goalId === 'string' && goalIds.has(m.goalId)
            ? m.goalId
            : freeGoalId;
          const toGId = typeof m.toGoalId === 'string' && goalIds.has(m.toGoalId)
            ? m.toGoalId
            : cleanText(m.toGoalId, 80);
          const goalSplits = type === 'income' ? sanitizeSplits(m.goalSplits, amountEur) : undefined;

          return {
            id: cleanText(m.id, 80) || `mov-${crypto.randomUUID()}`,
            date: typeof m.date === 'string' && DATE_RE.test(m.date) ? m.date : '',
            type,
            description: cleanText(m.description, 220),
            amountEur,
            locationId: locId,
            ...(toLocId ? { toLocationId: toLocId } : {}),
            goalId: gId,
            ...(toGId ? { toGoalId: toGId } : {}),
            ...(goalSplits ? { goalSplits } : {}),
            ...(typeof m.recurringRuleId === 'string' && m.recurringRuleId
              ? { recurringRuleId: cleanText(m.recurringRuleId, 80) }
              : {}),
            ...(typeof m.recurringMonth === 'string' && MONTH_RE.test(m.recurringMonth)
              ? { recurringMonth: m.recurringMonth }
              : {}),
            createdAt: typeof m.createdAt === 'string' && m.createdAt ? m.createdAt : now,
            updatedAt: typeof m.updatedAt === 'string' && m.updatedAt ? m.updatedAt : now,
          };
        })
    : [];

  const recurringRules: SheetRecurringRule[] = Array.isArray(obj.recurringRules)
    ? obj.recurringRules
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object' && !Array.isArray(r)))
        .slice(0, 500)
        .map((r) => {
          const type: SheetMovementType = VALID_TYPES.has(r.type as SheetMovementType)
            ? (r.type as SheetMovementType)
            : 'expense';
          const amountEur = Number.isFinite(Number(r.amountEur))
            ? Math.max(0, roundEur(Math.abs(Number(r.amountEur))))
            : 0;
          const dayOfMonth = Number.isFinite(Number(r.dayOfMonth))
            ? Math.max(1, Math.min(28, Math.round(Number(r.dayOfMonth))))
            : 1;
          const startMonth =
            normalizeMonthKey(String(r.startMonth ?? '')) ?? configuration.startMonth;
          const endMonth = normalizeMonthKey(String(r.endMonth ?? '')) ?? undefined;
          const goalSplitStrategy =
            type === 'income' && r.goalSplitStrategy === 'even_exclude_free'
              ? ('even_exclude_free' as const)
              : undefined;
          const goalSplits =
            type === 'income' && !goalSplitStrategy
              ? sanitizeSplits(r.goalSplits, amountEur)
              : undefined;

          return {
            id: cleanText(r.id, 80) || `rec-${crypto.randomUUID()}`,
            active: typeof r.active === 'boolean' ? r.active : true,
            dayOfMonth,
            type,
            description: cleanText(r.description, 220) || 'Monthly recurring entry',
            amountEur,
            locationId: cleanText(r.locationId, 80) || safeLocations[0].id,
            ...(cleanText(r.toLocationId, 80)
              ? { toLocationId: cleanText(r.toLocationId, 80) }
              : {}),
            goalId:
              typeof r.goalId === 'string' && goalIds.has(r.goalId)
                ? r.goalId
                : freeGoalId,
            ...(cleanText(r.toGoalId, 80) ? { toGoalId: cleanText(r.toGoalId, 80) } : {}),
            ...(goalSplits ? { goalSplits } : {}),
            ...(goalSplitStrategy ? { goalSplitStrategy } : {}),
            startMonth,
            ...(endMonth ? { endMonth } : {}),
            createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : now,
            updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : now,
          };
        })
    : [];

  const dismissedRecurringKeys = Array.isArray(obj.dismissedRecurringKeys)
    ? obj.dismissedRecurringKeys
        .filter((k): k is string => typeof k === 'string' && k.includes('::'))
        .slice(0, 5000)
    : [];

  return {
    version: 1,
    configuration,
    locations: safeLocations,
    goals: safeGoals,
    movements,
    recurringRules,
    dismissedRecurringKeys,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : now,
  };
}

export class LocalSheetsStore {
  private readonly dataDir: string;
  private readonly filePath: string;
  private readonly tmpPath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(customDataDir?: string) {
    const baseDir = customDataDir
      ? path.resolve(customDataDir)
      : process.env.DATA_DIR
        ? path.resolve(process.env.DATA_DIR)
        : path.resolve(process.cwd(), 'data');
    this.dataDir = baseDir;
    this.filePath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'sheets-store.json'));
    this.tmpPath = assertInsideDir(this.dataDir, path.join(this.dataDir, 'sheets-store.json.tmp'));
  }

  getDataFilePath(): string {
    return this.filePath;
  }

  async ensureInitialized(): Promise<SheetsStore> {
    await fs.mkdir(this.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      return sanitizeSheetsStore(JSON.parse(raw));
    } catch {
      const empty = createDefaultSheetsStore();
      await this.persist(empty);
      return empty;
    }
  }

  async read(): Promise<SheetsStore> {
    return this.ensureInitialized();
  }

  async mutate<T>(
    mutator: (
      current: SheetsStore
    ) => Promise<{ store: SheetsStore; result: T }> | { store: SheetsStore; result: T }
  ): Promise<T> {
    let outcome!: T;
    const next = this.writeQueue.then(async () => {
      const current = await this.ensureInitialized();
      const { store, result } = await mutator(current);
      store.updatedAt = new Date().toISOString();
      await this.persist(store);
      outcome = result;
    });
    this.writeQueue = next.catch(() => {});
    await next;
    return outcome;
  }

  async replaceStore(rawStore: unknown): Promise<SheetsStore> {
    return this.mutate(() => {
      const sanitized = sanitizeSheetsStore(rawStore);
      return { store: sanitized, result: sanitized };
    });
  }

  private async persist(store: SheetsStore): Promise<void> {
    await fs.mkdir(this.dataDir, { recursive: true });
    const serialized = JSON.stringify(store, null, 2);
    await fs.writeFile(this.tmpPath, serialized, 'utf-8');
    await fs.rename(this.tmpPath, this.filePath);
  }
}

// ---------------------------------------------------------------------------
// Google Sheets / Excel (.xlsx) / CSV / JSON Import & Export
// ---------------------------------------------------------------------------

function mapImportedAccountName(rawName: string): string {
  const clean = rawName.trim();
  const tok = normalizeToken(clean);
  if (!tok) return '';
  if (tok === 'casa' || tok === 'cash' || tok === 'dinheiro em casa' || tok === 'dinheiro') {
    return 'Cash';
  }
  if (tok === 'mb way' || tok === 'mbway') {
    return 'MB Way';
  }
  return clean.slice(0, 80);
}

function mapImportedGoalName(rawName: string): string {
  const clean = rawName.trim();
  const tok = normalizeToken(clean);
  if (!tok || tok === 'livre' || tok === 'free' || tok === 'unallocated' || tok === 'vazio') {
    return 'Free';
  }
  return clean.slice(0, 80);
}

function isPlaceholderGoalName(name: string): boolean {
  return /^(objetivo|goal)\s*\d+$/i.test(name.trim());
}

function mapImportedMovementType(rawType: unknown): SheetMovementType | null {
  const tok = normalizeToken(rawType);
  if (!tok) return null;
  if (
    tok === 'ganho' ||
    tok === 'ganhos' ||
    tok === 'income' ||
    tok === 'entrada' ||
    tok === 'receita'
  ) {
    return 'income';
  }
  if (
    tok === 'gasto' ||
    tok === 'gastos' ||
    tok === 'expense' ||
    tok === 'expenses' ||
    tok === 'despesa' ||
    tok === 'saida'
  ) {
    return 'expense';
  }
  if (tok === 'transferencia' || tok === 'transfer' || tok === 'transf') {
    return 'transfer';
  }
  if (
    tok === 'reserva' ||
    tok === 'reserve' ||
    tok === 'allocation' ||
    tok === 'alocacao' ||
    tok === 'poupanca'
  ) {
    return 'reserve';
  }
  return null;
}

function parseExcelOrTextDate(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear();
    const m = String(raw.getUTCMonth() + 1).padStart(2, '0');
    const d = String(raw.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 90000) {
    // Excel serial date (epoch 1899-12-30)
    const ms = Math.round((raw - 25569) * 86400 * 1000);
    const dt = new Date(ms);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';

  // ISO YYYY-MM-DD (or YYYY-MM-DDTHH:...)
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const ptMatch = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (ptMatch) {
    const d = ptMatch[1].padStart(2, '0');
    const m = ptMatch[2].padStart(2, '0');
    const y = ptMatch[3];
    return `${y}-${m}-${d}`;
  }

  // MM/YYYY or YYYY-MM -> 1st of month
  const ymMatch = s.match(/^(\d{4})-(\d{1,2})$/);
  if (ymMatch) {
    return `${ymMatch[1]}-${ymMatch[2].padStart(2, '0')}-01`;
  }
  const myMatch = s.match(/^(\d{1,2})[/\-.](\d{4})$/);
  if (myMatch) {
    return `${myMatch[2]}-${myMatch[1].padStart(2, '0')}-01`;
  }

  return '';
}

function parseEuroAmount(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? roundEur(raw) : null;
  }
  if (typeof raw !== 'string') return null;
  let cleaned = raw.replace(/[€\s\u00a0]/g, '').trim();
  if (!cleaned) return null;

  // Handle European formatting like 1.234,56 vs 1234.56
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(',', '.');
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? roundEur(num) : null;
}

function extractExcelCellValue(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && !(val instanceof Date)) {
    const rec = val as unknown as Record<string, unknown>;
    if ('result' in rec && rec.result !== undefined) {
      return rec.result;
    }
    if ('richText' in rec && Array.isArray(rec.richText)) {
      return rec.richText
        .map((r) => (r && typeof r === 'object' ? String((r as Record<string, unknown>).text ?? '') : ''))
        .join('');
    }
    if ('text' in rec && typeof rec.text === 'string') {
      return rec.text;
    }
    if ('error' in rec) {
      return '';
    }
  }
  return val;
}

function parseDelimitedTextRows(text: string): string[][] {
  const cleanTextInput = text.replace(/^\uFEFF/, '');
  const firstLine = cleanTextInput.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const delimiter = tabCount >= semiCount && tabCount >= commaCount && tabCount > 0
    ? '\t'
    : semiCount > commaCount
      ? ';'
      : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanTextInput.length; i++) {
    const ch = cleanTextInput[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanTextInput[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r') {
        // skip
      } else if (ch === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

export interface ParsedFinanceImport {
  detectedFormat: 'json-template' | 'tempo-sheets-json' | 'xlsx' | 'csv';
  startMonth?: string;
  locations: Array<{ name: string; initialBalanceEur: number }>;
  goals: Array<{ name: string; initialBalanceEur: number; targetEur: number | null; isDefaultFree: boolean }>;
  movements: Array<{
    date: string;
    type: SheetMovementType;
    description: string;
    amountEur: number;
    locationName: string;
    toLocationName?: string;
    goalName: string;
    toGoalName?: string;
  }>;
  recurringRules: SheetRecurringRule[];
  warnings: string[];
}

function movementFingerprint(m: {
  date: string;
  type: SheetMovementType;
  amountEur: number;
  description: string;
  locationName: string;
  toLocationName?: string;
  goalName: string;
  toGoalName?: string;
}): string {
  return [
    m.date,
    m.type,
    roundEur(m.amountEur).toFixed(2),
    normalizeToken(m.description),
    normalizeToken(m.locationName),
    normalizeToken(m.toLocationName ?? ''),
    normalizeToken(m.goalName || 'Free'),
    normalizeToken(m.toGoalName ?? ''),
  ].join('|');
}

function extractMovementsFromMatrix(
  rows: unknown[][],
  warnings: string[]
): ParsedFinanceImport['movements'] {
  if (rows.length === 0) return [];

  let headerIdx = -1;
  let colMap: Record<string, number> = {};

  for (let r = 0; r < Math.min(20, rows.length); r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const found: Record<string, number> = {};
    row.forEach((rawCell, cIdx) => {
      const tok = normalizeToken(rawCell);
      if (!tok) return;
      if (tok === 'data' || tok === 'date') found.date = cIdx;
      else if (tok === 'tipo' || tok === 'type') found.type = cIdx;
      else if (tok.startsWith('descric') || tok === 'description' || tok === 'memo') found.description = cIdx;
      else if (tok.startsWith('valor') || tok.startsWith('amount')) found.amount = cIdx;
      else if (tok === 'local' || tok === 'account' || tok === 'from account' || tok === 'conta') found.location = cIdx;
      else if (tok.startsWith('para o local') || tok === 'to account' || tok === 'to location') found.toLocation = cIdx;
      else if (tok.startsWith('objetivo (') || tok === 'objetivo' || tok === 'goal' || tok === 'from goal') found.goal = cIdx;
      else if (tok.startsWith('para o objetivo') || tok === 'to goal') found.toGoal = cIdx;
    });

    if (found.date !== undefined && (found.type !== undefined || found.amount !== undefined)) {
      headerIdx = r;
      colMap = found;
      break;
    }
  }

  if (headerIdx === -1) return [];

  const movements: ParsedFinanceImport['movements'] = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const rawDate = colMap.date !== undefined ? row[colMap.date] : '';
    const rawType = colMap.type !== undefined ? row[colMap.type] : '';
    const rawDesc = colMap.description !== undefined ? row[colMap.description] : '';
    const rawAmt = colMap.amount !== undefined ? row[colMap.amount] : '';
    const rawLoc = colMap.location !== undefined ? row[colMap.location] : '';
    const rawToLoc = colMap.toLocation !== undefined ? row[colMap.toLocation] : '';
    const rawGoal = colMap.goal !== undefined ? row[colMap.goal] : '';
    const rawToGoal = colMap.toGoal !== undefined ? row[colMap.toGoal] : '';

    const isBlankRow =
      !String(rawDate ?? '').trim() &&
      !String(rawType ?? '').trim() &&
      !String(rawDesc ?? '').trim() &&
      !String(rawAmt ?? '').trim();
    if (isBlankRow) continue;

    const parsedDate = parseExcelOrTextDate(rawDate);
    const parsedType = mapImportedMovementType(rawType);
    const parsedAmount = parseEuroAmount(rawAmt);

    if (!parsedType && parsedAmount === null && !parsedDate) continue;
    if (!parsedType) {
      warnings.push(`Row ${r + 1}: unrecognized movement type "${String(rawType ?? '')}" skipped.`);
      continue;
    }
    if (!parsedDate) {
      warnings.push(`Row ${r + 1}: invalid date "${String(rawDate ?? '')}" skipped.`);
      continue;
    }

    const amountEur = Math.max(0, roundEur(Math.abs(parsedAmount ?? 0)));
    const locationName = mapImportedAccountName(String(rawLoc ?? ''));
    const toLocationName = mapImportedAccountName(String(rawToLoc ?? ''));
    const goalName = mapImportedGoalName(String(rawGoal ?? ''));
    const toGoalName = rawToGoal ? mapImportedGoalName(String(rawToGoal ?? '')) : undefined;

    movements.push({
      date: parsedDate,
      type: parsedType,
      description: cleanText(String(rawDesc ?? ''), 220),
      amountEur,
      locationName,
      ...(toLocationName ? { toLocationName } : {}),
      goalName,
      ...(toGoalName ? { toGoalName } : {}),
    });
  }

  return movements;
}

export async function parseFinanceImportInput(input: {
  fileName?: string;
  mimeType?: string;
  base64Content?: string;
  textContent?: string;
}): Promise<ParsedFinanceImport> {
  const fileName = (input.fileName ?? '').toLowerCase();
  const warnings: string[] = [];

  const isXlsx =
    fileName.endsWith('.xlsx') ||
    (input.mimeType ?? '').includes('spreadsheetml') ||
    (input.mimeType ?? '').includes('ms-excel');

  if (isXlsx) {
    if (!input.base64Content) {
      throw new Error('Missing binary content for .xlsx workbook');
    }
    const buf = Buffer.from(input.base64Content, 'base64');
    if (buf.length > 12 * 1024 * 1024) {
      throw new Error('Spreadsheet file exceeds 12 MB limit');
    }
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);

    let startMonth: string | undefined;
    const locationsMap = new Map<string, number>();
    const goalsList: ParsedFinanceImport['goals'] = [];
    const movements: ParsedFinanceImport['movements'] = [];

    for (const ws of wb.worksheets) {
      const sheetNameTok = normalizeToken(ws.name);
      const matrix: unknown[][] = [];
      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        const arr: unknown[] = [];
        const maxCol = Math.min(40, Math.max(row.cellCount, 12));
        for (let c = 1; c <= maxCol; c++) {
          arr.push(extractExcelCellValue(row.getCell(c).value));
        }
        while (matrix.length < rowNumber - 1) {
          matrix.push([]);
        }
        matrix.push(arr);
      });

      const isConfigSheet =
        sheetNameTok.includes('config') ||
        sheetNameTok.includes('setup') ||
        sheetNameTok.includes('defin');
      const isMovementsSheet =
        sheetNameTok.includes('moviment') ||
        sheetNameTok.includes('movement') ||
        sheetNameTok.includes('ledger') ||
        sheetNameTok.includes('lancament');

      if (isConfigSheet) {
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r];
          if (!row) continue;
          for (let c = 0; c < Math.min(8, row.length - 1); c++) {
            const label = normalizeToken(row[c]);
            const nextVal = row[c + 1];
            if (!label) continue;
            if (
              label.includes('mes inicial') ||
              label.includes('start month') ||
              label === 'inicio'
            ) {
              const dt = parseExcelOrTextDate(nextVal);
              if (dt) startMonth = dt.slice(0, 7);
            } else if (label === 'mb way' || label === 'mbway') {
              const amt = parseEuroAmount(nextVal);
              if (amt !== null) locationsMap.set('MB Way', amt);
            } else if (label === 'casa' || label === 'cash') {
              const amt = parseEuroAmount(nextVal);
              if (amt !== null) locationsMap.set('Cash', amt);
            }
          }
        }

        // Look for Goals or Accounts tables inside Config sheet
        for (let r = 0; r < matrix.length; r++) {
          const row = matrix[r];
          if (!row) continue;
          let nameCol = -1;
          let initCol = -1;
          let targetCol = -1;
          let accountNameCol = -1;

          row.forEach((cell, cIdx) => {
            const tok = normalizeToken(cell);
            if (tok === 'objetivo' || tok === 'goal' || tok === 'nome do objetivo' || tok === 'goal name') {
              nameCol = cIdx;
            } else if (tok === 'local' || tok === 'account' || tok === 'conta') {
              accountNameCol = cIdx;
            } else if (tok.includes('saldo inicial') || tok.includes('initial balance')) {
              initCol = cIdx;
            } else if (tok.startsWith('meta') || tok.startsWith('target')) {
              targetCol = cIdx;
            }
          });

          if (accountNameCol !== -1 && initCol !== -1) {
            for (let rr = r + 1; rr < matrix.length; rr++) {
              const gRow = matrix[rr];
              if (!gRow) break;
              const rawName = String(gRow[accountNameCol] ?? '').trim();
              if (!rawName) break;
              const mapped = mapImportedAccountName(rawName);
              const amt = parseEuroAmount(gRow[initCol]);
              if (mapped && amt !== null) {
                locationsMap.set(mapped, amt);
              }
            }
          }

          if (nameCol !== -1 && initCol !== -1) {
            for (let rr = r + 1; rr < matrix.length; rr++) {
              const gRow = matrix[rr];
              if (!gRow) break;
              const rawName = String(gRow[nameCol] ?? '').trim();
              if (!rawName) break;
              const mappedName = mapImportedGoalName(rawName);
              const initAmt = parseEuroAmount(gRow[initCol]) ?? 0;
              const targetAmt = targetCol !== -1 ? parseEuroAmount(gRow[targetCol]) : null;
              const isFree = mappedName === 'Free';
              if (
                !isFree &&
                isPlaceholderGoalName(mappedName) &&
                initAmt === 0 &&
                (targetAmt === null || targetAmt <= 0)
              ) {
                continue;
              }
              if (!goalsList.some((g) => normalizeToken(g.name) === normalizeToken(mappedName))) {
                goalsList.push({
                  name: mappedName,
                  initialBalanceEur: initAmt,
                  targetEur: targetAmt && targetAmt > 0 ? targetAmt : null,
                  isDefaultFree: isFree,
                });
              }
            }
            break;
          }
        }
      }

      if (isMovementsSheet || movements.length === 0) {
        const extracted = extractMovementsFromMatrix(matrix, warnings);
        if (extracted.length > 0 && (isMovementsSheet || movements.length === 0)) {
          movements.push(...extracted);
        }
      }
    }

    // Ensure every location/goal referenced by movements exists in the parsed lists
    for (const m of movements) {
      if (m.locationName && !locationsMap.has(m.locationName)) {
        locationsMap.set(m.locationName, 0);
      }
      if (m.toLocationName && !locationsMap.has(m.toLocationName)) {
        locationsMap.set(m.toLocationName, 0);
      }
      if (m.goalName && !goalsList.some((g) => normalizeToken(g.name) === normalizeToken(m.goalName))) {
        goalsList.push({
          name: m.goalName,
          initialBalanceEur: 0,
          targetEur: null,
          isDefaultFree: m.goalName === 'Free',
        });
      }
      if (m.toGoalName && !goalsList.some((g) => normalizeToken(g.name) === normalizeToken(m.toGoalName))) {
        goalsList.push({
          name: m.toGoalName,
          initialBalanceEur: 0,
          targetEur: null,
          isDefaultFree: m.toGoalName === 'Free',
        });
      }
    }

    const locations = Array.from(locationsMap.entries()).map(([name, initialBalanceEur]) => ({
      name,
      initialBalanceEur,
    }));

    return {
      detectedFormat: 'xlsx',
      ...(startMonth ? { startMonth } : {}),
      locations,
      goals: goalsList,
      movements,
      recurringRules: [],
      warnings,
    };
  }

  // Decode text content if provided as base64
  const rawText =
    input.textContent ??
    (input.base64Content ? Buffer.from(input.base64Content, 'base64').toString('utf-8') : '');
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty');
  }

  // Try JSON (attached Gestao_Dinheiro template OR Tempo export JSON)
  if (fileName.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON file');
    }

    if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
      throw new Error('Unsupported JSON structure');
    }
    const obj = parsedJson as Record<string, unknown>;

    // Native Tempo SheetsStore JSON
    if (Array.isArray(obj.locations) && Array.isArray(obj.goals) && Array.isArray(obj.movements)) {
      const sanitized = sanitizeSheetsStore(obj);
      const locById = new Map(sanitized.locations.map((l) => [l.id, l.name]));
      const goalById = new Map(sanitized.goals.map((g) => [g.id, g.name]));
      return {
        detectedFormat: 'tempo-sheets-json',
        startMonth: sanitized.configuration.startMonth,
        locations: sanitized.locations.map((l) => ({
          name: l.name,
          initialBalanceEur: l.initialBalanceEur,
        })),
        goals: sanitized.goals.map((g) => ({
          name: g.name,
          initialBalanceEur: g.initialBalanceEur,
          targetEur: g.targetEur,
          isDefaultFree: g.isDefaultFree,
        })),
        movements: sanitized.movements.map((m) => ({
          date: m.date,
          type: m.type,
          description: m.description,
          amountEur: m.amountEur,
          locationName: locById.get(m.locationId) ?? '',
          ...(m.toLocationId ? { toLocationName: locById.get(m.toLocationId) ?? '' } : {}),
          goalName: goalById.get(m.goalId) ?? 'Free',
          ...(m.toGoalId ? { toGoalName: goalById.get(m.toGoalId) ?? '' } : {}),
        })),
        recurringRules: sanitized.recurringRules,
        warnings,
      };
    }

    // Attached Gestao_Dinheiro_AI_Studio_*.json schema
    const config =
      obj.configuration && typeof obj.configuration === 'object'
        ? (obj.configuration as Record<string, unknown>)
        : {};
    const startMonthRaw = parseExcelOrTextDate(config.start_month);
    const startMonth = startMonthRaw ? startMonthRaw.slice(0, 7) : undefined;

    const locations: ParsedFinanceImport['locations'] = [];
    const initBalances =
      config.initial_balances_eur && typeof config.initial_balances_eur === 'object'
        ? (config.initial_balances_eur as Record<string, unknown>)
        : {};
    for (const [key, val] of Object.entries(initBalances)) {
      if (normalizeToken(key) === 'total') continue;
      const mapped = mapImportedAccountName(key);
      const num = parseEuroAmount(val);
      if (mapped) {
        locations.push({ name: mapped, initialBalanceEur: num ?? 0 });
      }
    }

    const rawMovBlock =
      obj.movements && typeof obj.movements === 'object'
        ? (obj.movements as Record<string, unknown>)
        : {};
    const rawRecords = Array.isArray(rawMovBlock.records) ? rawMovBlock.records : [];

    const movements: ParsedFinanceImport['movements'] = [];
    const referencedGoals = new Set<string>();

    for (let i = 0; i < rawRecords.length; i++) {
      const rec = rawRecords[i];
      if (!rec || typeof rec !== 'object') continue;
      const r = rec as Record<string, unknown>;
      const rawType = r.Tipo ?? r.Type ?? r.tipo ?? r.type;
      const rawDate = r.Data ?? r.Date ?? r.data ?? r.date;
      const rawDesc = r['Descrição'] ?? r.Descricao ?? r.Description ?? r.description ?? '';
      const rawAmt = r['Valor (€)'] ?? r.Valor ?? r.Amount ?? r['Amount (€)'] ?? r.amount ?? 0;
      const rawLoc = r.Local ?? r.Account ?? r.Location ?? r.location ?? '';
      const rawToLoc =
        r['Para o local (só Transferência)'] ?? r['Para o local'] ?? r['To Account'] ?? r.toLocation ?? '';
      const rawGoal =
        r['Objetivo (vazio = Livre)'] ?? r.Objetivo ?? r.Goal ?? r.goal ?? '';
      const rawToGoal =
        r['Para o objetivo (só Reserva)'] ?? r['Para o objetivo'] ?? r['To Goal'] ?? r.toGoal ?? '';

      const parsedType = mapImportedMovementType(rawType);
      const parsedDate = parseExcelOrTextDate(rawDate);
      const parsedAmount = parseEuroAmount(rawAmt);
      if (!parsedType || !parsedDate) {
        if (String(rawDesc ?? '').trim() || (parsedAmount ?? 0) > 0) {
          warnings.push(`Record ${i + 1}: missing valid type or date.`);
        }
        continue;
      }

      const locName = mapImportedAccountName(String(rawLoc ?? ''));
      const toLocName = mapImportedAccountName(String(rawToLoc ?? ''));
      const goalName = mapImportedGoalName(String(rawGoal ?? ''));
      const toGoalName = rawToGoal ? mapImportedGoalName(String(rawToGoal ?? '')) : undefined;

      if (goalName) referencedGoals.add(normalizeToken(goalName));
      if (toGoalName) referencedGoals.add(normalizeToken(toGoalName));

      if (locName && !locations.some((l) => normalizeToken(l.name) === normalizeToken(locName))) {
        locations.push({ name: locName, initialBalanceEur: 0 });
      }
      if (toLocName && !locations.some((l) => normalizeToken(l.name) === normalizeToken(toLocName))) {
        locations.push({ name: toLocName, initialBalanceEur: 0 });
      }

      movements.push({
        date: parsedDate,
        type: parsedType,
        description: cleanText(String(rawDesc ?? ''), 220),
        amountEur: Math.max(0, roundEur(Math.abs(parsedAmount ?? 0))),
        locationName: locName,
        ...(toLocName ? { toLocationName: toLocName } : {}),
        goalName,
        ...(toGoalName ? { toGoalName } : {}),
      });
    }

    const goals: ParsedFinanceImport['goals'] = [];
    const rawGoals = Array.isArray(config.goals) ? config.goals : [];
    for (const rg of rawGoals) {
      if (!rg || typeof rg !== 'object') continue;
      const g = rg as Record<string, unknown>;
      const rawName = String(g.name ?? '').trim();
      if (!rawName) continue;
      const mapped = mapImportedGoalName(rawName);
      const initBal = parseEuroAmount(g.initial_balance_eur ?? g.initialBalanceEur) ?? 0;
      const targetBal = parseEuroAmount(g.target_eur ?? g.targetEur);
      const isFree = mapped === 'Free' || Number(g.number) === 0;
      if (
        !isFree &&
        isPlaceholderGoalName(mapped) &&
        initBal === 0 &&
        (targetBal === null || targetBal <= 0) &&
        !referencedGoals.has(normalizeToken(mapped))
      ) {
        continue;
      }
      goals.push({
        name: mapped,
        initialBalanceEur: initBal,
        targetEur: targetBal && targetBal > 0 ? targetBal : null,
        isDefaultFree: isFree,
      });
    }

    for (const m of movements) {
      if (m.goalName && !goals.some((g) => normalizeToken(g.name) === normalizeToken(m.goalName))) {
        goals.push({
          name: m.goalName,
          initialBalanceEur: 0,
          targetEur: null,
          isDefaultFree: m.goalName === 'Free',
        });
      }
      if (m.toGoalName && !goals.some((g) => normalizeToken(g.name) === normalizeToken(m.toGoalName))) {
        goals.push({
          name: m.toGoalName,
          initialBalanceEur: 0,
          targetEur: null,
          isDefaultFree: m.toGoalName === 'Free',
        });
      }
    }

    return {
      detectedFormat: 'json-template',
      ...(startMonth ? { startMonth } : {}),
      locations,
      goals,
      movements,
      recurringRules: [],
      warnings,
    };
  }

  // Fallback: CSV / TSV (e.g. Google Sheets CSV download or clipboard paste)
  const matrix = parseDelimitedTextRows(trimmed);
  const movements = extractMovementsFromMatrix(matrix, warnings);
  const locNames = new Set<string>();
  const goalNames = new Set<string>(['Free']);

  for (const m of movements) {
    if (m.locationName) locNames.add(m.locationName);
    if (m.toLocationName) locNames.add(m.toLocationName);
    if (m.goalName) goalNames.add(m.goalName);
    if (m.toGoalName) goalNames.add(m.toGoalName);
  }

  return {
    detectedFormat: 'csv',
    locations: Array.from(locNames).map((name) => ({ name, initialBalanceEur: 0 })),
    goals: Array.from(goalNames).map((name) => ({
      name,
      initialBalanceEur: 0,
      targetEur: null,
      isDefaultFree: name === 'Free',
    })),
    movements,
    recurringRules: [],
    warnings,
  };
}

export function previewFinanceImport(
  current: SheetsStore,
  parsed: ParsedFinanceImport
): {
  detectedFormat: ParsedFinanceImport['detectedFormat'];
  startMonth?: string;
  locationsCount: number;
  goalsCount: number;
  totalMovements: number;
  newMovementsCount: number;
  duplicateMovementsCount: number;
  warnings: string[];
  sampleMovements: ParsedFinanceImport['movements'];
} {
  const locById = new Map(current.locations.map((l) => [l.id, l.name]));
  const goalById = new Map(current.goals.map((g) => [g.id, g.name]));
  const existingFingerprints = new Set<string>();

  for (const m of current.movements) {
    existingFingerprints.add(
      movementFingerprint({
        date: m.date,
        type: m.type,
        amountEur: m.amountEur,
        description: m.description,
        locationName: locById.get(m.locationId) ?? '',
        toLocationName: m.toLocationId ? locById.get(m.toLocationId) ?? '' : undefined,
        goalName: goalById.get(m.goalId) ?? 'Free',
        toGoalName: m.toGoalId ? goalById.get(m.toGoalId) ?? '' : undefined,
      })
    );
  }

  let newMovementsCount = 0;
  let duplicateMovementsCount = 0;
  for (const pm of parsed.movements) {
    const fp = movementFingerprint(pm);
    if (existingFingerprints.has(fp)) {
      duplicateMovementsCount++;
    } else {
      newMovementsCount++;
    }
  }

  return {
    detectedFormat: parsed.detectedFormat,
    startMonth: parsed.startMonth,
    locationsCount: parsed.locations.length,
    goalsCount: parsed.goals.length,
    totalMovements: parsed.movements.length,
    newMovementsCount,
    duplicateMovementsCount,
    warnings: parsed.warnings.slice(0, 20),
    sampleMovements: parsed.movements.slice(0, 8),
  };
}

export function applyFinanceImportToStore(
  current: SheetsStore,
  parsed: ParsedFinanceImport,
  mode: 'merge' | 'replace'
): {
  store: SheetsStore;
  addedMovements: number;
  skippedDuplicates: number;
  addedLocations: number;
  addedGoals: number;
} {
  const now = new Date().toISOString();

  const nextLocations: SheetAccountLocation[] =
    mode === 'replace'
      ? parsed.locations.map((l, idx) => ({
          id:
            normalizeToken(l.name) === 'mb way'
              ? 'loc-mbway'
              : normalizeToken(l.name) === 'cash'
                ? 'loc-cash'
                : `loc-${crypto.randomUUID()}`,
          name: l.name,
          initialBalanceEur: roundEur(l.initialBalanceEur),
          archived: false,
          order: idx,
          createdAt: now,
          updatedAt: now,
        }))
      : current.locations.map((l) => ({ ...l }));

  if (nextLocations.length === 0) {
    nextLocations.push(...createDefaultSheetsStore().locations);
  }

  let addedLocations = 0;
  for (const impLoc of parsed.locations) {
    const existing = nextLocations.find(
      (l) => normalizeToken(l.name) === normalizeToken(impLoc.name)
    );
    if (!existing) {
      nextLocations.push({
        id: `loc-${crypto.randomUUID()}`,
        name: impLoc.name,
        initialBalanceEur: roundEur(impLoc.initialBalanceEur),
        archived: false,
        order: nextLocations.length,
        createdAt: now,
        updatedAt: now,
      });
      addedLocations++;
    } else if (mode === 'merge' && existing.initialBalanceEur === 0 && impLoc.initialBalanceEur !== 0) {
      existing.initialBalanceEur = roundEur(impLoc.initialBalanceEur);
      existing.updatedAt = now;
    }
  }

  const nextGoals: SheetSavingsGoal[] =
    mode === 'replace'
      ? parsed.goals.map((g, idx) => ({
          id: g.isDefaultFree ? 'goal-free' : `goal-${crypto.randomUUID()}`,
          name: g.isDefaultFree ? 'Free' : g.name,
          initialBalanceEur: roundEur(g.initialBalanceEur),
          targetEur: g.targetEur,
          isDefaultFree: g.isDefaultFree,
          archived: false,
          order: idx,
          createdAt: now,
          updatedAt: now,
        }))
      : current.goals.map((g) => ({ ...g }));

  if (!nextGoals.some((g) => g.isDefaultFree)) {
    nextGoals.unshift({
      id: 'goal-free',
      name: 'Free',
      initialBalanceEur: 0,
      targetEur: null,
      isDefaultFree: true,
      archived: false,
      order: 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  let addedGoals = 0;
  for (const impGoal of parsed.goals) {
    const existing = nextGoals.find(
      (g) => normalizeToken(g.name) === normalizeToken(impGoal.name)
    );
    if (!existing) {
      nextGoals.push({
        id: impGoal.isDefaultFree ? 'goal-free' : `goal-${crypto.randomUUID()}`,
        name: impGoal.name,
        initialBalanceEur: roundEur(impGoal.initialBalanceEur),
        targetEur: impGoal.targetEur,
        isDefaultFree: impGoal.isDefaultFree,
        archived: false,
        order: nextGoals.length,
        createdAt: now,
        updatedAt: now,
      });
      addedGoals++;
    } else if (mode === 'merge') {
      if (existing.initialBalanceEur === 0 && impGoal.initialBalanceEur !== 0) {
        existing.initialBalanceEur = roundEur(impGoal.initialBalanceEur);
        existing.updatedAt = now;
      }
      if (!existing.targetEur && impGoal.targetEur) {
        existing.targetEur = impGoal.targetEur;
        existing.updatedAt = now;
      }
    }
  }

  const locIdByName = new Map(nextLocations.map((l) => [normalizeToken(l.name), l.id]));
  const goalIdByName = new Map(nextGoals.map((g) => [normalizeToken(g.name), g.id]));
  const freeGoalId = nextGoals.find((g) => g.isDefaultFree)?.id ?? nextGoals[0].id;

  const locNameById = new Map(nextLocations.map((l) => [l.id, l.name]));
  const goalNameById = new Map(nextGoals.map((g) => [g.id, g.name]));

  const baseMovements: SheetMovement[] = mode === 'replace' ? [] : [...current.movements];
  const existingFingerprints = new Set<string>();
  for (const m of baseMovements) {
    existingFingerprints.add(
      movementFingerprint({
        date: m.date,
        type: m.type,
        amountEur: m.amountEur,
        description: m.description,
        locationName: locNameById.get(m.locationId) ?? '',
        toLocationName: m.toLocationId ? locNameById.get(m.toLocationId) ?? '' : undefined,
        goalName: goalNameById.get(m.goalId) ?? 'Free',
        toGoalName: m.toGoalId ? goalNameById.get(m.toGoalId) ?? '' : undefined,
      })
    );
  }

  let addedMovements = 0;
  let skippedDuplicates = 0;

  for (const pm of parsed.movements) {
    const fp = movementFingerprint(pm);
    if (mode === 'merge' && existingFingerprints.has(fp)) {
      skippedDuplicates++;
      continue;
    }
    existingFingerprints.add(fp);

    const locId = pm.locationName ? locIdByName.get(normalizeToken(pm.locationName)) ?? '' : '';
    const toLocId = pm.toLocationName
      ? locIdByName.get(normalizeToken(pm.toLocationName)) ?? ''
      : undefined;
    const goalId = pm.goalName
      ? goalIdByName.get(normalizeToken(pm.goalName)) ?? freeGoalId
      : freeGoalId;
    const toGoalId = pm.toGoalName
      ? goalIdByName.get(normalizeToken(pm.toGoalName)) ?? ''
      : undefined;

    baseMovements.push({
      id: `mov-${crypto.randomUUID()}`,
      date: pm.date,
      type: pm.type,
      description: pm.description,
      amountEur: pm.amountEur,
      locationId: locId,
      ...(toLocId ? { toLocationId: toLocId } : {}),
      goalId,
      ...(toGoalId ? { toGoalId } : {}),
      createdAt: now,
      updatedAt: now,
    });
    addedMovements++;
  }

  const nextStartMonth =
    mode === 'replace'
      ? parsed.startMonth ?? current.configuration.startMonth
      : parsed.startMonth && parsed.startMonth < current.configuration.startMonth
        ? parsed.startMonth
        : current.configuration.startMonth;

  const nextStore: SheetsStore = sanitizeSheetsStore({
    ...current,
    configuration: {
      ...current.configuration,
      startMonth: nextStartMonth,
    },
    locations: nextLocations,
    goals: nextGoals,
    movements: baseMovements,
    recurringRules:
      mode === 'replace'
        ? parsed.recurringRules
        : [...current.recurringRules],
    updatedAt: now,
  });

  return {
    store: nextStore,
    addedMovements,
    skippedDuplicates,
    addedLocations,
    addedGoals,
  };
}

export async function buildFinanceExportPayload(
  store: SheetsStore,
  format: 'xlsx' | 'csv' | 'json'
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const derived = computeSheetsDerivedState(store);
  const locMap = new Map(store.locations.map((l) => [l.id, l.name]));
  const goalMap = new Map(store.goals.map((g) => [g.id, g.name]));
  const formatGoalColumn = (
    type: SheetMovementType,
    effectiveGoalId: string,
    goalSplits?: SheetGoalSplit[]
  ) => {
    if (type === 'transfer') return '';
    if (type === 'income' && Array.isArray(goalSplits) && goalSplits.length > 0) {
      return goalSplits
        .map((s) => `${goalMap.get(s.goalId) ?? 'Free'} (${s.percentage}%)`)
        .join(', ');
    }
    return goalMap.get(effectiveGoalId) ?? 'Free';
  };
  const dateTag = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const orderedLocations = [...store.locations].sort((a, b) => a.order - b.order);
    const orderedGoals = [...store.goals].sort((a, b) => a.order - b.order);
    const initialBalances: Record<string, number> = {};
    let initTotal = 0;
    for (const l of orderedLocations) {
      initialBalances[l.name] = l.initialBalanceEur;
      initTotal = roundEur(initTotal + l.initialBalanceEur);
    }
    initialBalances.total = initTotal;

    const jsonDoc = {
      schema_version: '1.0',
      document_type: 'personal_finance_tracker',
      source_file: 'Tempo_Personal_Finance.xlsx',
      language: 'en',
      currency: 'EUR',
      exported_at: new Date().toISOString(),
      configuration: {
        start_month: `${store.configuration.startMonth}-01`,
        summary_months: derived.months.length,
        low_balance_threshold_eur: store.configuration.lowBalanceThresholdEur,
        initial_balances_eur: initialBalances,
        goals: orderedGoals.map((g, idx) => ({
          number: g.isDefaultFree ? 0 : idx,
          name: g.name,
          initial_balance_eur: g.initialBalanceEur,
          target_eur: g.targetEur,
        })),
      },
      movements: {
        count: derived.enrichedMovements.length,
        columns: [
          'Date',
          'Month',
          'Type',
          'Description',
          'Amount (EUR)',
          'Account',
          'To Account',
          'Goal',
          'To Goal',
          'Validation',
        ],
        records: [...derived.enrichedMovements]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map((m) => ({
            Date: m.date,
            Month: m.month ? `${m.month}-01` : '',
            Type: MOVEMENT_TYPE_LABELS[m.type],
            Description: m.description,
            'Amount (EUR)': m.amountEur,
            Account: locMap.get(m.locationId) ?? '',
            'To Account': m.toLocationId ? locMap.get(m.toLocationId) ?? '' : '',
            Goal: formatGoalColumn(m.type, m.effectiveGoalId, m.goalSplits),
            'To Goal': m.toGoalId ? goalMap.get(m.toGoalId) ?? '' : '',
            ...(m.type === 'income' && m.goalSplits?.length ? { 'Goal Splits': m.goalSplits } : {}),
            Validation: m.isValid ? 'OK' : m.validationIssues.join('; '),
          })),
      },
      monthly_summary: {
        records: derived.monthlySummaries.map((row) => {
          const out: Record<string, unknown> = {
            Month: `${row.month}-01`,
            Income: row.income,
            Expenses: row.expenses,
            'Net Flow': row.netFlow,
          };
          for (const l of orderedLocations) {
            out[l.name] = row.locationBalances[l.id] ?? 0;
          }
          out.Total = row.totalBalance;
          out['In Goals'] = row.inGoals;
          out.Free = row.freeBalance;
          out['Balance Check'] = row.reconciled ? 'OK' : `Mismatch (${row.reconciliationDelta})`;
          return out;
        }),
      },
      goals_monthly_balances: {
        records: derived.goalsMonthlyBalances.map((row) => {
          const out: Record<string, unknown> = { Month: `${row.month}-01` };
          for (const g of orderedGoals) {
            out[g.name] = row.goalBalances[g.id] ?? 0;
          }
          out.Total = row.total;
          return out;
        }),
      },
      recurring_rules: store.recurringRules,
    };

    return {
      buffer: Buffer.from(JSON.stringify(jsonDoc, null, 2), 'utf-8'),
      contentType: 'application/json; charset=utf-8',
      filename: `tempo-finance-sheet-${dateTag}.json`,
    };
  }

  if (format === 'csv') {
    const headers = [
      'Date',
      'Month',
      'Type',
      'Description',
      'Amount (EUR)',
      'Account',
      'To Account',
      'Goal',
      'To Goal',
      'Validation',
    ];
    const csvCell = (val: string | number) => {
      const str = typeof val === 'number' ? String(val) : escapeSpreadsheetFormulaCell(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const lines = [
      headers.map(csvCell).join(','),
      ...[...derived.enrichedMovements]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m) =>
          [
            m.date,
            m.month ? formatMonthLabel(m.month) : '',
            MOVEMENT_TYPE_LABELS[m.type],
            m.description,
            m.amountEur.toFixed(2),
            locMap.get(m.locationId) ?? '',
            m.toLocationId ? locMap.get(m.toLocationId) ?? '' : '',
            formatGoalColumn(m.type, m.effectiveGoalId, m.goalSplits),
            m.toGoalId ? goalMap.get(m.toGoalId) ?? '' : '',
            m.isValid ? 'OK' : m.validationIssues.join('; '),
          ]
            .map(csvCell)
            .join(',')
        ),
    ];
    const bom = '\uFEFF';
    return {
      buffer: Buffer.from(bom + lines.join('\r\n'), 'utf-8'),
      contentType: 'text/csv; charset=utf-8',
      filename: `tempo-finance-movements-${dateTag}.csv`,
    };
  }

  // Multi-tab Excel (.xlsx) compatible with Google Sheets & Microsoft Excel
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tempo Sheets';
  wb.created = new Date();

  const headerStyle = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  };

  // 1. Movements
  const wsMov = wb.addWorksheet('Movements');
  wsMov.addRow([
    'Date',
    'Month',
    'Type',
    'Description',
    'Amount (EUR)',
    'Account',
    'To Account',
    'Goal',
    'To Goal',
    'Validation',
  ]);
  headerStyle(wsMov.getRow(1));
  for (const m of [...derived.enrichedMovements].sort((a, b) => a.date.localeCompare(b.date))) {
    wsMov.addRow([
      m.date,
      m.month ? `${m.month}-01` : '',
      MOVEMENT_TYPE_LABELS[m.type],
      escapeSpreadsheetFormulaCell(m.description),
      m.amountEur,
      escapeSpreadsheetFormulaCell(locMap.get(m.locationId) ?? ''),
      escapeSpreadsheetFormulaCell(m.toLocationId ? locMap.get(m.toLocationId) ?? '' : ''),
      escapeSpreadsheetFormulaCell(formatGoalColumn(m.type, m.effectiveGoalId, m.goalSplits)),
      escapeSpreadsheetFormulaCell(m.toGoalId ? goalMap.get(m.toGoalId) ?? '' : ''),
      m.isValid ? 'OK' : m.validationIssues.join('; '),
    ]);
  }
  wsMov.columns = [
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 32 },
    { width: 15, style: { numFmt: '#,##0.00 "€"' } },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 22 },
  ];

  // 2. Monthly Summary
  const orderedLocations = [...store.locations].sort((a, b) => a.order - b.order);
  const wsSum = wb.addWorksheet('Monthly Summary');
  wsSum.addRow([
    'Month',
    'Income',
    'Expenses',
    'Net Flow',
    ...orderedLocations.map((l) => escapeSpreadsheetFormulaCell(l.name)),
    'Total',
    'In Goals',
    'Free',
    'Balance Check',
  ]);
  headerStyle(wsSum.getRow(1));
  for (const row of derived.monthlySummaries) {
    wsSum.addRow([
      formatMonthLabel(row.month),
      row.income,
      row.expenses,
      row.netFlow,
      ...orderedLocations.map((l) => row.locationBalances[l.id] ?? 0),
      row.totalBalance,
      row.inGoals,
      row.freeBalance,
      row.reconciled ? 'OK' : `Mismatch (${row.reconciliationDelta})`,
    ]);
  }
  wsSum.columns.forEach((col, idx) => {
    col.width = idx === 0 ? 15 : 14;
    if (idx > 0 && idx < wsSum.columnCount) {
      col.numFmt = '#,##0.00 "€"';
    }
  });

  // 3. Goals Monthly Balances
  const orderedGoals = [...store.goals].sort((a, b) => a.order - b.order);
  const wsGoals = wb.addWorksheet('Goals');
  wsGoals.addRow(['Month', ...orderedGoals.map((g) => escapeSpreadsheetFormulaCell(g.name)), 'Total']);
  headerStyle(wsGoals.getRow(1));
  for (const row of derived.goalsMonthlyBalances) {
    wsGoals.addRow([
      formatMonthLabel(row.month),
      ...orderedGoals.map((g) => row.goalBalances[g.id] ?? 0),
      row.total,
    ]);
  }
  wsGoals.columns.forEach((col, idx) => {
    col.width = idx === 0 ? 15 : 15;
    if (idx > 0) col.numFmt = '#,##0.00 "€"';
  });

  // 4. Configuration
  const wsCfg = wb.addWorksheet('Configuration');
  wsCfg.addRow(['Setting', 'Value']);
  headerStyle(wsCfg.getRow(1));
  wsCfg.addRow(['Start Month', `${store.configuration.startMonth}-01`]);
  wsCfg.addRow(['Currency', 'EUR']);
  wsCfg.addRow(['Low Balance Threshold (EUR)', store.configuration.lowBalanceThresholdEur]);
  wsCfg.addRow([]);
  wsCfg.addRow(['Account', 'Initial Balance (EUR)', 'Status']);
  headerStyle(wsCfg.getRow(6));
  for (const l of orderedLocations) {
    wsCfg.addRow([escapeSpreadsheetFormulaCell(l.name), l.initialBalanceEur, l.archived ? 'Archived' : 'Active']);
  }
  wsCfg.addRow([]);
  const goalStartRow = wsCfg.rowCount + 1;
  wsCfg.addRow(['Goal', 'Initial Balance (EUR)', 'Target (EUR)']);
  headerStyle(wsCfg.getRow(goalStartRow));
  for (const g of orderedGoals) {
    wsCfg.addRow([escapeSpreadsheetFormulaCell(g.name), g.initialBalanceEur, g.targetEur ?? '']);
  }
  wsCfg.columns = [
    { width: 28 },
    { width: 20, style: { numFmt: '#,##0.00 "€"' } },
    { width: 18, style: { numFmt: '#,##0.00 "€"' } },
  ];

  // 5. Recurring Rules
  const wsRec = wb.addWorksheet('Recurring Rules');
  wsRec.addRow([
    'Active',
    'Day',
    'Type',
    'Description',
    'Amount (EUR)',
    'Account',
    'To Account',
    'Goal',
    'To Goal',
    'Start Month',
    'End Month',
  ]);
  headerStyle(wsRec.getRow(1));
  for (const r of store.recurringRules) {
    wsRec.addRow([
      r.active ? 'Yes' : 'No',
      r.dayOfMonth,
      MOVEMENT_TYPE_LABELS[r.type],
      escapeSpreadsheetFormulaCell(r.description),
      r.amountEur,
      escapeSpreadsheetFormulaCell(locMap.get(r.locationId) ?? ''),
      escapeSpreadsheetFormulaCell(r.toLocationId ? locMap.get(r.toLocationId) ?? '' : ''),
      escapeSpreadsheetFormulaCell(
        r.type === 'income' && r.goalSplitStrategy === 'even_exclude_free'
          ? 'Auto Even (Excl. Free)'
          : formatGoalColumn(r.type, r.goalId, r.goalSplits)
      ),
      escapeSpreadsheetFormulaCell(r.toGoalId ? goalMap.get(r.toGoalId) ?? '' : ''),
      r.startMonth,
      r.endMonth ?? '',
    ]);
  }
  wsRec.columns = [
    { width: 10 },
    { width: 8 },
    { width: 13 },
    { width: 28 },
    { width: 15, style: { numFmt: '#,##0.00 "€"' } },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 13 },
    { width: 13 },
  ];

  const outBuf = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(outBuf),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `tempo-finance-sheet-${dateTag}.xlsx`,
  };
}
