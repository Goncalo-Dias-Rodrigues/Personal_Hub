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
  income: 'Money coming in (salary, gift, refund). Adds to an account and a goal (defaults to Free).',
  expense: 'Money going out. Subtracts from an account and a goal (defaults to Free).',
  transfer: 'Move money between two accounts (e.g., MB Way to Cash). Total cash stays unchanged.',
  reserve: 'Allocate money between goals (e.g., Free to Car). Account balances stay unchanged.',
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
  rawSplits: ReadonlyArray<{ goalId: string; percentage: number }>,
  freeGoalId: string
): Array<{ goalId: string; percentage: number; amountEur: number }> {
  const byGoal = new Map<string, number>();
  for (const s of rawSplits) {
    if (!s || typeof s.goalId !== 'string' || !s.goalId.trim()) continue;
    const pct = roundPercentage(Math.max(0, Math.min(100, Number(s.percentage) || 0)));
    if (pct <= 0) continue;
    byGoal.set(s.goalId.trim(), roundPercentage((byGoal.get(s.goalId.trim()) ?? 0) + pct));
  }
  if (byGoal.size === 0) return [];

  let pctSum = 0;
  for (const pct of byGoal.values()) {
    pctSum = roundPercentage(pctSum + pct);
  }
  if (pctSum <= 0) return [];

  if (pctSum < 99.99 && freeGoalId) {
    const rem = roundPercentage(100 - pctSum);
    byGoal.set(freeGoalId, roundPercentage((byGoal.get(freeGoalId) ?? 0) + rem));
    pctSum = roundPercentage(pctSum + rem);
  }

  const entries = Array.from(byGoal.entries()).map(([goalId, percentage]) => ({
    goalId,
    percentage,
  }));

  const totalCents = Math.max(0, Math.round(roundEur(totalEur) * 100));
  if (totalCents === 0) {
    return entries.map((e) => ({ ...e, amountEur: 0 }));
  }

  const calcs = entries.map((entry, idx) => {
    const exactCents = (totalCents * entry.percentage) / pctSum;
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
  const leftover = totalCents - allocatedCents;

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

  const nowIso = new Date().toISOString();
  const generated: SheetMovement[] = [];

  for (const rule of store.recurringRules) {
    if (!rule.active) continue;
    const ruleStart = normalizeMonthKey(rule.startMonth) ?? store.configuration.startMonth;
    const ruleEnd = normalizeMonthKey(rule.endMonth);
    const effectiveEnd =
      ruleEnd && compareMonths(ruleEnd, upToMonth) < 0 ? ruleEnd : upToMonth;
    if (compareMonths(effectiveEnd, ruleStart) < 0) continue;

    const span = enumerateMonths(ruleStart, effectiveEnd);
    const computedSplits: SheetGoalSplit[] | undefined =
      rule.type === 'income' && Array.isArray(rule.goalSplits) && rule.goalSplits.length > 0
        ? computeGoalSplitAmounts(rule.amountEur, rule.goalSplits, freeGoalId)
        : undefined;

    for (const ym of span) {
      const key = `${rule.id}::${ym}`;
      if (existingKeys.has(key) || dismissed.has(key)) continue;
      generated.push({
        id: `mov-rec-${rule.id}-${ym}`,
        date: clampDayForMonth(ym, rule.dayOfMonth),
        type: rule.type,
        description: rule.description,
        amountEur: roundEur(rule.amountEur),
        locationId: rule.locationId,
        ...(rule.toLocationId ? { toLocationId: rule.toLocationId } : {}),
        goalId: rule.goalId,
        ...(rule.toGoalId ? { toGoalId: rule.toGoalId } : {}),
        ...(computedSplits && computedSplits.length > 0 ? { goalSplits: computedSplits } : {}),
        recurringRuleId: rule.id,
        recurringMonth: ym,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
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
