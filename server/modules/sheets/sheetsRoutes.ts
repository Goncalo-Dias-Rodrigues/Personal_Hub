import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import type {
  SheetAccountLocation,
  SheetGoalSplit,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetSavingsGoal,
} from '../../../src/shared/types/index.ts';
import {
  computeGoalSplitAmounts,
  findMissingRecurringOccurrences,
  getCurrentMonthKey,
  normalizeMonthKey,
  roundEur,
  roundPercentage,
} from '../../../src/modules/sheets/sheetsEngine.ts';
import { isValidDateString, sanitizeText } from '../../shared/storage/pathSecurity.ts';
import {
  LocalSheetsStore,
  applyFinanceImportToStore,
  buildFinanceExportPayload,
  parseFinanceImportInput,
  previewFinanceImport,
} from './sheetsStore.ts';

const VALID_SHEET_TYPES: ReadonlySet<SheetMovementType> = new Set([
  'income',
  'expense',
  'transfer',
  'reserve',
]);

function parseGoalSplitsInput(
  rawSplits: unknown,
  totalEur: number,
  goals: SheetSavingsGoal[],
  freeGoalId: string
): SheetGoalSplit[] | undefined {
  if (rawSplits === undefined || rawSplits === null) return undefined;
  if (!Array.isArray(rawSplits)) {
    throw new Error('Goal splits must be a list of goals and percentages');
  }
  const goalIds = new Set(goals.map((g) => g.id));
  const merged = new Map<string, { percentage: number; amountEur: number; hasAllExact: boolean }>();
  for (const item of rawSplits) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const gid = sanitizeText(rec.goalId, 80);
    if (!gid) continue;
    if (!goalIds.has(gid)) {
      throw new Error('Selected goal in percentage split no longer exists');
    }
    const pct = roundPercentage(Math.max(0, Number(rec.percentage) || 0));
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
  let totalPct = 0;
  for (const v of merged.values()) {
    totalPct = roundPercentage(totalPct + v.percentage);
  }
  if (totalPct > 100.01) {
    throw new Error('Goal split percentages cannot exceed 100%');
  }
  if (totalPct < 99.99) {
    throw new Error('Goal split percentages must total 100%');
  }
  const entries = Array.from(merged.entries()).map(([goalId, v]) => ({
    goalId,
    percentage: v.percentage,
    ...(v.hasAllExact ? { amountEur: v.amountEur } : {}),
  }));
  return computeGoalSplitAmounts(totalEur, entries, freeGoalId);
}

export function createSheetsRouter(sheetsStore: LocalSheetsStore): Router {
  const router = Router();

  router.get('/sheets', async (_req: Request, res: Response) => {
    try {
      const currentMonth = getCurrentMonthKey();
      const data = await sheetsStore.mutate((current) => {
        const missing = findMissingRecurringOccurrences(current, currentMonth);
        if (missing.length === 0) {
          return { store: current, result: current };
        }
        const nextStore = {
          ...current,
          movements: [...current.movements, ...missing],
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(data);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load sheets store',
      });
    }
  });

  router.put('/sheets/config', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const startMonth =
          body.startMonth !== undefined
            ? normalizeMonthKey(String(body.startMonth)) ?? current.configuration.startMonth
            : current.configuration.startMonth;
        const extraFutureMonths =
          body.extraFutureMonths !== undefined && Number.isFinite(Number(body.extraFutureMonths))
            ? Math.max(0, Math.min(36, Math.round(Number(body.extraFutureMonths))))
            : current.configuration.extraFutureMonths;
        const lowBalanceThresholdEur =
          body.lowBalanceThresholdEur !== undefined && Number.isFinite(Number(body.lowBalanceThresholdEur))
            ? Math.max(0, Math.min(1_000_000, roundEur(Number(body.lowBalanceThresholdEur))))
            : current.configuration.lowBalanceThresholdEur;

        const nextStore = {
          ...current,
          configuration: {
            ...current.configuration,
            startMonth,
            extraFutureMonths,
            lowBalanceThresholdEur,
          },
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update sheet settings' });
    }
  });

  router.post('/sheets/locations', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const name = sanitizeText(body.name, 80);
      if (!name) throw new Error('Account name is required');
      const initialBalanceEur = Number.isFinite(Number(body.initialBalanceEur))
        ? roundEur(Number(body.initialBalanceEur))
        : 0;
      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const maxOrder = current.locations.reduce((m, l) => Math.max(m, l.order), -1);
        const created: SheetAccountLocation = {
          id: `loc-${crypto.randomUUID()}`,
          name,
          initialBalanceEur,
          archived: false,
          order: maxOrder + 1,
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = { ...current, locations: [...current.locations, created] };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create account' });
    }
  });

  router.put('/sheets/locations/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.locations.findIndex((l) => l.id === id);
        if (idx === -1) throw new Error('Account not found');
        const prev = current.locations[idx];
        const next: SheetAccountLocation = {
          ...prev,
          name: body.name !== undefined ? sanitizeText(body.name, 80) || prev.name : prev.name,
          initialBalanceEur:
            body.initialBalanceEur !== undefined && Number.isFinite(Number(body.initialBalanceEur))
              ? roundEur(Number(body.initialBalanceEur))
              : prev.initialBalanceEur,
          archived: typeof body.archived === 'boolean' ? body.archived : prev.archived,
          order:
            body.order !== undefined && Number.isFinite(Number(body.order))
              ? Number(body.order)
              : prev.order,
          updatedAt: new Date().toISOString(),
        };
        const locations = [...current.locations];
        locations[idx] = next;
        const nextStore = { ...current, locations };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update account' });
    }
  });

  router.delete('/sheets/locations/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        const activeCount = current.locations.filter((l) => !l.archived).length;
        const target = current.locations.find((l) => l.id === id);
        if (!target) throw new Error('Account not found');
        if (!target.archived && activeCount <= 1) {
          throw new Error('At least one active account is required');
        }
        const usedInMovements = current.movements.some(
          (m) => m.locationId === id || m.toLocationId === id
        );
        const locations = usedInMovements
          ? current.locations.map((l) => (l.id === id ? { ...l, archived: true } : l))
          : current.locations.filter((l) => l.id !== id);
        const nextStore = { ...current, locations };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove account' });
    }
  });

  router.post('/sheets/goals', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const name = sanitizeText(body.name, 80);
      if (!name) throw new Error('Goal name is required');
      const initialBalanceEur = Number.isFinite(Number(body.initialBalanceEur))
        ? roundEur(Number(body.initialBalanceEur))
        : 0;
      const targetRaw =
        body.targetEur === null || body.targetEur === undefined || body.targetEur === ''
          ? null
          : Number(body.targetEur);
      const targetEur =
        targetRaw !== null && Number.isFinite(targetRaw) && targetRaw > 0
          ? roundEur(targetRaw)
          : null;

      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const maxOrder = current.goals.reduce((m, g) => Math.max(m, g.order), -1);
        const created: SheetSavingsGoal = {
          id: `goal-${crypto.randomUUID()}`,
          name,
          initialBalanceEur,
          targetEur,
          isDefaultFree: false,
          archived: false,
          order: maxOrder + 1,
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = { ...current, goals: [...current.goals, created] };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create goal' });
    }
  });

  router.put('/sheets/goals/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.goals.findIndex((g) => g.id === id);
        if (idx === -1) throw new Error('Goal not found');
        const prev = current.goals[idx];
        const targetEur =
          body.targetEur === undefined
            ? prev.targetEur
            : body.targetEur === null || body.targetEur === ''
              ? null
              : Number.isFinite(Number(body.targetEur)) && Number(body.targetEur) > 0
                ? roundEur(Number(body.targetEur))
                : null;
        const next: SheetSavingsGoal = {
          ...prev,
          name:
            prev.isDefaultFree
              ? prev.name
              : body.name !== undefined
                ? sanitizeText(body.name, 80) || prev.name
                : prev.name,
          initialBalanceEur:
            body.initialBalanceEur !== undefined && Number.isFinite(Number(body.initialBalanceEur))
              ? roundEur(Number(body.initialBalanceEur))
              : prev.initialBalanceEur,
          targetEur: prev.isDefaultFree ? null : targetEur,
          archived: prev.isDefaultFree
            ? false
            : typeof body.archived === 'boolean'
              ? body.archived
              : prev.archived,
          order:
            body.order !== undefined && Number.isFinite(Number(body.order))
              ? Number(body.order)
              : prev.order,
          updatedAt: new Date().toISOString(),
        };
        const goals = [...current.goals];
        goals[idx] = next;
        const nextStore = { ...current, goals };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update goal' });
    }
  });

  router.delete('/sheets/goals/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        const target = current.goals.find((g) => g.id === id);
        if (!target) throw new Error('Goal not found');
        if (target.isDefaultFree) throw new Error('The Free envelope cannot be deleted');
        const usedInMovements = current.movements.some(
          (m) => m.goalId === id || m.toGoalId === id
        );
        const goals = usedInMovements
          ? current.goals.map((g) => (g.id === id ? { ...g, archived: true } : g))
          : current.goals.filter((g) => g.id !== id);
        const nextStore = { ...current, goals };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to remove goal' });
    }
  });

  router.post('/sheets/movements', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const date = typeof body.date === 'string' && isValidDateString(body.date) ? body.date : '';
      if (!date) throw new Error('Valid YYYY-MM-DD date is required');
      const type = VALID_SHEET_TYPES.has(body.type as SheetMovementType)
        ? (body.type as SheetMovementType)
        : 'expense';
      const amountEur = Number.isFinite(Number(body.amountEur))
        ? Math.max(0, roundEur(Math.abs(Number(body.amountEur))))
        : 0;
      if (amountEur <= 0) throw new Error('Amount must be greater than €0.00');
      const description = sanitizeText(body.description, 220);

      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const locationId = sanitizeText(body.locationId, 80);
        const toLocationId = sanitizeText(body.toLocationId, 80) || undefined;
        const goalSplits =
          type === 'income'
            ? parseGoalSplitsInput(body.goalSplits, amountEur, current.goals, freeGoalId)
            : undefined;
        const primarySplitGoalId =
          goalSplits && goalSplits.length > 0
            ? [...goalSplits].sort((a, b) => b.percentage - a.percentage)[0].goalId
            : undefined;
        const goalId = primarySplitGoalId || sanitizeText(body.goalId, 80) || freeGoalId;
        const toGoalId = sanitizeText(body.toGoalId, 80) || undefined;

        const created: SheetMovement = {
          id: `mov-${crypto.randomUUID()}`,
          date,
          type,
          description,
          amountEur,
          locationId,
          ...(type === 'transfer' && toLocationId ? { toLocationId } : {}),
          goalId,
          ...(type === 'reserve' && toGoalId ? { toGoalId } : {}),
          ...(goalSplits ? { goalSplits } : {}),
          createdAt: now,
          updatedAt: now,
        };
        const nextStore = { ...current, movements: [created, ...current.movements] };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save movement' });
    }
  });

  router.put('/sheets/movements/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.movements.findIndex((m) => m.id === id);
        if (idx === -1) throw new Error('Movement not found');
        const prev = current.movements[idx];
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const nextType =
          body.type !== undefined && VALID_SHEET_TYPES.has(body.type as SheetMovementType)
            ? (body.type as SheetMovementType)
            : prev.type;
        const nextDate =
          body.date !== undefined
            ? isValidDateString(body.date)
              ? body.date
              : (() => {
                  throw new Error('Valid YYYY-MM-DD date is required');
                })()
            : prev.date;
        const nextAmount =
          body.amountEur !== undefined
            ? Number.isFinite(Number(body.amountEur)) && Number(body.amountEur) > 0
              ? roundEur(Math.abs(Number(body.amountEur)))
              : (() => {
                  throw new Error('Amount must be greater than €0.00');
                })()
            : prev.amountEur;

        let nextGoalSplits: SheetGoalSplit[] | undefined;
        if (nextType === 'income') {
          if (body.goalSplits !== undefined) {
            nextGoalSplits = parseGoalSplitsInput(
              body.goalSplits,
              nextAmount,
              current.goals,
              freeGoalId
            );
          } else if (prev.goalSplits && prev.goalSplits.length > 0) {
            nextGoalSplits = computeGoalSplitAmounts(nextAmount, prev.goalSplits, freeGoalId);
          }
        }
        const primarySplitGoalId =
          nextGoalSplits && nextGoalSplits.length > 0
            ? [...nextGoalSplits].sort((a, b) => b.percentage - a.percentage)[0].goalId
            : undefined;

        const next: SheetMovement = {
          ...prev,
          date: nextDate,
          type: nextType,
          description:
            body.description !== undefined
              ? sanitizeText(body.description, 220)
              : prev.description,
          amountEur: nextAmount,
          locationId:
            body.locationId !== undefined
              ? sanitizeText(body.locationId, 80)
              : prev.locationId,
          toLocationId:
            nextType === 'transfer'
              ? body.toLocationId !== undefined
                ? sanitizeText(body.toLocationId, 80) || undefined
                : prev.toLocationId
              : undefined,
          goalId:
            primarySplitGoalId ??
            (body.goalId !== undefined
              ? sanitizeText(body.goalId, 80) || freeGoalId
              : prev.goalId || freeGoalId),
          toGoalId:
            nextType === 'reserve'
              ? body.toGoalId !== undefined
                ? sanitizeText(body.toGoalId, 80) || undefined
                : prev.toGoalId
              : undefined,
          goalSplits: nextGoalSplits,
          updatedAt: new Date().toISOString(),
        };
        if (!next.goalSplits) {
          delete next.goalSplits;
        }
        const movements = [...current.movements];
        movements[idx] = next;
        const nextStore = { ...current, movements };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update movement' });
    }
  });

  router.delete('/sheets/movements/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        const target = current.movements.find((m) => m.id === id);
        if (!target) throw new Error('Movement not found');
        const dismissed = new Set(current.dismissedRecurringKeys);
        if (target.recurringRuleId && target.recurringMonth) {
          dismissed.add(`${target.recurringRuleId}::${target.recurringMonth}`);
        }
        const nextStore = {
          ...current,
          movements: current.movements.filter((m) => m.id !== id),
          dismissedRecurringKeys: Array.from(dismissed).slice(-5000),
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Movement not found' });
    }
  });

  router.post('/sheets/recurring', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const type = VALID_SHEET_TYPES.has(body.type as SheetMovementType)
        ? (body.type as SheetMovementType)
        : 'expense';
      const amountEur = Number.isFinite(Number(body.amountEur))
        ? Math.max(0, roundEur(Math.abs(Number(body.amountEur))))
        : 0;
      if (amountEur <= 0) throw new Error('Amount must be greater than €0.00');
      const description = sanitizeText(body.description, 220) || 'Monthly recurring entry';
      const dayOfMonth = Number.isFinite(Number(body.dayOfMonth))
        ? Math.max(1, Math.min(28, Math.round(Number(body.dayOfMonth))))
        : 1;
      const startMonth =
        normalizeMonthKey(String(body.startMonth ?? '')) ?? getCurrentMonthKey();
      const endMonth = normalizeMonthKey(String(body.endMonth ?? '')) ?? undefined;

      const updated = await sheetsStore.mutate((current) => {
        const now = new Date().toISOString();
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const goalSplitStrategy =
          type === 'income' && body.goalSplitStrategy === 'even_exclude_free'
            ? ('even_exclude_free' as const)
            : undefined;
        const goalSplits =
          type === 'income' && !goalSplitStrategy
            ? parseGoalSplitsInput(body.goalSplits, amountEur, current.goals, freeGoalId)
            : undefined;
        const primarySplitGoalId =
          goalSplits && goalSplits.length > 0
            ? [...goalSplits].sort((a, b) => b.percentage - a.percentage)[0].goalId
            : undefined;
        const rule: SheetRecurringRule = {
          id: `rec-${crypto.randomUUID()}`,
          active: typeof body.active === 'boolean' ? body.active : true,
          dayOfMonth,
          type,
          description,
          amountEur,
          locationId: sanitizeText(body.locationId, 80) || current.locations[0].id,
          ...(type === 'transfer' && sanitizeText(body.toLocationId, 80)
            ? { toLocationId: sanitizeText(body.toLocationId, 80) }
            : {}),
          goalId: primarySplitGoalId || sanitizeText(body.goalId, 80) || freeGoalId,
          ...(type === 'reserve' && sanitizeText(body.toGoalId, 80)
            ? { toGoalId: sanitizeText(body.toGoalId, 80) }
            : {}),
          ...(goalSplits ? { goalSplits } : {}),
          ...(goalSplitStrategy ? { goalSplitStrategy } : {}),
          startMonth,
          ...(endMonth ? { endMonth } : {}),
          createdAt: now,
          updatedAt: now,
        };
        const withRule = { ...current, recurringRules: [rule, ...current.recurringRules] };
        const materialized =
          body.applyNow !== false
            ? findMissingRecurringOccurrences(withRule, getCurrentMonthKey())
            : [];
        const nextStore = {
          ...withRule,
          movements: [...materialized, ...withRule.movements],
        };
        return { store: nextStore, result: nextStore };
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create recurring rule' });
    }
  });

  router.put('/sheets/recurring/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const updated = await sheetsStore.mutate((current) => {
        const idx = current.recurringRules.findIndex((r) => r.id === id);
        if (idx === -1) throw new Error('Recurring rule not found');
        const prev = current.recurringRules[idx];
        const nextType =
          body.type !== undefined && VALID_SHEET_TYPES.has(body.type as SheetMovementType)
            ? (body.type as SheetMovementType)
            : prev.type;
        const freeGoalId = current.goals.find((g) => g.isDefaultFree)?.id ?? current.goals[0].id;
        const nextAmountEur =
          body.amountEur !== undefined && Number.isFinite(Number(body.amountEur)) && Number(body.amountEur) > 0
            ? roundEur(Math.abs(Number(body.amountEur)))
            : prev.amountEur;
        let nextGoalSplitStrategy: SheetRecurringRule['goalSplitStrategy'];
        let nextRuleSplits: SheetGoalSplit[] | undefined;
        if (nextType === 'income') {
          if (body.goalSplitStrategy === 'even_exclude_free') {
            nextGoalSplitStrategy = 'even_exclude_free';
            nextRuleSplits = undefined;
          } else if (body.goalSplitStrategy === null || body.goalSplitStrategy === 'custom') {
            nextGoalSplitStrategy = undefined;
            if (body.goalSplits !== undefined) {
              nextRuleSplits = parseGoalSplitsInput(
                body.goalSplits,
                nextAmountEur,
                current.goals,
                freeGoalId
              );
            }
          } else {
            nextGoalSplitStrategy = prev.goalSplitStrategy;
            if (nextGoalSplitStrategy === 'even_exclude_free') {
              nextRuleSplits = undefined;
            } else if (body.goalSplits !== undefined) {
              nextRuleSplits = parseGoalSplitsInput(
                body.goalSplits,
                nextAmountEur,
                current.goals,
                freeGoalId
              );
            } else if (prev.goalSplits && prev.goalSplits.length > 0) {
              nextRuleSplits = computeGoalSplitAmounts(nextAmountEur, prev.goalSplits, freeGoalId);
            }
          }
        }
        const primarySplitGoalId =
          nextRuleSplits && nextRuleSplits.length > 0
            ? [...nextRuleSplits].sort((a, b) => b.percentage - a.percentage)[0].goalId
            : undefined;

        const next: SheetRecurringRule = {
          ...prev,
          active: typeof body.active === 'boolean' ? body.active : prev.active,
          dayOfMonth:
            body.dayOfMonth !== undefined && Number.isFinite(Number(body.dayOfMonth))
              ? Math.max(1, Math.min(28, Math.round(Number(body.dayOfMonth))))
              : prev.dayOfMonth,
          type: nextType,
          description:
            body.description !== undefined
              ? sanitizeText(body.description, 220) || prev.description
              : prev.description,
          amountEur: nextAmountEur,
          locationId:
            body.locationId !== undefined
              ? sanitizeText(body.locationId, 80) || prev.locationId
              : prev.locationId,
          toLocationId:
            nextType === 'transfer'
              ? body.toLocationId !== undefined
                ? sanitizeText(body.toLocationId, 80) || undefined
                : prev.toLocationId
              : undefined,
          goalId:
            primarySplitGoalId ??
            (body.goalId !== undefined
              ? sanitizeText(body.goalId, 80) || prev.goalId
              : prev.goalId),
          toGoalId:
            nextType === 'reserve'
              ? body.toGoalId !== undefined
                ? sanitizeText(body.toGoalId, 80) || undefined
                : prev.toGoalId
              : undefined,
          goalSplits: nextRuleSplits,
          goalSplitStrategy: nextGoalSplitStrategy,
          startMonth:
            body.startMonth !== undefined
              ? normalizeMonthKey(String(body.startMonth)) ?? prev.startMonth
              : prev.startMonth,
          endMonth:
            body.endMonth === null || body.endMonth === ''
              ? undefined
              : body.endMonth !== undefined
                ? normalizeMonthKey(String(body.endMonth)) ?? prev.endMonth
                : prev.endMonth,
          updatedAt: new Date().toISOString(),
        };
        if (!next.goalSplits) {
          delete next.goalSplits;
        }
        if (!next.goalSplitStrategy) {
          delete next.goalSplitStrategy;
        }
        const recurringRules = [...current.recurringRules];
        recurringRules[idx] = next;
        const nextStore = { ...current, recurringRules };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update recurring rule' });
    }
  });

  router.delete('/sheets/recurring/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id ?? '').trim();
      const updated = await sheetsStore.mutate((current) => {
        if (!current.recurringRules.some((r) => r.id === id)) {
          throw new Error('Recurring rule not found');
        }
        const nextStore = {
          ...current,
          recurringRules: current.recurringRules.filter((r) => r.id !== id),
        };
        return { store: nextStore, result: nextStore };
      });
      res.json(updated);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Recurring rule not found' });
    }
  });

  router.post('/sheets/recurring/apply', async (req: Request, res: Response) => {
    try {
      const upToMonth =
        typeof req.body?.upToMonth === 'string'
          ? normalizeMonthKey(req.body.upToMonth) ?? getCurrentMonthKey()
          : getCurrentMonthKey();
      const outcome = await sheetsStore.mutate((current) => {
        const created = findMissingRecurringOccurrences(current, upToMonth);
        const nextStore =
          created.length > 0
            ? { ...current, movements: [...created, ...current.movements] }
            : current;
        return {
          store: nextStore,
          result: { store: nextStore, appliedCount: created.length },
        };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to apply recurring rules' });
    }
  });

  router.post('/sheets/import/preview', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const parsed = await parseFinanceImportInput({
        fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
        base64Content: typeof body.base64Content === 'string' ? body.base64Content : undefined,
        textContent: typeof body.textContent === 'string' ? body.textContent : undefined,
      });
      const current = await sheetsStore.read();
      const preview = previewFinanceImport(current, parsed);
      res.json({ preview, parsed });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not parse spreadsheet file',
      });
    }
  });

  router.post('/sheets/import/commit', async (req: Request, res: Response) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const mode = body.mode === 'replace' ? 'replace' : 'merge';
      const parsed =
        body.parsed && typeof body.parsed === 'object'
          ? (body.parsed as Parameters<typeof applyFinanceImportToStore>[1])
          : await parseFinanceImportInput({
              fileName: typeof body.fileName === 'string' ? body.fileName : undefined,
              mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
              base64Content: typeof body.base64Content === 'string' ? body.base64Content : undefined,
              textContent: typeof body.textContent === 'string' ? body.textContent : undefined,
            });

      const outcome = await sheetsStore.mutate((current) => {
        const applied = applyFinanceImportToStore(current, parsed, mode);
        return { store: applied.store, result: applied };
      });
      res.json(outcome);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to import finance sheet',
      });
    }
  });

  router.get('/sheets/export', async (req: Request, res: Response) => {
    try {
      const rawFmt = String(req.query?.format ?? 'xlsx').toLowerCase();
      const format = rawFmt === 'csv' || rawFmt === 'json' ? rawFmt : 'xlsx';
      const current = await sheetsStore.read();
      const payload = await buildFinanceExportPayload(current, format);
      res.setHeader('Content-Type', payload.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${payload.filename}"`);
      res.send(payload.buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to export finance sheet',
      });
    }
  });

  return router;
}
