import { Repeat, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  SheetAccountLocation,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetSavingsGoal,
} from '../types/calendar';
import {
  MOVEMENT_TYPE_HINTS,
  MOVEMENT_TYPE_LABELS,
  getCurrentMonthKey,
  getTodayIsoDate,
} from '../utils/sheetsEngine';

export type SheetsEntryModalState =
  | { kind: 'movement'; editing?: SheetMovement | null; defaultType?: SheetMovementType }
  | { kind: 'recurring'; editing?: SheetRecurringRule | null }
  | null;

interface SheetsMovementModalProps {
  state: SheetsEntryModalState;
  locations: SheetAccountLocation[];
  goals: SheetSavingsGoal[];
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
    startMonth: string;
    endMonth?: string;
  }) => Promise<void>;
}

const TYPES_ORDER: SheetMovementType[] = ['expense', 'income', 'transfer', 'reserve'];

export function SheetsMovementModal({
  state,
  locations,
  goals,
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

  // Recurring fields
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [startMonth, setStartMonth] = useState(defaultStartMonth || getCurrentMonthKey());
  const [endMonth, setEndMonth] = useState('');
  const [active, setActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      } else {
        setType(state.defaultType ?? 'expense');
        setDate(getTodayIsoDate());
        setDescription('');
        setAmountStr('');
        setLocationId(firstLoc);
        setToLocationId(secondLoc);
        setGoalId(freeGoalId);
        setToGoalId(firstCustomGoal);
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
      }
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!state) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!state) return;
    const currentState = state;
    setError(null);
    const numericAmount = Number(amountStr.replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a positive amount in euros.');
      return;
    }

    if (type === 'income' || type === 'expense') {
      if (!locationId) {
        setError('Select an account.');
        return;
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
          amountEur: numericAmount,
          locationId: type === 'reserve' ? '' : locationId,
          ...(type === 'transfer' ? { toLocationId } : {}),
          goalId: type === 'transfer' ? freeGoalId : goalId || freeGoalId,
          ...(type === 'reserve' ? { toGoalId } : {}),
        });
      } else {
        await onSaveRecurring({
          id: currentState.editing?.id,
          active,
          dayOfMonth,
          type,
          description: description.trim() || 'Monthly recurring entry',
          amountEur: numericAmount,
          locationId: type === 'reserve' ? (activeLocations[0]?.id ?? '') : locationId,
          ...(type === 'transfer' ? { toLocationId } : {}),
          goalId: type === 'transfer' ? freeGoalId : goalId || freeGoalId,
          ...(type === 'reserve' ? { toGoalId } : {}),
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
      <div className="w-full max-w-lg rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            {state.kind === 'recurring' && <Repeat size={16} className="text-blue-400" />}
            <h2
              id="sheets-entry-modal-title"
              className="font-display text-base font-semibold text-slate-50"
            >
              {state.kind === 'movement'
                ? state.editing
                  ? 'Edit Movement'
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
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
                    onClick={() => setType(t)}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    }`}
                  >
                    {MOVEMENT_TYPE_LABELS[t]}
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
                  onChange={(e) => setDayOfMonth(Math.max(1, Math.min(28, Number(e.target.value) || 1)))}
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
          {(type === 'income' || type === 'expense') && (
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

          {type === 'reserve' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="sheet-from-goal" className="text-xs font-medium text-slate-300">
                  From Goal
                </label>
                <select
                  id="sheet-from-goal"
                  value={goalId}
                  onChange={(e) => setGoalId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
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
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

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
