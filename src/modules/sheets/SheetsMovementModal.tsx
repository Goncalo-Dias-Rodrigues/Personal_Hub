import { ArrowLeftRight, Equal, Percent, Repeat, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  SheetAccountLocation,
  SheetGoalSplit,
  SheetGoalSplitStrategy,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetSavingsGoal,
} from '../../shared/types/index.ts';
import {
  MOVEMENT_TYPE_HINTS,
  MOVEMENT_TYPE_LABELS,
  computeEvenGoalSplitExcludingFree,
  computeGoalSplitAmounts,
  formatEur,
  getCurrentMonthKey,
  getTodayIsoDate,
  roundEur,
  roundPercentage,
} from './sheetsEngine.ts';

export type SheetsEntryModalState =
  | {
      kind: 'movement';
      editing?: SheetMovement | null;
      defaultType?: SheetMovementType;
      defaultFromGoalId?: string;
      defaultToGoalId?: string;
    }
  | { kind: 'recurring'; editing?: SheetRecurringRule | null }
  | null;

interface SheetsMovementModalProps {
  state: SheetsEntryModalState;
  locations: SheetAccountLocation[];
  goals: SheetSavingsGoal[];
  goalBalances: Record<string, number>;
  freeGoalId: string;
  defaultStartMonth: string;
  onClose: () => void;
  onSaveMovement: (payload: {
    id?: string;
    date: string;
    type: SheetMovementType;
    description: string;
    amountEur: number;
    locationId: string;
    toLocationId?: string;
    goalId: string;
    toGoalId?: string;
    goalSplits?: SheetGoalSplit[] | null;
  }) => Promise<void>;
  onSaveRecurring: (payload: {
    id?: string;
    active: boolean;
    dayOfMonth: number;
    type: SheetMovementType;
    description: string;
    amountEur: number;
    locationId: string;
    toLocationId?: string;
    goalId: string;
    toGoalId?: string;
    goalSplits?: SheetGoalSplit[] | null;
    goalSplitStrategy?: SheetGoalSplitStrategy | null;
    startMonth: string;
    endMonth?: string;
  }) => Promise<void>;
}

const TYPES_ORDER: SheetMovementType[] = ['expense', 'income', 'transfer', 'reserve'];

export function SheetsMovementModal({
  state,
  locations,
  goals,
  goalBalances,
  freeGoalId,
  defaultStartMonth,
  onClose,
  onSaveMovement,
  onSaveRecurring,
}: SheetsMovementModalProps) {
  const activeLocations = locations.filter((l) => !l.archived);
  const activeGoals = goals.filter((g) => !g.archived);
  const nonFreeGoals = activeGoals.filter((g) => g.id !== freeGoalId && !g.isDefaultFree);

  const [type, setType] = useState<SheetMovementType>('expense');
  const [date, setDate] = useState(getTodayIsoDate());
  const [description, setDescription] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [locationId, setLocationId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [goalId, setGoalId] = useState(freeGoalId);
  const [toGoalId, setToGoalId] = useState('');

  // Income allocation state: single goal, smart even split excluding Free, or custom %
  const [goalAllocationMode, setGoalAllocationMode] = useState<'single' | 'even' | 'split'>('single');
  const [splitPctStrings, setSplitPctStrings] = useState<Record<string, string>>({});
  const [autoAssignFree, setAutoAssignFree] = useState(true);

  // Recurring fields
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [startMonth, setStartMonth] = useState(defaultStartMonth || getCurrentMonthKey());
  const [endMonth, setEndMonth] = useState('');
  const [active, setActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingSplitGoalIds = useMemo(() => {
    const ids = new Set<string>();
    const editingSplits = state?.editing?.goalSplits;
    if (Array.isArray(editingSplits)) {
      for (const s of editingSplits) {
        if (s.goalId) ids.add(s.goalId);
      }
    }
    return ids;
  }, [state]);

  const splitEligibleGoals = useMemo(
    () => goals.filter((g) => !g.archived || existingSplitGoalIds.has(g.id)),
    [goals, existingSplitGoalIds]
  );

  function buildInitialSplitMap(
    selectedSingleGoalId: string,
    existingSplits?: SheetGoalSplit[]
  ): { map: Record<string, string>; autoFree: boolean } {
    const map: Record<string, string> = {};
    for (const g of splitEligibleGoals) {
      map[g.id] = '0';
    }
    if (Array.isArray(existingSplits) && existingSplits.length > 0) {
      for (const s of existingSplits) {
        if (s.goalId) {
          map[s.goalId] = String(roundPercentage(s.percentage));
        }
      }
      return { map, autoFree: false };
    }
    const targetGoalId = selectedSingleGoalId || freeGoalId;
    if (targetGoalId) {
      map[targetGoalId] = '100';
    }
    return { map, autoFree: targetGoalId === freeGoalId };
  }

  useEffect(() => {
    if (!state) return;
    setError(null);
    const firstLoc = activeLocations[0]?.id ?? locations[0]?.id ?? '';
    const secondLoc = activeLocations[1]?.id ?? locations[1]?.id ?? '';
    const firstCustomGoal = nonFreeGoals[0]?.id ?? '';

    if (state.kind === 'movement') {
      const m = state.editing;
      if (m) {
        setType(m.type);
        setDate(m.date || getTodayIsoDate());
        setDescription(m.description);
        setAmountStr(m.amountEur > 0 ? String(m.amountEur) : '');
        setLocationId(m.locationId || firstLoc);
        setToLocationId(m.toLocationId || secondLoc);
        setGoalId(m.goalId || freeGoalId);
        setToGoalId(m.toGoalId || firstCustomGoal);
        const hasSplits = m.type === 'income' && Array.isArray(m.goalSplits) && m.goalSplits.length > 0;
        setGoalAllocationMode(hasSplits ? 'split' : 'single');
        const init = buildInitialSplitMap(m.goalId || freeGoalId, m.goalSplits);
        setSplitPctStrings(init.map);
        setAutoAssignFree(init.autoFree);
      } else {
        const defaultFrom = state.defaultFromGoalId || freeGoalId;
        const fallbackTo =
          state.defaultToGoalId && state.defaultToGoalId !== defaultFrom
            ? state.defaultToGoalId
            : activeGoals.find((g) => g.id !== defaultFrom)?.id ?? firstCustomGoal;
        setType(state.defaultType ?? 'expense');
        setDate(getTodayIsoDate());
        setDescription('');
        setAmountStr('');
        setLocationId(firstLoc);
        setToLocationId(secondLoc);
        setGoalId(defaultFrom);
        setToGoalId(fallbackTo);
        setGoalAllocationMode('single');
        const init = buildInitialSplitMap(defaultFrom);
        setSplitPctStrings(init.map);
        setAutoAssignFree(true);
      }
    } else {
      const r = state.editing;
      if (r) {
        setType(r.type);
        setDayOfMonth(r.dayOfMonth);
        setDescription(r.description);
        setAmountStr(r.amountEur > 0 ? String(r.amountEur) : '');
        setLocationId(r.locationId || firstLoc);
        setToLocationId(r.toLocationId || secondLoc);
        setGoalId(r.goalId || freeGoalId);
        setToGoalId(r.toGoalId || firstCustomGoal);
        setStartMonth(r.startMonth || getCurrentMonthKey());
        setEndMonth(r.endMonth || '');
        setActive(r.active);
        const isEvenAuto = r.type === 'income' && r.goalSplitStrategy === 'even_exclude_free';
        const hasSplits = r.type === 'income' && Array.isArray(r.goalSplits) && r.goalSplits.length > 0;
        setGoalAllocationMode(isEvenAuto ? 'even' : hasSplits ? 'split' : 'single');
        const init = buildInitialSplitMap(r.goalId || freeGoalId, r.goalSplits);
        setSplitPctStrings(init.map);
        setAutoAssignFree(init.autoFree);
      } else {
        setType('income');
        setDayOfMonth(1);
        setDescription('');
        setAmountStr('');
        setLocationId(firstLoc);
        setToLocationId(secondLoc);
        setGoalId(freeGoalId);
        setToGoalId(firstCustomGoal);
        setStartMonth(getCurrentMonthKey());
        setEndMonth('');
        setActive(true);
        setGoalAllocationMode('single');
        const init = buildInitialSplitMap(freeGoalId);
        setSplitPctStrings(init.map);
        setAutoAssignFree(true);
      }
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  const numericAmount = useMemo(() => {
    const parsed = Number(amountStr.replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountStr]);

  const evenSplitResult = useMemo(
    () => computeEvenGoalSplitExcludingFree(numericAmount, goals, goalBalances, freeGoalId),
    [numericAmount, goals, goalBalances, freeGoalId]
  );

  const parsedSplitValues = useMemo(() => {
    const entries = splitEligibleGoals.map((g) => {
      const raw = (splitPctStrings[g.id] ?? '').replace(',', '.').trim();
      const num = raw === '' ? 0 : Number(raw);
      const safe = Number.isFinite(num) ? Math.max(0, Math.min(100, roundPercentage(num))) : 0;
      return { goalId: g.id, percentage: safe };
    });
    const totalPct = roundPercentage(entries.reduce((sum, e) => sum + e.percentage, 0));
    const remainingPct = roundPercentage(100 - totalPct);
    const previewSplits =
      numericAmount > 0 && Math.abs(totalPct - 100) <= 0.01
        ? computeGoalSplitAmounts(numericAmount, entries, freeGoalId)
        : [];
    const previewAmountByGoal = new Map(previewSplits.map((s) => [s.goalId, s.amountEur]));
    return { entries, totalPct, remainingPct, previewAmountByGoal };
  }, [splitEligibleGoals, splitPctStrings, numericAmount, freeGoalId]);

  if (!state) return null;

  function handleSplitPctChange(targetGoalId: string, rawVal: string) {
    setError(null);
    const normalized = rawVal.replace(',', '.');
    if (normalized !== '' && !/^\d{0,3}(\.\d{0,2})?$/.test(normalized)) {
      return;
    }

    const isFreeGoal = targetGoalId === freeGoalId;
    if (isFreeGoal) {
      // Direct edit of Free switches off automatic Free balancing so user can set Free to 0% or any exact %
      setAutoAssignFree(false);
      setSplitPctStrings((prev) => ({ ...prev, [targetGoalId]: rawVal }));
      return;
    }

    setSplitPctStrings((prev) => {
      const next = { ...prev, [targetGoalId]: rawVal };
      if (autoAssignFree && freeGoalId) {
        let nonFreeSum = 0;
        for (const g of splitEligibleGoals) {
          if (g.id === freeGoalId) continue;
          const v = Number((next[g.id] ?? '').replace(',', '.'));
          if (Number.isFinite(v) && v > 0) {
            nonFreeSum = roundPercentage(nonFreeSum + v);
          }
        }
        next[freeGoalId] = String(Math.max(0, roundPercentage(100 - nonFreeSum)));
      }
      return next;
    });
  }

  function handleEqualSplit() {
    setError(null);
    if (splitEligibleGoals.length === 0) return;
    setAutoAssignFree(false);
    const count = splitEligibleGoals.length;
    const baseBps = Math.floor(10000 / count);
    let remainderBps = 10000 - baseBps * count;
    const next: Record<string, string> = {};
    for (const g of splitEligibleGoals) {
      const extra = remainderBps > 0 ? 1 : 0;
      if (remainderBps > 0) remainderBps -= 1;
      next[g.id] = String(roundPercentage((baseBps + extra) / 100));
    }
    setSplitPctStrings(next);
  }

  function handleEqualSplitExclFree() {
    setError(null);
    setAutoAssignFree(false);
    const result = computeEvenGoalSplitExcludingFree(numericAmount, goals, goalBalances, freeGoalId);
    const next: Record<string, string> = {};
    for (const g of splitEligibleGoals) {
      next[g.id] = String(result.percentagesByGoal[g.id] ?? 0);
    }
    setSplitPctStrings(next);
  }

  function handleResetFree100() {
    setError(null);
    setAutoAssignFree(true);
    const next: Record<string, string> = {};
    for (const g of splitEligibleGoals) {
      next[g.id] = g.id === freeGoalId ? '100' : '0';
    }
    setSplitPctStrings(next);
  }

  function handleSendRemainderToFree() {
    if (!freeGoalId) return;
    setError(null);
    setSplitPctStrings((prev) => {
      let nonFreeSum = 0;
      for (const g of splitEligibleGoals) {
        if (g.id === freeGoalId) continue;
        const v = Number((prev[g.id] ?? '').replace(',', '.'));
        if (Number.isFinite(v) && v > 0) {
          nonFreeSum = roundPercentage(nonFreeSum + v);
        }
      }
      return {
        ...prev,
        [freeGoalId]: String(Math.max(0, roundPercentage(100 - nonFreeSum))),
      };
    });
  }

  function handleToggleAutoFree(checked: boolean) {
    setAutoAssignFree(checked);
    if (checked) {
      handleSendRemainderToFree();
    }
  }

  function switchAllocationMode(mode: 'single' | 'even' | 'split') {
    setError(null);
    setGoalAllocationMode(mode);
    if (mode === 'split') {
      const hasAnyValue = splitEligibleGoals.some((g) => (Number(splitPctStrings[g.id]) || 0) > 0);
      if (!hasAnyValue) {
        const init = buildInitialSplitMap(goalId);
        setSplitPctStrings(init.map);
        setAutoAssignFree(init.autoFree);
      }
    }
  }

  function handleSwapReserveGoals() {
    setError(null);
    const prevFrom = goalId;
    const prevTo = toGoalId;
    setGoalId(prevTo || freeGoalId);
    setToGoalId(prevFrom);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!state) return;
    const currentState = state;
    setError(null);

    const parsedAmount = Number(amountStr.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a positive amount in euros.');
      return;
    }

    let finalGoalSplits: SheetGoalSplit[] | null | undefined;
    let finalGoalSplitStrategy: SheetGoalSplitStrategy | null | undefined;
    let effectiveSingleGoalId = goalId || freeGoalId;

    if (type === 'income' || type === 'expense') {
      if (!locationId) {
        setError('Select an account.');
        return;
      }
      if (type === 'income' && goalAllocationMode === 'even') {
        const computedEven = computeEvenGoalSplitExcludingFree(
          parsedAmount,
          goals,
          goalBalances,
          freeGoalId
        );
        if (currentState.kind === 'recurring') {
          finalGoalSplitStrategy = 'even_exclude_free';
          finalGoalSplits = null;
        } else {
          finalGoalSplits = computedEven.splits;
        }
        const primary = [...computedEven.splits].sort((a, b) => b.percentage - a.percentage)[0];
        if (primary) {
          effectiveSingleGoalId = primary.goalId;
        }
      } else if (type === 'income' && goalAllocationMode === 'split') {
        finalGoalSplitStrategy = null;
        const { entries, totalPct, remainingPct } = parsedSplitValues;
        if (totalPct > 100.01) {
          setError(
            `Goal split percentages total ${totalPct}%. Reduce by ${roundPercentage(totalPct - 100)}% so they equal 100%.`
          );
          return;
        }
        if (totalPct < 99.99) {
          setError(
            `Goal split percentages total ${totalPct}%. Allocate the remaining ${remainingPct}% across goals (or assign remainder to Free).`
          );
          return;
        }
        const computed = computeGoalSplitAmounts(parsedAmount, entries, freeGoalId);
        if (computed.length === 0) {
          setError('Allocate at least one goal with a percentage greater than 0%.');
          return;
        }
        finalGoalSplits = computed;
        const primary = [...computed].sort((a, b) => b.percentage - a.percentage)[0];
        if (primary) {
          effectiveSingleGoalId = primary.goalId;
        }
      } else if (type === 'income') {
        finalGoalSplitStrategy = null;
        if (currentState.editing?.goalSplits?.length) {
          // Explicit null tells PUT endpoint to clear prior split when user switched back to Single Goal
          finalGoalSplits = null;
        }
      }
    } else if (type === 'transfer') {
      if (!locationId || !toLocationId) {
        setError('Select both source and destination accounts.');
        return;
      }
      if (locationId === toLocationId) {
        setError('Source and destination accounts must be different.');
        return;
      }
    } else if (type === 'reserve') {
      if (!goalId || !toGoalId) {
        setError('Select both source and destination goals.');
        return;
      }
      if (goalId === toGoalId) {
        setError('Source and destination goals must be different.');
        return;
      }
    }

    setSaving(true);
    try {
      if (currentState.kind === 'movement') {
        await onSaveMovement({
          id: currentState.editing?.id,
          date,
          type,
          description: description.trim(),
          amountEur: parsedAmount,
          locationId: type === 'reserve' ? '' : locationId,
          ...(type === 'transfer' ? { toLocationId } : {}),
          goalId: type === 'transfer' ? freeGoalId : effectiveSingleGoalId,
          ...(type === 'reserve' ? { toGoalId } : {}),
          ...(finalGoalSplits !== undefined ? { goalSplits: finalGoalSplits } : {}),
        });
      } else {
        await onSaveRecurring({
          id: currentState.editing?.id,
          active,
          dayOfMonth,
          type,
          description: description.trim() || 'Monthly recurring entry',
          amountEur: parsedAmount,
          locationId: type === 'reserve' ? (activeLocations[0]?.id ?? '') : locationId,
          ...(type === 'transfer' ? { toLocationId } : {}),
          goalId: type === 'transfer' ? freeGoalId : effectiveSingleGoalId,
          ...(type === 'reserve' ? { toGoalId } : {}),
          ...(finalGoalSplits !== undefined ? { goalSplits: finalGoalSplits } : {}),
          ...(finalGoalSplitStrategy !== undefined
            ? { goalSplitStrategy: finalGoalSplitStrategy }
            : {}),
          startMonth,
          ...(endMonth ? { endMonth } : {}),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry');
    } finally {
      setSaving(false);
    }
  }

  const splitStatusTone =
    Math.abs(parsedSplitValues.totalPct - 100) <= 0.01
      ? 'text-emerald-400'
      : parsedSplitValues.totalPct > 100.01
        ? 'text-rose-400'
        : 'text-amber-300';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-entry-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2">
            {state.kind === 'recurring' && <Repeat size={16} className="text-blue-400" />}
            <h2
              id="sheets-entry-modal-title"
              className="font-display text-base font-semibold text-slate-50"
            >
              {state.kind === 'movement'
                ? state.editing
                  ? type === 'reserve'
                    ? 'Edit Goal Move'
                    : 'Edit Movement'
                  : type === 'reserve'
                    ? 'Move Between Goals'
                    : 'New Movement'
                : state.editing
                  ? 'Edit Monthly Recurring Rule'
                  : 'New Monthly Recurring Rule'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Type Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300">Movement Type</label>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-lg bg-[#090D16] border border-white/[0.08]">
              {TYPES_ORDER.map((t) => {
                const selected = type === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t);
                      setError(null);
                    }}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    }`}
                  >
                    {t === 'reserve' ? 'Goal Move' : MOVEMENT_TYPE_LABELS[t]}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">{MOVEMENT_TYPE_HINTS[type]}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {state.kind === 'movement' ? (
              <div className="space-y-1">
                <label htmlFor="sheet-mov-date" className="text-xs font-medium text-slate-300">
                  Date
                </label>
                <input
                  id="sheet-mov-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label htmlFor="sheet-rec-day" className="text-xs font-medium text-slate-300">
                  Day of Month (1–28)
                </label>
                <input
                  id="sheet-rec-day"
                  type="number"
                  min={1}
                  max={28}
                  required
                  value={dayOfMonth}
                  onChange={(e) =>
                    setDayOfMonth(Math.max(1, Math.min(28, Number(e.target.value) || 1)))
                  }
                  className="w-full h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="sheet-mov-amount" className="text-xs font-medium text-slate-300">
                Amount (EUR)
              </label>
              <input
                id="sheet-mov-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="sheet-mov-desc" className="text-xs font-medium text-slate-300">
              Description
            </label>
            <input
              id="sheet-mov-desc"
              type="text"
              placeholder={
                type === 'income'
                  ? 'e.g. Monthly salary'
                  : type === 'expense'
                    ? 'e.g. Groceries, jacket...'
                    : type === 'transfer'
                      ? 'e.g. ATM withdrawal to Cash'
                      : 'e.g. Set aside for Car'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Account / Goal Contextual Selectors */}
          {type === 'expense' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="sheet-mov-loc" className="text-xs font-medium text-slate-300">
                  Account
                </label>
                <select
                  id="sheet-mov-loc"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.archived ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="sheet-mov-goal" className="text-xs font-medium text-slate-300">
                  Goal Envelope
                </label>
                <select
                  id="sheet-mov-goal"
                  value={goalId}
                  onChange={(e) => setGoalId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                      {g.archived ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {type === 'income' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="sheet-mov-loc" className="text-xs font-medium text-slate-300">
                  Account
                </label>
                <select
                  id="sheet-mov-loc"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.archived ? ' (Archived)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Goal Allocation</label>
                <div className="grid grid-cols-3 gap-1 p-1 h-9 rounded-lg bg-[#090D16] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => switchAllocationMode('single')}
                    className={`px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      goalAllocationMode === 'single'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    Single Goal
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAllocationMode('even')}
                    className={`inline-flex items-center justify-center gap-1 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      goalAllocationMode === 'even'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Equal size={11} />
                    <span>Even (No Free)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchAllocationMode('split')}
                    className={`inline-flex items-center justify-center gap-1 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      goalAllocationMode === 'split'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <Percent size={11} />
                    <span>Custom %</span>
                  </button>
                </div>
              </div>

              {goalAllocationMode === 'single' ? (
                <div className="space-y-1">
                  <label htmlFor="sheet-mov-goal" className="text-xs font-medium text-slate-300">
                    Goal Envelope
                  </label>
                  <select
                    id="sheet-mov-goal"
                    value={goalId}
                    onChange={(e) => setGoalId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                        {g.archived ? ' (Archived)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : goalAllocationMode === 'even' ? (
                <div className="rounded-lg bg-[#090D16] border border-white/[0.08] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">
                      Even Split (Excludes Free &amp; 100% Goals)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleEqualSplitExclFree();
                        setGoalAllocationMode('split');
                      }}
                      className="text-[11px] text-blue-400 hover:text-blue-300 font-medium"
                    >
                      Edit as Custom %
                    </button>
                  </div>

                  {evenSplitResult.totalNonFreeCount === 0 ? (
                    <p className="text-[11px] text-slate-400 py-1">
                      No custom savings goals exist yet. All income will go to Free until you add a goal.
                    </p>
                  ) : (
                    <div className="divide-y divide-white/[0.06] max-h-56 overflow-y-auto pr-1">
                      {activeGoals
                        .filter((g) => !g.isDefaultFree && g.id !== freeGoalId)
                        .map((g) => {
                          const curBal = roundEur(goalBalances[g.id] ?? g.initialBalanceEur ?? 0);
                          const addAmt = evenSplitResult.amountsByGoal[g.id] ?? 0;
                          const pctShare = evenSplitResult.percentagesByGoal[g.id] ?? 0;
                          const isSkipped = evenSplitResult.skippedFullGoalIds.includes(g.id);
                          const isCapped = evenSplitResult.cappedGoalIds.includes(g.id);
                          const curFillPct =
                            g.targetEur && g.targetEur > 0
                              ? Math.min(100, Math.round((curBal / g.targetEur) * 100))
                              : null;
                          const nextFillPct =
                            g.targetEur && g.targetEur > 0
                              ? Math.min(100, Math.round(((curBal + addAmt) / g.targetEur) * 100))
                              : null;

                          return (
                            <div
                              key={g.id}
                              className={`py-2 flex items-center justify-between gap-3 text-xs ${
                                isSkipped ? 'opacity-55' : ''
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-slate-100 truncate">{g.name}</p>
                                <p className="text-[11px] text-slate-400 font-mono-tabular truncate">
                                  {g.targetEur && g.targetEur > 0
                                    ? `${formatEur(curBal)} / ${formatEur(g.targetEur)} (${curFillPct}%${
                                        numericAmount > 0 && addAmt > 0
                                          ? ` → ${nextFillPct}%`
                                          : ''
                                      })`
                                    : `${formatEur(curBal)} · No target`}
                                  {isSkipped && (
                                    <span className="font-sans ml-1.5 text-emerald-400">
                                      · 100% full, skipped
                                    </span>
                                  )}
                                  {!isSkipped && isCapped && (
                                    <span className="font-sans ml-1.5 text-sky-400">
                                      · Hits 100%, excess shared
                                    </span>
                                  )}
                                </p>
                              </div>
                              <div className="text-right shrink-0 font-mono-tabular">
                                <p
                                  className={`font-semibold ${
                                    addAmt > 0
                                      ? 'text-emerald-400'
                                      : isSkipped
                                        ? 'text-slate-500'
                                        : 'text-slate-300'
                                  }`}
                                >
                                  {numericAmount > 0
                                    ? addAmt > 0
                                      ? `+${formatEur(addAmt)}`
                                      : formatEur(0)
                                    : '—'}
                                </p>
                                <p className="text-[11px] text-slate-400">{pctShare}%</p>
                              </div>
                            </div>
                          );
                        })}

                      {/* Show Free clearly as excluded unless all non-Free goals are full */}
                      {(() => {
                        const freeGoal = goals.find((g) => g.id === freeGoalId);
                        if (!freeGoal) return null;
                        const overflowAmt = evenSplitResult.overflowToFreeEur;
                        const freePct = evenSplitResult.percentagesByGoal[freeGoalId] ?? 0;
                        return (
                          <div className="py-2 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-slate-300 truncate">
                                {freeGoal.name}{' '}
                                <span className="text-[11px] font-normal text-slate-500">
                                  (Excluded)
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {overflowAmt > 0 || evenSplitResult.eligibleOpenCount === 0
                                  ? 'All goals at 100% — receives remaining overflow'
                                  : 'Only receives overflow if all goals reach 100%'}
                              </p>
                            </div>
                            <div className="text-right shrink-0 font-mono-tabular">
                              <p
                                className={`font-semibold ${
                                  overflowAmt > 0 ? 'text-amber-300' : 'text-slate-500'
                                }`}
                              >
                                {numericAmount > 0
                                  ? overflowAmt > 0
                                    ? `+${formatEur(overflowAmt)}`
                                    : formatEur(0)
                                  : `${freePct}%`}
                              </p>
                              {numericAmount > 0 && (
                                <p className="text-[11px] text-slate-500">{freePct}%</p>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {state.kind === 'recurring' && (
                    <p className="pt-2 border-t border-white/[0.06] text-[11px] text-blue-300/90">
                      Each future month recalculates automatically using live goal balances, skipping goals that have reached 100%.
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-lg bg-[#090D16] border border-white/[0.08] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">
                      Split Income Across Goals (%)
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={handleEqualSplitExclFree}
                        className="text-emerald-400 hover:text-emerald-300 font-medium"
                      >
                        Even (No Free)
                      </button>
                      <span className="text-slate-600">·</span>
                      <button
                        type="button"
                        onClick={handleEqualSplit}
                        className="text-blue-400 hover:text-blue-300 font-medium"
                      >
                        Equal (All)
                      </button>
                      <span className="text-slate-600">·</span>
                      <button
                        type="button"
                        onClick={handleResetFree100}
                        className="text-slate-400 hover:text-slate-200 font-medium"
                      >
                        100% Free
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-white/[0.06] max-h-52 overflow-y-auto pr-1">
                    {splitEligibleGoals.map((g) => {
                      const pctVal = splitPctStrings[g.id] ?? '0';
                      const eurShare = parsedSplitValues.previewAmountByGoal.get(g.id);
                      const numericPct = Number(pctVal.replace(',', '.')) || 0;
                      const fallbackPreview =
                        numericAmount > 0 && numericPct > 0
                          ? (numericAmount * numericPct) / 100
                          : 0;
                      const displayEur =
                        eurShare !== undefined ? eurShare : fallbackPreview;

                      return (
                        <div
                          key={g.id}
                          className="py-2 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-slate-100 truncate">
                              {g.name}
                              {g.isDefaultFree && (
                                <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                  (Base)
                                </span>
                              )}
                              {g.archived && (
                                <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                                  (Archived)
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono-tabular text-[11px] text-slate-400 w-20 text-right">
                              {numericAmount > 0 ? formatEur(displayEur) : '—'}
                            </span>
                            <div className="relative w-20">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.01"
                                aria-label={`Percentage for ${g.name}`}
                                value={pctVal}
                                onChange={(e) => handleSplitPctChange(g.id, e.target.value)}
                                className="w-full h-8 pl-2 pr-6 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 text-right focus:outline-none focus:border-blue-500"
                              />
                              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                                %
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoAssignFree}
                        onChange={(e) => handleToggleAutoFree(e.target.checked)}
                        className="rounded border-white/20 bg-[#111827] text-blue-600 focus:ring-blue-500"
                      />
                      <span>Auto-assign remainder to Free</span>
                    </label>

                    <div className="flex items-center gap-2 font-mono-tabular">
                      {!autoAssignFree &&
                        parsedSplitValues.remainingPct > 0.01 &&
                        parsedSplitValues.totalPct <= 100 && (
                          <button
                            type="button"
                            onClick={handleSendRemainderToFree}
                            className="font-sans text-blue-400 hover:text-blue-300 font-medium underline underline-offset-2"
                          >
                            +{parsedSplitValues.remainingPct}% to Free
                          </button>
                        )}
                      <span className={`font-semibold ${splitStatusTone}`}>
                        Total: {parsedSplitValues.totalPct}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {type === 'transfer' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="sheet-from-loc" className="text-xs font-medium text-slate-300">
                  From Account
                </label>
                <select
                  id="sheet-from-loc"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="sheet-to-loc" className="text-xs font-medium text-slate-300">
                  To Account
                </label>
                <select
                  id="sheet-to-loc"
                  value={toLocationId}
                  onChange={(e) => setToLocationId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="">Select destination...</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {type === 'reserve' && (() => {
            const fromGoalObj = goals.find((g) => g.id === goalId);
            const toGoalObj = goals.find((g) => g.id === toGoalId);
            const fromBal = roundEur(goalBalances[goalId] ?? fromGoalObj?.initialBalanceEur ?? 0);
            const toBal = roundEur(goalBalances[toGoalId] ?? toGoalObj?.initialBalanceEur ?? 0);
            const nextFromBal = roundEur(fromBal - numericAmount);
            const nextToBal = roundEur(toBal + numericAmount);
            const exceedsSource = numericAmount > 0 && fromBal < numericAmount - 0.005;

            return (
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                  <div className="space-y-1 min-w-0">
                    <label htmlFor="sheet-from-goal" className="text-xs font-medium text-slate-300">
                      From Goal
                    </label>
                    <select
                      id="sheet-from-goal"
                      value={goalId}
                      onChange={(e) => setGoalId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                      {goals.map((g) => {
                        const bal = roundEur(goalBalances[g.id] ?? g.initialBalanceEur ?? 0);
                        return (
                          <option key={g.id} value={g.id}>
                            {g.name} ({formatEur(bal)})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleSwapReserveGoals}
                    title="Swap source and destination goals"
                    aria-label="Swap source and destination goals"
                    className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg bg-[#090D16] hover:bg-white/[0.06] border border-white/[0.1] text-slate-300 hover:text-white transition-colors"
                  >
                    <ArrowLeftRight size={14} />
                  </button>

                  <div className="space-y-1 min-w-0">
                    <label htmlFor="sheet-to-goal" className="text-xs font-medium text-slate-300">
                      To Goal
                    </label>
                    <select
                      id="sheet-to-goal"
                      value={toGoalId}
                      onChange={(e) => setToGoalId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Select destination...</option>
                      {goals.map((g) => {
                        const bal = roundEur(goalBalances[g.id] ?? g.initialBalanceEur ?? 0);
                        return (
                          <option key={g.id} value={g.id}>
                            {g.name} ({formatEur(bal)})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {fromGoalObj && (
                  <div className="rounded-lg bg-[#090D16] border border-white/[0.08] px-3 py-2.5 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-400">
                        Available in <span className="text-slate-200 font-medium">{fromGoalObj.name}</span>:{' '}
                        <span className="font-mono-tabular text-slate-100 font-semibold">
                          {formatEur(fromBal)}
                        </span>
                      </span>
                      {fromBal > 0 && (
                        <button
                          type="button"
                          onClick={() => setAmountStr(fromBal.toFixed(2))}
                          className="text-[11px] font-medium text-blue-400 hover:text-blue-300"
                        >
                          Move all ({formatEur(fromBal)})
                        </button>
                      )}
                    </div>

                    {numericAmount > 0 && toGoalObj && fromGoalObj.id !== toGoalObj.id && (
                      <div className="pt-1.5 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
                        <div>
                          <span className="font-sans text-slate-400 block">{fromGoalObj.name}</span>
                          <span className={nextFromBal < 0 ? 'text-amber-300' : 'text-slate-200'}>
                            {formatEur(fromBal)} → {formatEur(nextFromBal)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="font-sans text-slate-400 block">{toGoalObj.name}</span>
                          <span className="text-emerald-400">
                            {formatEur(toBal)} → {formatEur(nextToBal)}
                          </span>
                        </div>
                      </div>
                    )}

                    {exceedsSource && (
                      <p className="text-[11px] text-amber-300">
                        This moves more than {fromGoalObj.name}&apos;s current balance ({formatEur(fromBal)}).
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {state.kind === 'recurring' && (
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/[0.06]">
              <div className="space-y-1">
                <label htmlFor="sheet-rec-start" className="text-xs font-medium text-slate-300">
                  Start Month
                </label>
                <input
                  id="sheet-rec-start"
                  type="month"
                  required
                  value={startMonth}
                  onChange={(e) => setStartMonth(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sheet-rec-end" className="text-xs font-medium text-slate-300">
                  End Month (optional)
                </label>
                <input
                  id="sheet-rec-end"
                  type="month"
                  value={endMonth}
                  onChange={(e) => setEndMonth(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <label className="col-span-2 flex items-center gap-2 text-xs text-slate-300 pt-1">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="rounded border-white/20 bg-[#090D16] text-blue-600 focus:ring-blue-500"
                />
                <span>Rule active (automatically generates entries as new months arrive)</span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors"
            >
              {saving ? 'Saving...' : state.editing ? 'Save Changes' : 'Add Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
