import type {
  SheetAccountLocation,
  SheetGoalSplit,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetSavingsGoal,
  SheetsStore,
} from '../../shared/types/index.ts';

export const MOVEMENT_TYPE_LABELS: Record<SheetMovementType, string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
  reserve: 'Reserve',
};

export const MOVEMENT_TYPE_HINTS: Record<SheetMovementType, string> = {
  income: 'Money coming in (salary, gift, refund). Adds to an account and splits across goals or Free.',
  expense: 'Money going out. Subtracts from an account and a goal (defaults to Free).',
  transfer: 'Move money between two accounts (e.g., MB Way to Cash). Total cash stays unchanged.',
  reserve: 'Move money from one goal to another (e.g., Free to Car or Car to Travel). Account balances stay unchanged.',
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

export function roundEur(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundPercentage(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeGoalSplitAmounts(
  totalEur: number,
  rawSplits: ReadonlyArray<{ goalId: string; percentage: number; amountEur?: number }>,
  freeGoalId: string
): Array<{ goalId: string; percentage: number; amountEur: number }> {
  const byGoal = new Map<string, { percentage: number; amountEur: number; hasAllExact: boolean }>();
  for (const s of rawSplits) {
    if (!s || typeof s.goalId !== 'string' || !s.goalId.trim()) continue;
    const gid = s.goalId.trim();
    const pct = roundPercentage(Math.max(0, Math.min(100, Number(s.percentage) || 0)));
    const rawAmt = s.amountEur;
    const hasExact = typeof rawAmt === 'number' && Number.isFinite(rawAmt) && rawAmt >= 0;
    if (pct <= 0 && (!hasExact || rawAmt <= 0)) continue;
    const prev = byGoal.get(gid);
    if (prev) {
      byGoal.set(gid, {
        percentage: roundPercentage(prev.percentage + pct),
        amountEur: roundEur(prev.amountEur + (hasExact ? rawAmt : 0)),
        hasAllExact: prev.hasAllExact && hasExact,
      });
    } else {
      byGoal.set(gid, {
        percentage: pct,
        amountEur: hasExact ? roundEur(rawAmt) : 0,
        hasAllExact: hasExact,
      });
    }
  }
  if (byGoal.size === 0) return [];

  let pctSum = 0;
  for (const v of byGoal.values()) {
    pctSum = roundPercentage(pctSum + v.percentage);
  }
  if (pctSum <= 0) return [];

  const targetCents = Math.max(0, Math.round(roundEur(totalEur) * 100));

  // If every split carries an exact amountEur that sums to totalEur (within €0.01),
  // preserve those exact euro amounts so target-capped splits hit exactly 100% without drift.
  const allHaveExact = Array.from(byGoal.values()).every((v) => v.hasAllExact);
  if (allHaveExact && Math.abs(pctSum - 100) <= 0.01 && targetCents > 0) {
    const exactSumCents = Array.from(byGoal.values()).reduce(
      (sum, v) => sum + Math.round(roundEur(v.amountEur) * 100),
      0
    );
    if (Math.abs(exactSumCents - targetCents) <= 1) {
      const exactEntries = Array.from(byGoal.entries()).map(([goalId, v]) => ({
        goalId,
        percentage: v.percentage,
        cents: Math.round(roundEur(v.amountEur) * 100),
      }));
      const diff = targetCents - exactSumCents;
      if (diff !== 0 && exactEntries.length > 0) {
        const largest = [...exactEntries].sort((a, b) => b.cents - a.cents)[0];
        if (largest && largest.cents + diff >= 0) {
          largest.cents += diff;
        }
      }
      return exactEntries
        .filter((e) => e.percentage > 0 || e.cents > 0)
        .map((e) => ({
          goalId: e.goalId,
          percentage: e.percentage,
          amountEur: roundEur(e.cents / 100),
        }));
    }
  }

  if (pctSum < 99.99 && freeGoalId) {
    const rem = roundPercentage(100 - pctSum);
    const prev = byGoal.get(freeGoalId);
    byGoal.set(freeGoalId, {
      percentage: roundPercentage((prev?.percentage ?? 0) + rem),
      amountEur: 0,
      hasAllExact: false,
    });
    pctSum = roundPercentage(pctSum + rem);
  }

  const entries = Array.from(byGoal.entries()).map(([goalId, v]) => ({
    goalId,
    percentage: v.percentage,
  }));

  if (targetCents === 0) {
    return entries.map((e) => ({ ...e, amountEur: 0 }));
  }

  const calcs = entries.map((entry, idx) => {
    const exactCents = (targetCents * entry.percentage) / pctSum;
    const baseCents = Math.floor(exactCents);
    return {
      idx,
      goalId: entry.goalId,
      percentage: entry.percentage,
      baseCents,
      frac: exactCents - baseCents,
    };
  });

  let allocatedCents = calcs.reduce((sum, c) => sum + c.baseCents, 0);
  const leftover = targetCents - allocatedCents;

  if (leftover > 0) {
    const ranked = [...calcs].sort(
      (a, b) => b.frac - a.frac || b.percentage - a.percentage || a.idx - b.idx
    );
    for (let i = 0; i < leftover && i < ranked.length; i++) {
      ranked[i].baseCents += 1;
      allocatedCents += 1;
    }
  } else if (leftover < 0) {
    const ranked = [...calcs].sort(
      (a, b) => a.frac - b.frac || b.baseCents - a.baseCents || a.idx - b.idx
    );
    let toRemove = -leftover;
    for (let i = 0; i < ranked.length && toRemove > 0; i++) {
      if (ranked[i].baseCents > 0) {
        ranked[i].baseCents -= 1;
        toRemove -= 1;
      }
    }
  }

  return calcs.map((c) => ({
    goalId: c.goalId,
    percentage: c.percentage,
    amountEur: roundEur(c.baseCents / 100),
  }));
}

export interface EvenGoalSplitResult {
  splits: SheetGoalSplit[];
  amountsByGoal: Record<string, number>;
  percentagesByGoal: Record<string, number>;
  skippedFullGoalIds: string[];
  cappedGoalIds: string[];
  overflowToFreeEur: number;
  eligibleOpenCount: number;
  totalNonFreeCount: number;
}

/**
 * Splits an income amount evenly across all active non-Free goals.
 * Goals already at or above 100% of their target are skipped (0%).
 * Goals that would exceed 100% receive only their exact remaining room,
 * and the excess overflows evenly to the remaining open goals.
 * If all non-Free goals are full, any remaining overflow goes to Free.
 */
export function computeEvenGoalSplitExcludingFree(
  totalEur: number,
  goals: ReadonlyArray<SheetSavingsGoal>,
  goalBalances: Readonly<Record<string, number>>,
  freeGoalId: string
): EvenGoalSplitResult {
  const nonFreeGoals = [...goals]
    .filter((g) => !g.archived && !g.isDefaultFree && g.id !== freeGoalId)
    .sort((a, b) => a.order - b.order);

  const amountsByGoal: Record<string, number> = {};
  const percentagesByGoal: Record<string, number> = {};
  const skippedFullGoalIds: string[] = [];
  const cappedGoalIds: string[] = [];

  for (const g of goals) {
    amountsByGoal[g.id] = 0;
    percentagesByGoal[g.id] = 0;
  }

  const totalCents = Math.max(0, Math.round(roundEur(totalEur) * 100));

  interface PoolItem {
    goalId: string;
    roomCents: number; // Infinity when goal has no target
    allocatedCents: number;
    orderIdx: number;
  }

  const openPool: PoolItem[] = [];
  nonFreeGoals.forEach((g, idx) => {
    const currentBal = roundEur(goalBalances[g.id] ?? g.initialBalanceEur ?? 0);
    if (g.targetEur !== null && g.targetEur > 0) {
      const targetCents = Math.round(roundEur(g.targetEur) * 100);
      const currentCents = Math.round(currentBal * 100);
      const roomCents = Math.max(0, targetCents - currentCents);
      if (roomCents <= 0) {
        skippedFullGoalIds.push(g.id);
      } else {
        openPool.push({ goalId: g.id, roomCents, allocatedCents: 0, orderIdx: idx });
      }
    } else {
      openPool.push({ goalId: g.id, roomCents: Number.POSITIVE_INFINITY, allocatedCents: 0, orderIdx: idx });
    }
  });

  const eligibleOpenCount = openPool.length;
  const totalNonFreeCount = nonFreeGoals.length;

  // No amount entered yet: compute pure even percentages across open non-Free goals
  if (totalCents === 0) {
    if (openPool.length === 0) {
      if (freeGoalId) {
        percentagesByGoal[freeGoalId] = 100;
      }
      return {
        splits: freeGoalId ? [{ goalId: freeGoalId, percentage: 100, amountEur: 0 }] : [],
        amountsByGoal,
        percentagesByGoal,
        skippedFullGoalIds,
        cappedGoalIds,
        overflowToFreeEur: 0,
        eligibleOpenCount,
        totalNonFreeCount,
      };
    }

    const count = openPool.length;
    const baseBps = Math.floor(10000 / count);
    let remBps = 10000 - baseBps * count;
    const splits: SheetGoalSplit[] = [];
    for (const item of openPool) {
      const bps = baseBps + (remBps > 0 ? 1 : 0);
      if (remBps > 0) remBps -= 1;
      const pct = roundPercentage(bps / 100);
      percentagesByGoal[item.goalId] = pct;
      splits.push({ goalId: item.goalId, percentage: pct, amountEur: 0 });
    }

    return {
      splits,
      amountsByGoal,
      percentagesByGoal,
      skippedFullGoalIds,
      cappedGoalIds,
      overflowToFreeEur: 0,
      eligibleOpenCount,
      totalNonFreeCount,
    };
  }

  // Iterative integer-cent water-filling across open non-Free goals
  let remainingCents = totalCents;
  let active = [...openPool];
  const cappedSet = new Set<string>();

  while (active.length > 0 && remainingCents > 0) {
    const base = Math.floor(remainingCents / active.length);
    const cappedNow = active.filter(
      (item) => Number.isFinite(item.roomCents) && item.roomCents <= base
    );
    if (cappedNow.length > 0) {
      for (const item of cappedNow) {
        item.allocatedCents += item.roomCents;
        remainingCents -= item.roomCents;
        item.roomCents = 0;
        cappedSet.add(item.goalId);
      }
      active = active.filter((item) => item.roomCents > 0);
      continue;
    }

    // All remaining active goals can accept at least `base` cents
    for (const item of active) {
      item.allocatedCents += base;
      if (Number.isFinite(item.roomCents)) {
        item.roomCents -= base;
      }
    }
    remainingCents -= base * active.length;

    // Distribute leftover cents (0 .. active.length - 1) to goals that still have room
    for (const item of active) {
      if (remainingCents <= 0) break;
      if (item.roomCents > 0) {
        item.allocatedCents += 1;
        if (Number.isFinite(item.roomCents)) {
          item.roomCents -= 1;
        }
        remainingCents -= 1;
        if (Number.isFinite(item.roomCents) && item.roomCents === 0) {
          cappedSet.add(item.goalId);
        }
      }
    }
    break;
  }

  for (const item of openPool) {
    if (cappedSet.has(item.goalId)) {
      cappedGoalIds.push(item.goalId);
    }
    amountsByGoal[item.goalId] = roundEur(item.allocatedCents / 100);
  }

  const overflowCents = remainingCents;
  const overflowToFreeEur = roundEur(overflowCents / 100);
  if (overflowCents > 0 && freeGoalId) {
    amountsByGoal[freeGoalId] = overflowToFreeEur;
  }

  // Convert exact cent allocations into basis-point percentages summing strictly to 100.00%
  const rawEntries: Array<{ goalId: string; cents: number; idx: number }> = [];
  let idxCounter = 0;
  for (const item of openPool) {
    if (item.allocatedCents > 0) {
      rawEntries.push({ goalId: item.goalId, cents: item.allocatedCents, idx: idxCounter++ });
    }
  }
  if (overflowCents > 0 && freeGoalId) {
    rawEntries.push({ goalId: freeGoalId, cents: overflowCents, idx: idxCounter++ });
  }

  const pctCalcs = rawEntries.map((entry) => {
    const exactBps = (entry.cents * 10000) / totalCents;
    const baseBps = Math.floor(exactBps);
    return {
      ...entry,
      bps: baseBps,
      frac: exactBps - baseBps,
    };
  });
  const allocatedBps = pctCalcs.reduce((sum, c) => sum + c.bps, 0);
  const leftoverBps = 10000 - allocatedBps;
  if (leftoverBps > 0) {
    const ranked = [...pctCalcs].sort(
      (a, b) => b.frac - a.frac || b.cents - a.cents || a.idx - b.idx
    );
    for (let i = 0; i < leftoverBps && i < ranked.length; i++) {
      ranked[i].bps += 1;
    }
  } else if (leftoverBps < 0) {
    const ranked = [...pctCalcs].sort(
      (a, b) => a.frac - b.frac || b.bps - a.bps || a.idx - b.idx
    );
    let toRemove = -leftoverBps;
    for (let i = 0; i < ranked.length && toRemove > 0; i++) {
      if (ranked[i].bps > 0) {
        ranked[i].bps -= 1;
        toRemove -= 1;
      }
    }
  }

  const splits: SheetGoalSplit[] = pctCalcs.map((c) => {
    const pct = roundPercentage(c.bps / 100);
    const amt = roundEur(c.cents / 100);
    percentagesByGoal[c.goalId] = pct;
    return { goalId: c.goalId, percentage: pct, amountEur: amt };
  });

  return {
    splits,
    amountsByGoal,
    percentagesByGoal,
    skippedFullGoalIds,
    cappedGoalIds,
    overflowToFreeEur,
    eligibleOpenCount,
    totalNonFreeCount,
  };
}

/**
 * Returns live goal balances ignoring a single movement ID (useful when editing
 * an existing income or goal-to-goal move so its own prior effect isn't double-counted).
 */
export function computeGoalBalancesExcludingMovement(
  store: SheetsStore,
  excludeMovementId?: string | null,
  referenceMonthInput?: string
): Record<string, number> {
  if (!excludeMovementId) {
    return computeSheetsDerivedState(store, referenceMonthInput).currentGoalBalances;
  }
  const filtered: SheetsStore = {
    ...store,
    movements: store.movements.filter((m) => m.id !== excludeMovementId),
  };
  return computeSheetsDerivedState(filtered, referenceMonthInput).currentGoalBalances;
}

export function formatEur(value: number): string {
  const safe = roundEur(value);
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function getCurrentMonthKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeMonthKey(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (MONTH_RE.test(trimmed)) return trimmed;
  if (DATE_RE.test(trimmed)) return trimmed.slice(0, 7);
  return null;
}

export function addMonthsToKey(ym: string, delta: number): string {
  if (!MONTH_RE.test(ym)) return ym;
  const [yStr, mStr] = ym.split('-');
  const total = Number(yStr) * 12 + (Number(mStr) - 1) + delta;
  const year = Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function compareMonths(a: string, b: string): number {
  return a.localeCompare(b);
}

export function enumerateMonths(startMonth: string, endMonth: string): string[] {
  const start = MONTH_RE.test(startMonth) ? startMonth : getCurrentMonthKey();
  const end = MONTH_RE.test(endMonth) ? endMonth : start;
  if (compareMonths(end, start) < 0) return [start];
  const out: string[] = [];
  let cursor = start;
  let guard = 0;
  while (compareMonths(cursor, end) <= 0 && guard < 240) {
    out.push(cursor);
    cursor = addMonthsToKey(cursor, 1);
    guard++;
  }
  return out;
}

export function formatMonthLabel(ym: string): string {
  if (!MONTH_RE.test(ym)) return ym;
  const [yStr, mStr] = ym.split('-');
  const date = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function clampDayForMonth(ym: string, dayOfMonth: number): string {
  const [yStr, mStr] = ym.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.max(1, Math.min(daysInMonth, Math.round(dayOfMonth)));
  return `${ym}-${String(safeDay).padStart(2, '0')}`;
}

export interface EnrichedSheetMovement extends SheetMovement {
  month: string;
  effectiveGoalId: string;
  validationIssues: string[];
  isValid: boolean;
}

export interface MonthlySummaryRow {
  month: string;
  income: number;
  expenses: number;
  netFlow: number;
  locationBalances: Record<string, number>;
  totalBalance: number;
  inGoals: number;
  freeBalance: number;
  reconciled: boolean;
  reconciliationDelta: number;
  movementCount: number;
}

export interface GoalsMonthlyBalanceRow {
  month: string;
  goalBalances: Record<string, number>;
  total: number;
}

export interface SheetAlert {
  id: string;
  severity: 'error' | 'warning' | 'success' | 'info';
  title: string;
  detail: string;
  targetTab?: 'movements' | 'summary' | 'goals' | 'charts';
}

export interface SheetsDerivedState {
  currentMonth: string;
  months: string[];
  freeGoalId: string;
  enrichedMovements: EnrichedSheetMovement[];
  monthlySummaries: MonthlySummaryRow[];
  goalsMonthlyBalances: GoalsMonthlyBalanceRow[];
  currentMonthSummary: MonthlySummaryRow | null;
  latestSummary: MonthlySummaryRow | null;
  currentLocationBalances: Record<string, number>;
  currentGoalBalances: Record<string, number>;
  pendingRecurringCount: number;
  invalidMovementCount: number;
  alerts: SheetAlert[];
}

export function validateSheetMovement(
  m: SheetMovement,
  locationsById: Map<string, SheetAccountLocation>,
  goalsById: Map<string, SheetSavingsGoal>,
  freeGoalId: string
): { issues: string[]; effectiveGoalId: string } {
  const issues: string[] = [];

  if (!DATE_RE.test(m.date)) {
    issues.push('Invalid or missing date');
  }
  if (!Number.isFinite(m.amountEur) || m.amountEur <= 0) {
    issues.push('Amount must be greater than €0.00');
  }

  let effectiveGoalId = m.goalId && goalsById.has(m.goalId) ? m.goalId : freeGoalId;

  if (m.type === 'income' || m.type === 'expense') {
    if (!m.locationId || !locationsById.has(m.locationId)) {
      issues.push('Select an account');
    }
    if (m.type === 'income' && Array.isArray(m.goalSplits) && m.goalSplits.length > 0) {
      let pctSum = 0;
      for (const s of m.goalSplits) {
        if (!s.goalId || !goalsById.has(s.goalId)) {
          issues.push('Unknown goal in split');
          break;
        }
        pctSum = roundPercentage(pctSum + (Number(s.percentage) || 0));
      }
      if (pctSum > 100.01) {
        issues.push('Goal split percentages exceed 100%');
      } else if (pctSum < 99.99) {
        issues.push('Goal split percentages must total 100%');
      }
      const primary = [...m.goalSplits].sort((a, b) => b.percentage - a.percentage)[0];
      if (primary && goalsById.has(primary.goalId)) {
        effectiveGoalId = primary.goalId;
      }
    } else if (m.goalId && !goalsById.has(m.goalId)) {
      issues.push('Unknown goal');
    }
  } else if (m.type === 'transfer') {
    if (!m.locationId || !locationsById.has(m.locationId)) {
      issues.push('Select a source account');
    }
    if (!m.toLocationId || !locationsById.has(m.toLocationId)) {
      issues.push('Select a destination account');
    } else if (m.toLocationId === m.locationId) {
      issues.push('Source and destination accounts cannot match');
    }
    effectiveGoalId = '';
  } else if (m.type === 'reserve') {
    if (!effectiveGoalId || !goalsById.has(effectiveGoalId)) {
      issues.push('Select a source goal');
    }
    if (!m.toGoalId || !goalsById.has(m.toGoalId)) {
      issues.push('Select a destination goal');
    } else if (m.toGoalId === effectiveGoalId) {
      issues.push('Source and destination goals cannot match');
    }
  }

  return { issues, effectiveGoalId };
}

export function findMissingRecurringOccurrences(
  store: SheetsStore,
  upToMonthInput?: string
): SheetMovement[] {
  const upToMonth = normalizeMonthKey(upToMonthInput) ?? getCurrentMonthKey();
  const freeGoalId = store.goals.find((g) => g.isDefaultFree)?.id ?? store.goals[0]?.id ?? 'goal-free';
  const dismissed = new Set(store.dismissedRecurringKeys ?? []);
  const existingKeys = new Set<string>();
  for (const m of store.movements) {
    if (m.recurringRuleId && m.recurringMonth) {
      existingKeys.add(`${m.recurringRuleId}::${m.recurringMonth}`);
    }
  }

  interface PendingCandidate {
    rule: SheetRecurringRule;
    ym: string;
    date: string;
  }

  const candidates: PendingCandidate[] = [];
  for (const rule of store.recurringRules) {
    if (!rule.active) continue;
    const ruleStart = normalizeMonthKey(rule.startMonth) ?? store.configuration.startMonth;
    const ruleEnd = normalizeMonthKey(rule.endMonth);
    const effectiveEnd =
      ruleEnd && compareMonths(ruleEnd, upToMonth) < 0 ? ruleEnd : upToMonth;
    if (compareMonths(effectiveEnd, ruleStart) < 0) continue;

    const span = enumerateMonths(ruleStart, effectiveEnd);
    for (const ym of span) {
      const key = `${rule.id}::${ym}`;
      if (existingKeys.has(key) || dismissed.has(key)) continue;
      candidates.push({
        rule,
        ym,
        date: clampDayForMonth(ym, rule.dayOfMonth),
      });
    }
  }

  if (candidates.length === 0) return [];

  // Process chronologically so smart even-split recurring rules see updated goal progress
  candidates.sort((a, b) => a.date.localeCompare(b.date) || a.rule.id.localeCompare(b.rule.id));

  const needsLiveBalances = candidates.some(
    (c) => c.rule.type === 'income' && c.rule.goalSplitStrategy === 'even_exclude_free'
  );
  const runningBalances: Record<string, number> = {};
  if (needsLiveBalances) {
    for (const g of store.goals) {
      runningBalances[g.id] = roundEur(g.initialBalanceEur);
    }
    for (const m of store.movements) {
      if (!DATE_RE.test(m.date) || !Number.isFinite(m.amountEur) || m.amountEur <= 0) continue;
      const amt = roundEur(m.amountEur);
      if (m.type === 'income') {
        if (Array.isArray(m.goalSplits) && m.goalSplits.length > 0) {
          const splits = computeGoalSplitAmounts(amt, m.goalSplits, freeGoalId);
          for (const s of splits) {
            runningBalances[s.goalId] = roundEur((runningBalances[s.goalId] ?? 0) + s.amountEur);
          }
        } else {
          const gId = m.goalId || freeGoalId;
          runningBalances[gId] = roundEur((runningBalances[gId] ?? 0) + amt);
        }
      } else if (m.type === 'expense') {
        const gId = m.goalId || freeGoalId;
        runningBalances[gId] = roundEur((runningBalances[gId] ?? 0) - amt);
      } else if (m.type === 'reserve') {
        const fromG = m.goalId || freeGoalId;
        const toG = m.toGoalId;
        if (fromG && toG) {
          runningBalances[fromG] = roundEur((runningBalances[fromG] ?? 0) - amt);
          runningBalances[toG] = roundEur((runningBalances[toG] ?? 0) + amt);
        }
      }
    }
  }

  const nowIso = new Date().toISOString();
  const generated: SheetMovement[] = [];

  for (const { rule, ym, date } of candidates) {
    let computedSplits: SheetGoalSplit[] | undefined;
    let effectiveGoalId = rule.goalId;
    const amt = roundEur(rule.amountEur);

    if (rule.type === 'income' && rule.goalSplitStrategy === 'even_exclude_free') {
      const even = computeEvenGoalSplitExcludingFree(amt, store.goals, runningBalances, freeGoalId);
      computedSplits = even.splits;
      const primary = [...even.splits].sort((a, b) => b.percentage - a.percentage)[0];
      if (primary) {
        effectiveGoalId = primary.goalId;
      }
    } else if (rule.type === 'income' && Array.isArray(rule.goalSplits) && rule.goalSplits.length > 0) {
      computedSplits = computeGoalSplitAmounts(amt, rule.goalSplits, freeGoalId);
    }

    if (needsLiveBalances) {
      if (rule.type === 'income') {
        if (computedSplits && computedSplits.length > 0) {
          for (const s of computedSplits) {
            runningBalances[s.goalId] = roundEur((runningBalances[s.goalId] ?? 0) + (s.amountEur ?? 0));
          }
        } else {
          const gId = effectiveGoalId || freeGoalId;
          runningBalances[gId] = roundEur((runningBalances[gId] ?? 0) + amt);
        }
      } else if (rule.type === 'expense') {
        const gId = effectiveGoalId || freeGoalId;
        runningBalances[gId] = roundEur((runningBalances[gId] ?? 0) - amt);
      } else if (rule.type === 'reserve') {
        const fromG = effectiveGoalId || freeGoalId;
        const toG = rule.toGoalId;
        if (fromG && toG) {
          runningBalances[fromG] = roundEur((runningBalances[fromG] ?? 0) - amt);
          runningBalances[toG] = roundEur((runningBalances[toG] ?? 0) + amt);
        }
      }
    }

    generated.push({
      id: `mov-rec-${rule.id}-${ym}`,
      date,
      type: rule.type,
      description: rule.description,
      amountEur: amt,
      locationId: rule.locationId,
      ...(rule.toLocationId ? { toLocationId: rule.toLocationId } : {}),
      goalId: effectiveGoalId,
      ...(rule.toGoalId ? { toGoalId: rule.toGoalId } : {}),
      ...(computedSplits && computedSplits.length > 0 ? { goalSplits: computedSplits } : {}),
      recurringRuleId: rule.id,
      recurringMonth: ym,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  return generated;
}

export function computeSheetsDerivedState(
  store: SheetsStore,
  referenceMonthInput?: string
): SheetsDerivedState {
  const currentMonth = normalizeMonthKey(referenceMonthInput) ?? getCurrentMonthKey();

  const locations = [...store.locations].sort((a, b) => a.order - b.order);
  const goals = [...store.goals].sort((a, b) => a.order - b.order);
  const freeGoal = goals.find((g) => g.isDefaultFree) ?? goals[0];
  const freeGoalId = freeGoal?.id ?? 'goal-free';

  const locationsById = new Map(locations.map((l) => [l.id, l]));
  const goalsById = new Map(goals.map((g) => [g.id, g]));

  const enrichedMovements: EnrichedSheetMovement[] = store.movements
    .map((m) => {
      const month = DATE_RE.test(m.date) ? m.date.slice(0, 7) : '';
      const { issues, effectiveGoalId } = validateSheetMovement(
        m,
        locationsById,
        goalsById,
        freeGoalId
      );
      return {
        ...m,
        month,
        effectiveGoalId,
        validationIssues: issues,
        isValid: issues.length === 0,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  let minMonth = normalizeMonthKey(store.configuration.startMonth) ?? currentMonth;
  let maxMonth = compareMonths(currentMonth, minMonth) >= 0 ? currentMonth : minMonth;

  for (const em of enrichedMovements) {
    if (!em.month) continue;
    if (compareMonths(em.month, minMonth) < 0) minMonth = em.month;
    if (compareMonths(em.month, maxMonth) > 0) maxMonth = em.month;
  }

  const extraFuture = Math.max(0, Math.min(36, Math.round(store.configuration.extraFutureMonths || 0)));
  const horizonMonth = addMonthsToKey(maxMonth, extraFuture);
  const months = enumerateMonths(minMonth, horizonMonth);

  const movementsByMonth = new Map<string, EnrichedSheetMovement[]>();
  for (const em of enrichedMovements) {
    if (!em.month) continue;
    const bucket = movementsByMonth.get(em.month) ?? [];
    bucket.push(em);
    movementsByMonth.set(em.month, bucket);
  }

  const runningLocations: Record<string, number> = {};
  for (const loc of locations) {
    runningLocations[loc.id] = roundEur(loc.initialBalanceEur);
  }

  const runningGoals: Record<string, number> = {};
  for (const goal of goals) {
    runningGoals[goal.id] = roundEur(goal.initialBalanceEur);
  }

  const monthlySummaries: MonthlySummaryRow[] = [];
  const goalsMonthlyBalances: GoalsMonthlyBalanceRow[] = [];

  for (const ym of months) {
    const rows = movementsByMonth.get(ym) ?? [];
    let monthIncome = 0;
    let monthExpenses = 0;

    for (const row of rows) {
      if (!row.isValid) continue;
      const amt = roundEur(row.amountEur);
      if (row.type === 'income') {
        monthIncome = roundEur(monthIncome + amt);
        runningLocations[row.locationId] = roundEur((runningLocations[row.locationId] ?? 0) + amt);
        if (Array.isArray(row.goalSplits) && row.goalSplits.length > 0) {
          const splits = computeGoalSplitAmounts(amt, row.goalSplits, freeGoalId);
          for (const split of splits) {
            runningGoals[split.goalId] = roundEur((runningGoals[split.goalId] ?? 0) + split.amountEur);
          }
        } else {
          const gId = row.effectiveGoalId || freeGoalId;
          runningGoals[gId] = roundEur((runningGoals[gId] ?? 0) + amt);
        }
      } else if (row.type === 'expense') {
        monthExpenses = roundEur(monthExpenses + amt);
        runningLocations[row.locationId] = roundEur((runningLocations[row.locationId] ?? 0) - amt);
        const gId = row.effectiveGoalId || freeGoalId;
        runningGoals[gId] = roundEur((runningGoals[gId] ?? 0) - amt);
      } else if (row.type === 'transfer') {
        if (row.locationId && row.toLocationId) {
          runningLocations[row.locationId] = roundEur((runningLocations[row.locationId] ?? 0) - amt);
          runningLocations[row.toLocationId] = roundEur((runningLocations[row.toLocationId] ?? 0) + amt);
        }
      } else if (row.type === 'reserve') {
        const fromG = row.effectiveGoalId || freeGoalId;
        const toG = row.toGoalId;
        if (fromG && toG) {
          runningGoals[fromG] = roundEur((runningGoals[fromG] ?? 0) - amt);
          runningGoals[toG] = roundEur((runningGoals[toG] ?? 0) + amt);
        }
      }
    }

    const locSnapshot: Record<string, number> = {};
    let totalBalance = 0;
    for (const loc of locations) {
      const bal = roundEur(runningLocations[loc.id] ?? 0);
      locSnapshot[loc.id] = bal;
      totalBalance = roundEur(totalBalance + bal);
    }

    const goalSnapshot: Record<string, number> = {};
    let goalsTotal = 0;
    let inGoals = 0;
    let freeBalance = 0;
    for (const g of goals) {
      const bal = roundEur(runningGoals[g.id] ?? 0);
      goalSnapshot[g.id] = bal;
      goalsTotal = roundEur(goalsTotal + bal);
      if (g.id === freeGoalId || g.isDefaultFree) {
        freeBalance = roundEur(freeBalance + bal);
      } else {
        inGoals = roundEur(inGoals + bal);
      }
    }

    const reconciliationDelta = roundEur(totalBalance - goalsTotal);
    const reconciled = Math.abs(reconciliationDelta) <= 0.01;

    monthlySummaries.push({
      month: ym,
      income: monthIncome,
      expenses: monthExpenses,
      netFlow: roundEur(monthIncome - monthExpenses),
      locationBalances: locSnapshot,
      totalBalance,
      inGoals,
      freeBalance,
      reconciled,
      reconciliationDelta,
      movementCount: rows.length,
    });

    goalsMonthlyBalances.push({
      month: ym,
      goalBalances: goalSnapshot,
      total: goalsTotal,
    });
  }

  const currentMonthSummary =
    monthlySummaries.find((s) => s.month === currentMonth) ??
    monthlySummaries[monthlySummaries.length - 1] ??
    null;

  // Use balances up through currentMonth (or latest if startMonth > currentMonth) as active balances
  const activeSummary =
    monthlySummaries.find((s) => s.month === currentMonth) ??
    [...monthlySummaries].reverse().find((s) => compareMonths(s.month, currentMonth) <= 0) ??
    monthlySummaries[monthlySummaries.length - 1] ??
    null;

  const activeGoalRow = activeSummary
    ? goalsMonthlyBalances.find((g) => g.month === activeSummary.month) ?? null
    : null;

  const currentLocationBalances = activeSummary?.locationBalances ?? {};
  const currentGoalBalances = activeGoalRow?.goalBalances ?? {};

  const pendingRecurringCount = findMissingRecurringOccurrences(store, currentMonth).length;
  const invalidMovementCount = enrichedMovements.filter((m) => !m.isValid).length;

  // Proactive Alerts
  const alerts: SheetAlert[] = [];

  if (invalidMovementCount > 0) {
    alerts.push({
      id: 'alert-invalid-rows',
      severity: 'warning',
      title: `${invalidMovementCount} movement ${invalidMovementCount === 1 ? 'row needs' : 'rows need'} attention`,
      detail: 'Incomplete account, goal, date, or amount fields were skipped from balances.',
      targetTab: 'movements',
    });
  }

  const mismatchedMonths = monthlySummaries.filter((m) => !m.reconciled);
  if (mismatchedMonths.length > 0) {
    const first = mismatchedMonths[0];
    alerts.push({
      id: 'alert-reconciliation',
      severity: 'error',
      title: `Account vs. Goal balance mismatch (${formatEur(first.reconciliationDelta)})`,
      detail: `Starting in ${formatMonthLabel(first.month)}, total account initial balances differ from initial goal + Free balances.`,
      targetTab: 'goals',
    });
  }

  if (activeSummary) {
    if (activeSummary.freeBalance < -0.01) {
      alerts.push({
        id: 'alert-negative-free',
        severity: 'error',
        title: `Free balance is over-allocated (${formatEur(activeSummary.freeBalance)})`,
        detail: 'Allocated goal reserves exceed available cash. Reduce a reserve or add income.',
        targetTab: 'goals',
      });
    }

    const threshold = Math.max(0, store.configuration.lowBalanceThresholdEur || 0);
    for (const loc of locations) {
      if (loc.archived) continue;
      const bal = activeSummary.locationBalances[loc.id] ?? 0;
      if (bal < -0.01) {
        alerts.push({
          id: `alert-neg-loc-${loc.id}`,
          severity: 'error',
          title: `${loc.name} has a negative balance (${formatEur(bal)})`,
          detail: 'Check recent expenses or record a transfer into this account.',
          targetTab: 'movements',
        });
      } else if (threshold > 0 && bal < threshold) {
        alerts.push({
          id: `alert-low-loc-${loc.id}`,
          severity: 'warning',
          title: `${loc.name} is below ${formatEur(threshold)} (${formatEur(bal)})`,
          detail: 'Account balance crossed below your configured low-balance threshold.',
          targetTab: 'goals',
        });
      }
    }
  }

  for (const goal of goals) {
    if (goal.archived || goal.isDefaultFree || !goal.targetEur || goal.targetEur <= 0) continue;
    const bal = currentGoalBalances[goal.id] ?? 0;
    if (bal >= goal.targetEur) {
      alerts.push({
        id: `alert-goal-reached-${goal.id}`,
        severity: 'success',
        title: `Goal reached: ${goal.name} (${formatEur(bal)} / ${formatEur(goal.targetEur)})`,
        detail: 'Target amount achieved.',
        targetTab: 'goals',
      });
    }
  }

  if (pendingRecurringCount > 0) {
    alerts.push({
      id: 'alert-pending-recurring',
      severity: 'info',
      title: `${pendingRecurringCount} recurring ${pendingRecurringCount === 1 ? 'entry' : 'entries'} due up to ${formatMonthLabel(currentMonth)}`,
      detail: 'Apply recurring monthly rules to populate your ledger automatically.',
      targetTab: 'goals',
    });
  }

  return {
    currentMonth,
    months,
    freeGoalId,
    enrichedMovements,
    monthlySummaries,
    goalsMonthlyBalances,
    currentMonthSummary,
    latestSummary: activeSummary,
    currentLocationBalances,
    currentGoalBalances,
    pendingRecurringCount,
    invalidMovementCount,
    alerts,
  };
}
