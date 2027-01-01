import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CalendarCategory,
  CognitiveScript,
  CognitiveScriptType,
  EnergyImpact,
  ExperimentPact,
  FieldNote,
  FieldNoteType,
  GrowthLoopDecision,
  KairosEnergyMode,
  PactCheckIn,
  PactCheckInStatus,
  PactFrequency,
  PactFrequencyRule,
  PactStatus,
  PlusMinusNextEntry,
  ResistanceCheckIn,
  ResistanceLens,
} from '../../../src/shared/types/index.ts';
import {
  assertInsideVaultDir,
  sanitizeVaultPath,
  toSafeMarkdownBaseName,
} from '../../shared/storage/pathSecurity.ts';

const VALID_KAIROS: ReadonlySet<KairosEnergyMode> = new Set([
  'deep',
  'gentle',
  'social',
]);
const VALID_FREQ: ReadonlySet<PactFrequency> = new Set([
  'daily',
  'weekdays',
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'yearly',
]);
const VALID_FREQ_RULES: ReadonlySet<PactFrequencyRule> = new Set([
  'at-least',
  'at-most',
]);
const VALID_PACT_STATUS: ReadonlySet<PactStatus> = new Set([
  'active',
  'paused',
  'completed',
  'pivoted',
]);
const VALID_DECISIONS: ReadonlySet<GrowthLoopDecision> = new Set([
  'persist',
  'pause',
  'pivot',
]);
const VALID_CHECKIN_STATUS: ReadonlySet<PactCheckInStatus> = new Set([
  'done',
  'skipped-data',
]);
const VALID_NOTE_TYPES: ReadonlySet<FieldNoteType> = new Set([
  'curiosity',
  'energy',
  'mood',
  'insight',
]);
const VALID_ENERGY: ReadonlySet<EnergyImpact> = new Set([
  'fueled',
  'neutral',
  'drained',
]);
const VALID_SCRIPT_TYPES: ReadonlySet<CognitiveScriptType> = new Set([
  'sequel',
  'crowd-pleaser',
  'epic',
]);
const VALID_LENSES: ReadonlySet<ResistanceLens> = new Set([
  'head',
  'heart',
  'hand',
]);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidDate(val: unknown): val is string {
  if (typeof val !== 'string' || !DATE_RE.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function nowTimeStr(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function sanitizeCheckIns(raw: unknown): PactCheckIn[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, PactCheckIn>();
  for (const item of raw.slice(0, 2000)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (!isValidDate(obj.date)) continue;
    const status = VALID_CHECKIN_STATUS.has(obj.status as PactCheckInStatus)
      ? (obj.status as PactCheckInStatus)
      : 'done';
    const note = cleanText(obj.note, 400);
    const energy = VALID_ENERGY.has(obj.energy as EnergyImpact)
      ? (obj.energy as EnergyImpact)
      : undefined;
    byDate.set(obj.date, {
      date: obj.date,
      status,
      ...(note ? { note } : {}),
      ...(energy ? { energy } : {}),
      createdAt:
        typeof obj.createdAt === 'string'
          ? obj.createdAt
          : new Date().toISOString(),
    });
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function validatePactPayload(
  raw: unknown,
  categories: CalendarCategory[],
  scripts: CognitiveScript[],
  existing?: ExperimentPact
): ExperimentPact | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid pact payload' };
  }
  const body = raw as Record<string, unknown>;
  const action = cleanText(
    body.action !== undefined ? body.action : existing?.action,
    180
  );
  if (!action) {
    return { error: 'Pact action is required ("I will [action]...")' };
  }
  const durationLabel =
    cleanText(
      body.durationLabel !== undefined
        ? body.durationLabel
        : existing?.durationLabel,
      60
    ) || '14 days';

  const rawTargetDays =
    body.targetDays !== undefined
      ? Number(body.targetDays)
      : existing?.targetDays ?? 14;
  const targetDays =
    Number.isInteger(rawTargetDays) && rawTargetDays >= 1 && rawTargetDays <= 3650
      ? rawTargetDays
      : 14;

  const statement =
    cleanText(body.statement, 260) ||
    `I will ${action} for ${durationLabel}`;

  const frequency = VALID_FREQ.has(body.frequency as PactFrequency)
    ? (body.frequency as PactFrequency)
    : existing?.frequency ?? 'daily';

  const supportsRule = frequency === 'weekly' || frequency === 'monthly';
  let frequencyRule: PactFrequencyRule | undefined = supportsRule
    ? existing?.frequencyRule
    : undefined;
  if (body.frequencyRule !== undefined) {
    if (!body.frequencyRule || !supportsRule) {
      frequencyRule = undefined;
    } else if (VALID_FREQ_RULES.has(body.frequencyRule as PactFrequencyRule)) {
      frequencyRule = body.frequencyRule as PactFrequencyRule;
    }
  }

  let frequencyCount: number | undefined = frequencyRule
    ? existing?.frequencyCount
    : undefined;
  if (frequencyRule) {
    const maxPerPeriod = frequency === 'weekly' ? 7 : 31;
    const rawCount =
      body.frequencyCount !== undefined
        ? Number(body.frequencyCount)
        : existing?.frequencyCount ?? (frequency === 'weekly' ? 3 : 4);
    frequencyCount = Number.isFinite(rawCount)
      ? Math.max(1, Math.min(maxPerPeriod, Math.round(rawCount)))
      : frequency === 'weekly'
        ? 3
        : 4;
  } else {
    frequencyCount = undefined;
  }

  const kairosMode = VALID_KAIROS.has(body.kairosMode as KairosEnergyMode)
    ? (body.kairosMode as KairosEnergyMode)
    : existing?.kairosMode ?? 'gentle';

  const status = VALID_PACT_STATUS.has(body.status as PactStatus)
    ? (body.status as PactStatus)
    : existing?.status ?? 'active';

  const startDate = isValidDate(body.startDate)
    ? body.startDate
    : existing?.startDate ?? todayKey();

  let endDate = existing?.endDate;
  if (body.endDate !== undefined) {
    endDate = isValidDate(body.endDate) ? body.endDate : undefined;
  }

  const hypothesis = cleanText(
    body.hypothesis !== undefined ? body.hypothesis : existing?.hypothesis,
    400
  );
  const purposefulWhy = cleanText(
    body.purposefulWhy !== undefined
      ? body.purposefulWhy
      : existing?.purposefulWhy,
    400
  );

  const fallbackCat = categories[0]?.id ?? 'cat-focus';
  const reqCat =
    typeof body.categoryId === 'string'
      ? body.categoryId
      : existing?.categoryId ?? fallbackCat;
  const categoryId = categories.some((c) => c.id === reqCat)
    ? reqCat
    : fallbackCat;

  let linkedScriptId = existing?.linkedScriptId;
  if (body.linkedScriptId !== undefined) {
    if (!body.linkedScriptId) {
      linkedScriptId = undefined;
    } else if (typeof body.linkedScriptId === 'string') {
      linkedScriptId = scripts.some((s) => s.id === body.linkedScriptId)
        ? body.linkedScriptId
        : undefined;
    }
  }

  let growthDecision = existing?.growthDecision;
  if (body.growthDecision !== undefined) {
    growthDecision = VALID_DECISIONS.has(body.growthDecision as GrowthLoopDecision)
      ? (body.growthDecision as GrowthLoopDecision)
      : undefined;
  }

  const reflectionSummary = cleanText(
    body.reflectionSummary !== undefined
      ? body.reflectionSummary
      : existing?.reflectionSummary,
    1200
  );

  const checkIns =
    body.checkIns !== undefined
      ? sanitizeCheckIns(body.checkIns)
      : existing?.checkIns ?? [];

  const now = new Date().toISOString();
  return {
    id: existing?.id ?? `pct-${crypto.randomUUID()}`,
    statement,
    action,
    durationLabel,
    targetDays,
    frequency,
    ...(frequencyRule ? { frequencyRule } : {}),
    ...(frequencyRule && frequencyCount ? { frequencyCount } : {}),
    kairosMode,
    hypothesis,
    purposefulWhy,
    categoryId,
    status,
    startDate,
    ...(endDate ? { endDate } : {}),
    ...(linkedScriptId ? { linkedScriptId } : {}),
    ...(growthDecision ? { growthDecision } : {}),
    ...(reflectionSummary ? { reflectionSummary } : {}),
    checkIns,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

export function validateFieldNotePayload(
  raw: unknown,
  pacts: ExperimentPact[]
): FieldNote | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid field note payload' };
  }
  const body = raw as Record<string, unknown>;
  const text = cleanText(body.text, 800);
  if (!text) {
    return { error: 'Observation text is required' };
  }
  const date = isValidDate(body.date) ? body.date : todayKey();
  const time =
    typeof body.time === 'string' && TIME_RE.test(body.time.trim())
      ? body.time.trim()
      : nowTimeStr();
  const noteType = VALID_NOTE_TYPES.has(body.noteType as FieldNoteType)
    ? (body.noteType as FieldNoteType)
    : 'curiosity';
  const energyImpact = VALID_ENERGY.has(body.energyImpact as EnergyImpact)
    ? (body.energyImpact as EnergyImpact)
    : 'neutral';
  const linkedPactId =
    typeof body.linkedPactId === 'string' &&
    pacts.some((p) => p.id === body.linkedPactId)
      ? body.linkedPactId
      : undefined;

  return {
    id: `fnt-${crypto.randomUUID()}`,
    date,
    time,
    text,
    noteType,
    energyImpact,
    ...(linkedPactId ? { linkedPactId } : {}),
    createdAt: new Date().toISOString(),
  };
}

export function validateScriptPayload(
  raw: unknown,
  existing?: CognitiveScript
): CognitiveScript | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid cognitive script payload' };
  }
  const body = raw as Record<string, unknown>;
  const scriptType = VALID_SCRIPT_TYPES.has(
    body.scriptType as CognitiveScriptType
  )
    ? (body.scriptType as CognitiveScriptType)
    : existing?.scriptType ?? 'epic';
  const oldBelief = cleanText(
    body.oldBelief !== undefined ? body.oldBelief : existing?.oldBelief,
    500
  );
  if (!oldBelief) {
    return { error: 'Script belief is required' };
  }
  const curiosityReframe = cleanText(
    body.curiosityReframe !== undefined
      ? body.curiosityReframe
      : existing?.curiosityReframe,
    500
  );
  const convertedPactId =
    typeof body.convertedPactId === 'string' && body.convertedPactId.trim()
      ? cleanText(body.convertedPactId, 80)
      : existing?.convertedPactId;
  const unlearned =
    typeof body.unlearned === 'boolean'
      ? body.unlearned
      : existing?.unlearned ?? Boolean(curiosityReframe);

  return {
    id: existing?.id ?? `scr-${crypto.randomUUID()}`,
    scriptType,
    oldBelief,
    curiosityReframe,
    ...(convertedPactId ? { convertedPactId } : {}),
    unlearned,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
}

export function validateResistancePayload(
  raw: unknown,
  pacts: ExperimentPact[]
): ResistanceCheckIn | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid resistance check-in payload' };
  }
  const body = raw as Record<string, unknown>;
  const lens = VALID_LENSES.has(body.lens as ResistanceLens)
    ? (body.lens as ResistanceLens)
    : 'head';
  const signal = cleanText(body.signal, 500);
  if (!signal) {
    return { error: 'Resistance signal note is required' };
  }
  const adjustment = cleanText(body.adjustment, 500);
  const date = isValidDate(body.date) ? body.date : todayKey();
  const pactId =
    typeof body.pactId === 'string' && pacts.some((p) => p.id === body.pactId)
      ? body.pactId
      : undefined;
  const taskId =
    typeof body.taskId === 'string' && body.taskId.trim()
      ? cleanText(body.taskId, 80)
      : undefined;

  return {
    id: `res-${crypto.randomUUID()}`,
    date,
    lens,
    signal,
    adjustment,
    ...(pactId ? { pactId } : {}),
    ...(taskId ? { taskId } : {}),
    createdAt: new Date().toISOString(),
  };
}

function sanitizeLineList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 20)
    .map((x) => cleanText(x, 300))
    .filter(Boolean);
}

export function validatePlusMinusNextPayload(
  raw: unknown,
  pacts: ExperimentPact[]
): PlusMinusNextEntry | { error: string } {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Invalid Plus-Minus-Next payload' };
  }
  const body = raw as Record<string, unknown>;
  const title = cleanText(body.title, 140) || 'Weekly Experiment Review';
  const date = isValidDate(body.date) ? body.date : todayKey();
  const plus = sanitizeLineList(body.plus);
  const minus = sanitizeLineList(body.minus);
  const next = sanitizeLineList(body.next);
  if (plus.length === 0 && minus.length === 0 && next.length === 0) {
    return { error: 'Add at least one Plus, Minus, or Next reflection item' };
  }
  const learnInPublicSummary = cleanText(body.learnInPublicSummary, 2500);
  const pactId =
    typeof body.pactId === 'string' && pacts.some((p) => p.id === body.pactId)
      ? body.pactId
      : undefined;

  return {
    id: `pmn-${crypto.randomUUID()}`,
    date,
    title,
    ...(pactId ? { pactId } : {}),
    plus,
    minus,
    next,
    learnInPublicSummary,
    createdAt: new Date().toISOString(),
  };
}

export async function exportExperimentMarkdownToFolder(input: {
  folderPath: string;
  fileName: string;
  markdown: string;
}): Promise<{ filePath: string }> {
  const cleanDir = sanitizeVaultPath(input.folderPath);
  if (!cleanDir) {
    throw new Error('Valid export folder path is required');
  }
  if (process.platform !== 'win32' && /^[a-zA-Z]:[\\/]/.test(cleanDir)) {
    throw new Error(
      `Windows path (${cleanDir}) is only writable when running Tempo on Windows.`
    );
  }
  const resolvedDir = path.resolve(cleanDir);
  await fs.mkdir(resolvedDir, { recursive: true });

  const baseName = toSafeMarkdownBaseName(
    cleanText(input.fileName, 120).replace(/\.md$/i, '') || 'Tiny Experiment Note'
  );
  const targetPath = assertInsideVaultDir(
    resolvedDir,
    path.join(resolvedDir, `${baseName}.md`)
  );
  const tmpPath = assertInsideVaultDir(
    resolvedDir,
    path.join(resolvedDir, `.tempo-exp-${crypto.randomUUID()}.md`)
  );
  const content = String(input.markdown ?? '').slice(0, 60000);
  await fs.writeFile(tmpPath, content, 'utf-8');
  await fs.rename(tmpPath, targetPath);

  return { filePath: targetPath };
}
