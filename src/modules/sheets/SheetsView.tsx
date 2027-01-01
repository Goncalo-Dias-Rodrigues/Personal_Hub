import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  SheetGoalSplit,
  SheetGoalSplitStrategy,
  SheetMovement,
  SheetMovementType,
  SheetRecurringRule,
  SheetsStore,
} from '../../shared/types/index.ts';
import {
  MOVEMENT_TYPE_LABELS,
  computeGoalBalancesExcludingMovement,
  computeSheetsDerivedState,
  formatEur,
  formatMonthLabel,
  roundEur,
} from './sheetsEngine.ts';
import { SheetsChartsPanel } from './SheetsChartsPanel';
import { SheetsImportExportModal } from './SheetsImportExportModal';
import {
  SheetsMovementModal,
  type SheetsEntryModalState,
} from './SheetsMovementModal';

type SheetsSubTab = 'movements' | 'summary' | 'goals' | 'charts';

interface SheetsViewProps {
  createSignal: number;
}

export function SheetsView({ createSignal }: SheetsViewProps) {
  const { showToast, reloadRevision } = useCalendar();

  const [store, setStore] = useState<SheetsStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<SheetsSubTab>('movements');
  const [entryModal, setEntryModal] = useState<SheetsEntryModalState>(null);
  const [ioModal, setIoModal] = useState<{ open: boolean; tab: 'import' | 'export' }>({
    open: false,
    tab: 'import',
  });

  // Movements filters
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [goalFilter, setGoalFilter] = useState<string>('all');
  const [onlyIssues, setOnlyIssues] = useState(false);

  // Add account / goal inline forms
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountInitial, setNewAccountInitial] = useState('0');
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalInitial, setNewGoalInitial] = useState('0');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const lastSignalRef = useRef(createSignal);

  const loadSheets = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/sheets');
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Unable to load sheets workspace');
      setStore(data as SheetsStore);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load sheets workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSheets();
  }, [loadSheets, reloadRevision]);

  useEffect(() => {
    if (createSignal !== lastSignalRef.current) {
      lastSignalRef.current = createSignal;
      if (store) {
        setEntryModal({ kind: 'movement' });
      }
    }
  }, [createSignal, store]);

  const derived = useMemo(() => {
    if (!store) return null;
    return computeSheetsDerivedState(store);
  }, [store]);

  const modalGoalBalances = useMemo(() => {
    if (!store || !derived) return {};
    if (entryModal?.kind === 'movement' && entryModal.editing?.id) {
      return computeGoalBalancesExcludingMovement(store, entryModal.editing.id);
    }
    return derived.currentGoalBalances;
  }, [store, derived, entryModal]);

  const locNameById = useMemo(() => {
    if (!store) return new Map<string, string>();
    return new Map(store.locations.map((l) => [l.id, l.name]));
  }, [store]);

  const goalNameById = useMemo(() => {
    if (!store) return new Map<string, string>();
    return new Map(store.goals.map((g) => [g.id, g.name]));
  }, [store]);

  const orderedLocations = useMemo(() => {
    if (!store) return [];
    return [...store.locations].sort((a, b) => a.order - b.order);
  }, [store]);

  const orderedGoals = useMemo(() => {
    if (!store) return [];
    return [...store.goals].sort((a, b) => a.order - b.order);
  }, [store]);

  const filteredMovements = useMemo(() => {
    if (!derived) return [];
    const q = searchQuery.trim().toLowerCase();
    return derived.enrichedMovements.filter((m) => {
      if (monthFilter !== 'all' && m.month !== monthFilter) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (
        accountFilter !== 'all' &&
        m.locationId !== accountFilter &&
        m.toLocationId !== accountFilter
      ) {
        return false;
      }
      if (
        goalFilter !== 'all' &&
        m.effectiveGoalId !== goalFilter &&
        m.goalId !== goalFilter &&
        m.toGoalId !== goalFilter &&
        !m.goalSplits?.some((s) => s.goalId === goalFilter)
      ) {
        return false;
      }
      if (onlyIssues && m.isValid) return false;
      if (q) {
        const splitNames = m.goalSplits
          ? m.goalSplits.map((s) => `${goalNameById.get(s.goalId) ?? ''} ${s.percentage}%`)
          : [];
        const hay = [
          m.description,
          m.date,
          MOVEMENT_TYPE_LABELS[m.type],
          locNameById.get(m.locationId) ?? '',
          m.toLocationId ? locNameById.get(m.toLocationId) ?? '' : '',
          goalNameById.get(m.effectiveGoalId) ?? '',
          m.toGoalId ? goalNameById.get(m.toGoalId) ?? '' : '',
          ...splitNames,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    derived,
    searchQuery,
    monthFilter,
    typeFilter,
    accountFilter,
    goalFilter,
    onlyIssues,
    locNameById,
    goalNameById,
  ]);

  async function apiMutate(
    url: string,
    method: 'POST' | 'PUT' | 'DELETE',
    body?: unknown
  ): Promise<SheetsStore> {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Request failed');
    }
    const nextStore = (data.store ?? data) as SheetsStore;
    setStore(nextStore);
    return nextStore;
  }

  async function handleSaveMovement(payload: {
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
  }) {
    if (payload.id) {
      await apiMutate(`/api/sheets/movements/${encodeURIComponent(payload.id)}`, 'PUT', payload);
      showToast('Movement updated');
    } else {
      await apiMutate('/api/sheets/movements', 'POST', payload);
      showToast('Movement added');
    }
  }

  async function handleDeleteMovement(m: SheetMovement) {
    try {
      await apiMutate(`/api/sheets/movements/${encodeURIComponent(m.id)}`, 'DELETE');
      showToast('Movement deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete movement', { tone: 'error' });
    }
  }

  async function handleSaveRecurring(payload: {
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
  }) {
    if (payload.id) {
      await apiMutate(`/api/sheets/recurring/${encodeURIComponent(payload.id)}`, 'PUT', payload);
      showToast('Recurring rule updated');
    } else {
      await apiMutate('/api/sheets/recurring', 'POST', { ...payload, applyNow: true });
      showToast('Recurring rule created and applied');
    }
  }

  async function handleToggleRecurring(rule: SheetRecurringRule) {
    try {
      await apiMutate(`/api/sheets/recurring/${encodeURIComponent(rule.id)}`, 'PUT', {
        active: !rule.active,
      });
      showToast(rule.active ? 'Recurring rule paused' : 'Recurring rule activated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update rule', { tone: 'error' });
    }
  }

  async function handleDeleteRecurring(rule: SheetRecurringRule) {
    try {
      await apiMutate(`/api/sheets/recurring/${encodeURIComponent(rule.id)}`, 'DELETE');
      showToast('Recurring rule deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete rule', { tone: 'error' });
    }
  }

  async function handleApplyPendingRecurring() {
    try {
      const res = await fetch('/api/sheets/recurring/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to apply recurring rules');
      setStore(data.store as SheetsStore);
      showToast(
        data.appliedCount > 0
          ? `Applied ${data.appliedCount} recurring ${data.appliedCount === 1 ? 'entry' : 'entries'}`
          : 'All recurring rules are already up to date'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to apply recurring rules', {
        tone: 'error',
      });
    }
  }

  async function handleAddAccount(e: FormEvent) {
    e.preventDefault();
    const name = newAccountName.trim();
    if (!name) return;
    const initVal = Number(newAccountInitial.replace(',', '.')) || 0;
    try {
      await apiMutate('/api/sheets/locations', 'POST', {
        name,
        initialBalanceEur: initVal,
      });
      setNewAccountName('');
      setNewAccountInitial('0');
      showToast(`Account "${name}" added`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add account', { tone: 'error' });
    }
  }

  async function handleAddGoal(e: FormEvent) {
    e.preventDefault();
    const name = newGoalName.trim();
    if (!name) return;
    const initVal = Number(newGoalInitial.replace(',', '.')) || 0;
    const targetVal = newGoalTarget.trim() ? Number(newGoalTarget.replace(',', '.')) : null;
    try {
      await apiMutate('/api/sheets/goals', 'POST', {
        name,
        initialBalanceEur: initVal,
        targetEur: targetVal && targetVal > 0 ? targetVal : null,
      });
      setNewGoalName('');
      setNewGoalInitial('0');
      setNewGoalTarget('');
      showToast(`Goal "${name}" added`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add goal', { tone: 'error' });
    }
  }

  async function handleUpdateConfig(patch: Partial<SheetsStore['configuration']>) {
    try {
      await apiMutate('/api/sheets/config', 'PUT', patch);
      showToast('Sheet settings updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings', {
        tone: 'error',
      });
    }
  }

  if (loading) {
    return (
      <div className="h-full overflow-y-auto p-6 space-y-4">
        <div className="h-20 rounded-xl bg-[#111827] border border-white/[0.06] animate-pulse" />
        <div className="h-10 rounded-lg bg-[#111827] border border-white/[0.06] animate-pulse" />
        <div className="h-80 rounded-xl bg-[#111827] border border-white/[0.06] animate-pulse" />
      </div>
    );
  }

  if (loadError || !store || !derived) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
        <p className="text-sm font-medium text-rose-300">{loadError || 'Unable to load Sheets'}</p>
        <button
          type="button"
          onClick={() => void loadSheets()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
        >
          <RefreshCw size={14} />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const activeSum = derived.latestSummary;
  const currentMonthSum = derived.currentMonthSummary;

  const initialAccountsTotal = roundEur(
    store.locations.reduce((sum, l) => sum + l.initialBalanceEur, 0)
  );
  const initialGoalsTotal = roundEur(
    store.goals.reduce((sum, g) => sum + g.initialBalanceEur, 0)
  );
  const initialMismatch = roundEur(initialAccountsTotal - initialGoalsTotal);

  const visibleLocations = orderedLocations.filter((l) => showArchived || !l.archived);
  const visibleGoals = orderedGoals.filter((g) => showArchived || !g.archived);

  const criticalAlerts = derived.alerts.filter(
    (a) => a.severity === 'error' || a.severity === 'warning' || a.id === 'alert-pending-recurring'
  );

  return (
    <div className="h-full overflow-y-auto bg-[#090D16] text-slate-100">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Header & Primary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-xl font-bold tracking-tight text-slate-50">
                Personal Finance Sheets
              </h1>
              <span className="font-mono-tabular text-xs text-slate-400">
                {formatMonthLabel(derived.months[0])} →{' '}
                {formatMonthLabel(derived.months[derived.months.length - 1])} ·{' '}
                {derived.months.length} {derived.months.length === 1 ? 'month' : 'months'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Dynamic multi-account cashflow ledger, savings envelopes, recurring rules &amp; Google Sheets sync.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIoModal({ open: true, tab: 'import' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <Upload size={14} className="text-blue-400" />
              <span>Import Google Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setIoModal({ open: true, tab: 'export' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <Download size={14} className="text-emerald-400" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setEntryModal({
                  kind: 'movement',
                  defaultType: 'reserve',
                  defaultFromGoalId: derived.freeGoalId,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
            >
              <ArrowLeftRight size={14} className="text-violet-400" />
              <span>Move Goals</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryModal({ kind: 'movement' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Plus size={15} />
              <span>New Movement</span>
            </button>
          </div>
        </div>

        {/* 4-Column Summary Strip (Single Elevation, Tabular Figures, Zero Pills) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-xl overflow-hidden bg-white/[0.08] border border-white/[0.08]">
          <div className="p-4 bg-[#0D1320]">
            <p className="text-[11px] font-medium text-slate-400">Total Cash Balance</p>
            <p className="font-mono-tabular text-xl font-semibold text-slate-50 mt-1">
              {formatEur(activeSum?.totalBalance ?? 0)}
            </p>
            <p className="font-mono-tabular text-[11px] text-slate-400 mt-1 truncate">
              {visibleLocations
                .slice(0, 3)
                .map((l) => `${l.name}: ${formatEur(derived.currentLocationBalances[l.id] ?? 0)}`)
                .join(' · ')}
            </p>
          </div>

          <div className="p-4 bg-[#0D1320]">
            <p className="text-[11px] font-medium text-slate-400">Free (Unallocated)</p>
            <p
              className={`font-mono-tabular text-xl font-semibold mt-1 ${
                (activeSum?.freeBalance ?? 0) < 0 ? 'text-rose-400' : 'text-slate-50'
              }`}
            >
              {formatEur(activeSum?.freeBalance ?? 0)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Available cash not reserved in goals
            </p>
          </div>

          <div className="p-4 bg-[#0D1320]">
            <p className="text-[11px] font-medium text-slate-400">Allocated in Goals</p>
            <p className="font-mono-tabular text-xl font-semibold text-blue-300 mt-1">
              {formatEur(activeSum?.inGoals ?? 0)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {store.goals.filter((g) => !g.archived && !g.isDefaultFree).length} active savings goals
            </p>
          </div>

          <div className="p-4 bg-[#0D1320]">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-400">
                {currentMonthSum ? `${formatMonthLabel(currentMonthSum.month)} Net` : 'Current Month'}
              </p>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                  activeSum?.reconciled !== false ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {activeSum?.reconciled !== false ? (
                  <>
                    <CheckCircle2 size={11} />
                    <span>Balanced</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert size={11} />
                    <span>Mismatch</span>
                  </>
                )}
              </span>
            </div>
            <p
              className={`font-mono-tabular text-xl font-semibold mt-1 ${
                (currentMonthSum?.netFlow ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatEur(currentMonthSum?.netFlow ?? 0)}
            </p>
            <p className="font-mono-tabular text-[11px] text-slate-400 mt-1">
              In {formatEur(currentMonthSum?.income ?? 0)} · Out{' '}
              {formatEur(currentMonthSum?.expenses ?? 0)}
            </p>
          </div>
        </div>

        {/* Actionable Alerts Banner (only shown if warnings/errors/pending recurring exist) */}
        {criticalAlerts.length > 0 && (
          <div className="rounded-xl bg-[#0D1320] border border-amber-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-amber-200 min-w-0">
              <AlertTriangle size={15} className="text-amber-400 shrink-0" />
              <span className="truncate font-medium">
                {criticalAlerts[0].title}
                {criticalAlerts.length > 1
                  ? ` (+${criticalAlerts.length - 1} more alert${criticalAlerts.length - 1 === 1 ? '' : 's'})`
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {derived.pendingRecurringCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleApplyPendingRecurring()}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
                >
                  Apply Recurring ({derived.pendingRecurringCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setSubTab(criticalAlerts[0].targetTab ?? 'charts')}
                className="text-xs font-medium text-slate-300 hover:text-white underline underline-offset-2 whitespace-nowrap"
              >
                Inspect Alerts
              </button>
            </div>
          </div>
        )}

        {/* Segmented Sub-Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
          <div
            role="tablist"
            aria-label="Sheets workspace sections"
            className="flex items-center gap-1 p-1 rounded-lg bg-[#0D1320] border border-white/[0.08] overflow-x-auto"
          >
            {(
              [
                { id: 'movements', label: `Movements (${derived.enrichedMovements.length})` },
                { id: 'summary', label: `Monthly Summary (${derived.monthlySummaries.length})` },
                { id: 'goals', label: 'Goals, Accounts & Recurring' },
                { id: 'charts', label: 'Charts & Alerts' },
              ] as const
            ).map((t) => {
              const active = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setEntryModal({ kind: 'recurring' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 whitespace-nowrap"
            >
              <Repeat size={13} className="text-blue-400" />
              <span>New Recurring Rule</span>
            </button>
          </div>
        </div>

        {/* SUB-TAB 1: MOVEMENTS LEDGER */}
        {subTab === 'movements' && (
          <div className="space-y-4">
            {/* Filter Toolbar */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search description, account, goal..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#0D1320] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <select
                aria-label="Filter by month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-[#0D1320] border border-white/[0.08] text-xs text-slate-200"
              >
                <option value="all">All Months</option>
                {derived.months.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-[#0D1320] border border-white/[0.08] text-xs text-slate-200"
              >
                <option value="all">All Types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
                <option value="transfer">Transfer</option>
                <option value="reserve">Reserve</option>
              </select>

              <select
                aria-label="Filter by account"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-[#0D1320] border border-white/[0.08] text-xs text-slate-200"
              >
                <option value="all">All Accounts</option>
                {orderedLocations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by goal"
                value={goalFilter}
                onChange={(e) => setGoalFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-[#0D1320] border border-white/[0.08] text-xs text-slate-200"
              >
                <option value="all">All Goals</option>
                {orderedGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>

              {derived.invalidMovementCount > 0 && (
                <button
                  type="button"
                  onClick={() => setOnlyIssues((v) => !v)}
                  aria-pressed={onlyIssues}
                  className={`h-9 px-3 rounded-lg border text-xs font-medium whitespace-nowrap ${
                    onlyIssues
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-[#0D1320] border-white/[0.08] text-slate-300 hover:text-white'
                  }`}
                >
                  Issues Only ({derived.invalidMovementCount})
                </button>
              )}

              {(searchQuery ||
                monthFilter !== 'all' ||
                typeFilter !== 'all' ||
                accountFilter !== 'all' ||
                goalFilter !== 'all' ||
                onlyIssues) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setMonthFilter('all');
                    setTypeFilter('all');
                    setAccountFilter('all');
                    setGoalFilter('all');
                    setOnlyIssues(false);
                  }}
                  className="text-xs text-blue-400 hover:text-blue-300 px-2"
                >
                  Clear Filters
                </button>
              )}
            </div>

            {derived.enrichedMovements.length === 0 ? (
              <div className="p-10 rounded-xl bg-[#0D1320] border border-white/[0.08] text-center space-y-4">
                <FileSpreadsheet size={32} className="mx-auto text-blue-400" />
                <div className="space-y-1 max-w-md mx-auto">
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Your Finance Ledger is Ready
                  </h2>
                  <p className="text-xs text-slate-400">
                    Record your first income, expense, account transfer, or goal reserve—or import an existing workbook exported from Google Sheets (.xlsx, .csv, or .json).
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setEntryModal({ kind: 'movement' })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                  >
                    <Plus size={14} />
                    <span>Add First Movement</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIoModal({ open: true, tab: 'import' })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200"
                  >
                    <Upload size={14} />
                    <span>Import from Google Sheets</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#111827] text-slate-400 border-b border-white/[0.08]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Date</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Type</th>
                      <th className="px-3.5 py-2.5 font-medium">Description</th>
                      <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                        Amount
                      </th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                        Account / Transfer
                      </th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">
                        Goal / Reserve
                      </th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Check</th>
                      <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {filteredMovements.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                          No movements match the current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredMovements.map((m) => {
                        const typeTone =
                          m.type === 'income'
                            ? 'text-emerald-400'
                            : m.type === 'expense'
                              ? 'text-rose-400'
                              : m.type === 'transfer'
                                ? 'text-sky-400'
                                : 'text-violet-400';
                        const accountDisplay =
                          m.type === 'transfer'
                            ? `${locNameById.get(m.locationId) ?? '?'} → ${locNameById.get(m.toLocationId ?? '') ?? '?'}`
                            : m.type === 'reserve'
                              ? '—'
                              : locNameById.get(m.locationId) ?? 'Missing';
                        const hasSplits =
                          m.type === 'income' && Array.isArray(m.goalSplits) && m.goalSplits.length > 0;
                        const goalDisplay =
                          m.type === 'reserve'
                            ? `${goalNameById.get(m.effectiveGoalId) ?? 'Free'} → ${goalNameById.get(m.toGoalId ?? '') ?? '?'}`
                            : m.type === 'transfer'
                              ? '—'
                              : hasSplits
                                ? m.goalSplits!
                                    .map((s) => `${goalNameById.get(s.goalId) ?? 'Free'} ${s.percentage}%`)
                                    .join(' · ')
                                : goalNameById.get(m.effectiveGoalId) ?? 'Free';
                        const goalTooltip = hasSplits
                          ? m.goalSplits!
                              .map(
                                (s) =>
                                  `${goalNameById.get(s.goalId) ?? 'Free'}: ${s.percentage}% (${formatEur(
                                    s.amountEur ?? (m.amountEur * s.percentage) / 100
                                  )})`
                              )
                              .join('\n')
                          : undefined;

                        return (
                          <tr
                            key={m.id}
                            className="h-10 hover:bg-white/[0.025] transition-colors"
                          >
                            <td className="px-3.5 py-2 font-mono-tabular text-slate-300 whitespace-nowrap">
                              {m.date || '—'}
                            </td>
                            <td className={`px-3.5 py-2 font-medium whitespace-nowrap ${typeTone}`}>
                              {MOVEMENT_TYPE_LABELS[m.type]}
                            </td>
                            <td className="px-3.5 py-2 text-slate-100 max-w-[260px] truncate">
                              <span>{m.description || '—'}</span>
                              {m.recurringRuleId && (
                                <span className="ml-2 text-[11px] text-slate-400">
                                  · Recurring
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2 font-mono-tabular text-right font-medium text-slate-100 whitespace-nowrap">
                              {m.type === 'expense' ? '−' : m.type === 'income' ? '+' : ''}
                              {formatEur(m.amountEur)}
                            </td>
                            <td className="px-3.5 py-2 text-slate-300 whitespace-nowrap">
                              {accountDisplay}
                            </td>
                            <td
                              title={goalTooltip}
                              className="px-3.5 py-2 text-slate-300 max-w-[260px] truncate whitespace-nowrap"
                            >
                              {goalDisplay}
                            </td>
                            <td className="px-3.5 py-2 whitespace-nowrap">
                              {m.isValid ? (
                                <span className="text-emerald-400 font-medium">OK</span>
                              ) : (
                                <span
                                  title={m.validationIssues.join(', ')}
                                  className="text-amber-400 font-medium"
                                >
                                  {m.validationIssues[0]}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEntryModal({ kind: 'movement', editing: m })}
                                  aria-label="Edit movement"
                                  className="p-1.5 rounded hover:bg-white/[0.08] text-slate-400 hover:text-white"
                                >
                                  <Edit3 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMovement(m)}
                                  aria-label="Delete movement"
                                  className="p-1.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 2: DYNAMIC MONTHLY SUMMARY */}
        {subTab === 'summary' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Dynamic Monthly Summary
                </h2>
                <p className="text-xs text-slate-400">
                  Expands automatically as new calendar months arrive or new movements are dated ahead. Click any month to inspect its ledger rows.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {store.configuration.extraFutureMonths > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateConfig({
                        extraFutureMonths: Math.max(0, store.configuration.extraFutureMonths - 1),
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-300"
                  >
                    −1 Forecast Month
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateConfig({
                      extraFutureMonths: Math.min(36, store.configuration.extraFutureMonths + 1),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-100"
                >
                  <Plus size={13} />
                  <span>Add Next Month</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#111827] text-slate-400 border-b border-white/[0.08]">
                  <tr>
                    <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Month</th>
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      Income
                    </th>
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      Expenses
                    </th>
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      Net Flow
                    </th>
                    {visibleLocations.map((loc) => (
                      <th
                        key={loc.id}
                        className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap"
                      >
                        {loc.name}
                      </th>
                    ))}
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      Total
                    </th>
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      In Goals
                    </th>
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      Free
                    </th>
                    <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                      Check
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {derived.monthlySummaries.map((row) => {
                    const isCurrent = row.month === derived.currentMonth;
                    return (
                      <tr
                        key={row.month}
                        className={`h-10 transition-colors ${
                          isCurrent ? 'bg-blue-500/[0.08]' : 'hover:bg-white/[0.025]'
                        }`}
                      >
                        <td className="px-3.5 py-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setMonthFilter(row.month);
                              setSubTab('movements');
                            }}
                            className="font-medium text-slate-100 hover:text-blue-300 transition-colors"
                          >
                            {formatMonthLabel(row.month)}
                            {isCurrent && (
                              <span className="ml-1.5 text-[11px] text-blue-400">· Current</span>
                            )}
                          </button>
                        </td>
                        <td className="px-3.5 py-2 font-mono-tabular text-right text-emerald-400 whitespace-nowrap">
                          {formatEur(row.income)}
                        </td>
                        <td className="px-3.5 py-2 font-mono-tabular text-right text-rose-400 whitespace-nowrap">
                          {formatEur(row.expenses)}
                        </td>
                        <td
                          className={`px-3.5 py-2 font-mono-tabular text-right font-medium whitespace-nowrap ${
                            row.netFlow >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {formatEur(row.netFlow)}
                        </td>
                        {visibleLocations.map((loc) => {
                          const bal = row.locationBalances[loc.id] ?? 0;
                          return (
                            <td
                              key={loc.id}
                              className={`px-3.5 py-2 font-mono-tabular text-right whitespace-nowrap ${
                                bal < 0 ? 'text-rose-400' : 'text-slate-200'
                              }`}
                            >
                              {formatEur(bal)}
                            </td>
                          );
                        })}
                        <td className="px-3.5 py-2 font-mono-tabular text-right font-semibold text-slate-50 whitespace-nowrap">
                          {formatEur(row.totalBalance)}
                        </td>
                        <td className="px-3.5 py-2 font-mono-tabular text-right text-blue-300 whitespace-nowrap">
                          {formatEur(row.inGoals)}
                        </td>
                        <td
                          className={`px-3.5 py-2 font-mono-tabular text-right whitespace-nowrap ${
                            row.freeBalance < 0 ? 'text-rose-400' : 'text-slate-200'
                          }`}
                        >
                          {formatEur(row.freeBalance)}
                        </td>
                        <td className="px-3.5 py-2 text-right whitespace-nowrap font-medium">
                          {row.reconciled ? (
                            <span className="text-emerald-400">OK</span>
                          ) : (
                            <span className="text-rose-400">
                              Mismatch ({formatEur(row.reconciliationDelta)})
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUB-TAB 3: GOALS, ACCOUNTS, CONFIGURATION & RECURRING */}
        {subTab === 'goals' && (
          <div className="space-y-6">
            {/* Sheet Configuration Row */}
            <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label htmlFor="sheets-start-month" className="text-xs font-medium text-slate-300">
                    Start Month
                  </label>
                  <input
                    id="sheets-start-month"
                    type="month"
                    value={store.configuration.startMonth}
                    onChange={(e) => {
                      if (e.target.value) void handleUpdateConfig({ startMonth: e.target.value });
                    }}
                    className="h-8 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="rounded border-white/20 bg-[#090D16] text-blue-600"
                  />
                  <span>Show archived accounts &amp; goals</span>
                </label>
              </div>

              {Math.abs(initialMismatch) > 0.01 && (
                <button
                  type="button"
                  onClick={() => {
                    const freeGoal = store.goals.find((g) => g.isDefaultFree);
                    if (!freeGoal) return;
                    const nonFreeInit = roundEur(
                      store.goals
                        .filter((g) => !g.isDefaultFree)
                        .reduce((s, g) => s + g.initialBalanceEur, 0)
                    );
                    const targetFreeInit = roundEur(initialAccountsTotal - nonFreeInit);
                    void apiMutate(`/api/sheets/goals/${encodeURIComponent(freeGoal.id)}`, 'PUT', {
                      initialBalanceEur: targetFreeInit,
                    }).then(() => showToast('Free initial balance synced to match accounts'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-medium text-amber-200"
                >
                  Sync Free Initial Balance to Match Accounts ({formatEur(initialMismatch)})
                </button>
              )}
            </section>

            {/* Accounts & Goals Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Dynamic Accounts (Locations) */}
              <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    Accounts &amp; Locations
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Add, rename, set opening balances, or archive accounts dynamically.
                  </p>
                </div>

                <form onSubmit={handleAddAccount} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="New account (e.g. Bank, Revolut)"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    className="flex-1 min-w-[150px] h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Initial €"
                    value={newAccountInitial}
                    onChange={(e) => setNewAccountInitial(e.target.value)}
                    className="w-28 h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Add Account
                  </button>
                </form>

                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {visibleLocations.map((loc) => {
                    const liveBal = derived.currentLocationBalances[loc.id] ?? loc.initialBalanceEur;
                    return (
                      <div
                        key={loc.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="text"
                            aria-label={`Rename account ${loc.name}`}
                            defaultValue={loc.name}
                            onBlur={(e) => {
                              const next = e.target.value.trim();
                              if (next && next !== loc.name) {
                                void apiMutate(
                                  `/api/sheets/locations/${encodeURIComponent(loc.id)}`,
                                  'PUT',
                                  { name: next }
                                );
                              }
                            }}
                            className="w-32 px-2 py-1 rounded bg-transparent hover:bg-[#090D16] focus:bg-[#090D16] border border-transparent focus:border-blue-500 text-slate-100 font-medium"
                          />
                          {loc.archived && <span className="text-[11px] text-slate-500">· Archived</span>}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <label className="flex items-center gap-1 text-[11px] text-slate-400">
                            <span>Init:</span>
                            <input
                              type="number"
                              step="0.01"
                              defaultValue={loc.initialBalanceEur}
                              onBlur={(e) => {
                                const v = Number(e.target.value.replace(',', '.'));
                                if (Number.isFinite(v) && roundEur(v) !== loc.initialBalanceEur) {
                                  void apiMutate(
                                    `/api/sheets/locations/${encodeURIComponent(loc.id)}`,
                                    'PUT',
                                    { initialBalanceEur: v }
                                  );
                                }
                              }}
                              className="w-24 h-7 px-2 rounded bg-[#090D16] border border-white/[0.08] font-mono-tabular text-xs text-slate-200 text-right"
                            />
                          </label>
                          <span className="font-mono-tabular font-semibold text-slate-100 w-24 text-right">
                            {formatEur(liveBal)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void apiMutate(
                                `/api/sheets/locations/${encodeURIComponent(loc.id)}`,
                                loc.archived ? 'PUT' : 'DELETE',
                                loc.archived ? { archived: false } : undefined
                              )
                            }
                            aria-label={loc.archived ? 'Restore account' : 'Archive or delete account'}
                            className="p-1.5 rounded hover:bg-white/[0.08] text-slate-400 hover:text-slate-200"
                          >
                            {loc.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Dynamic Savings Goals */}
              <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-4">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    Savings Goals &amp; Envelopes
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Create as many goals as you need with optional target amounts.
                  </p>
                </div>

                <form onSubmit={handleAddGoal} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="New goal (e.g. Emergency, Car)"
                    value={newGoalName}
                    onChange={(e) => setNewGoalName(e.target.value)}
                    className="flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Init €"
                    value={newGoalInitial}
                    onChange={(e) => setNewGoalInitial(e.target.value)}
                    className="w-24 h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Target €"
                    value={newGoalTarget}
                    onChange={(e) => setNewGoalTarget(e.target.value)}
                    className="w-24 h-9 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Add Goal
                  </button>
                </form>

                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {visibleGoals.map((g) => {
                    const liveBal = derived.currentGoalBalances[g.id] ?? g.initialBalanceEur;
                    const fillPct =
                      !g.isDefaultFree && g.targetEur && g.targetEur > 0
                        ? Math.min(100, Math.round((liveBal / g.targetEur) * 100))
                        : null;
                    const isFull = fillPct !== null && fillPct >= 100;
                    return (
                      <div
                        key={g.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {g.isDefaultFree ? (
                            <span className="px-2 py-1 font-semibold text-slate-100">
                              {g.name} (Base)
                            </span>
                          ) : (
                            <input
                              type="text"
                              aria-label={`Rename goal ${g.name}`}
                              defaultValue={g.name}
                              onBlur={(e) => {
                                const next = e.target.value.trim();
                                if (next && next !== g.name) {
                                  void apiMutate(
                                    `/api/sheets/goals/${encodeURIComponent(g.id)}`,
                                    'PUT',
                                    { name: next }
                                  );
                                }
                              }}
                              className="w-32 px-2 py-1 rounded bg-transparent hover:bg-[#090D16] focus:bg-[#090D16] border border-transparent focus:border-blue-500 text-slate-100 font-medium"
                            />
                          )}
                          {fillPct !== null && (
                            <span
                              className={`font-mono-tabular text-[11px] font-medium ${
                                isFull ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              {fillPct}%
                            </span>
                          )}
                          {g.archived && <span className="text-[11px] text-slate-500">· Archived</span>}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <label className="flex items-center gap-1 text-[11px] text-slate-400">
                            <span>Init:</span>
                            <input
                              type="number"
                              step="0.01"
                              defaultValue={g.initialBalanceEur}
                              onBlur={(e) => {
                                const v = Number(e.target.value.replace(',', '.'));
                                if (Number.isFinite(v) && roundEur(v) !== g.initialBalanceEur) {
                                  void apiMutate(
                                    `/api/sheets/goals/${encodeURIComponent(g.id)}`,
                                    'PUT',
                                    { initialBalanceEur: v }
                                  );
                                }
                              }}
                              className="w-20 h-7 px-2 rounded bg-[#090D16] border border-white/[0.08] font-mono-tabular text-xs text-slate-200 text-right"
                            />
                          </label>
                          {!g.isDefaultFree && (
                            <label className="flex items-center gap-1 text-[11px] text-slate-400">
                              <span>Target:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="—"
                                defaultValue={g.targetEur ?? ''}
                                onBlur={(e) => {
                                  const raw = e.target.value.trim();
                                  const nextTarget = raw ? Number(raw.replace(',', '.')) : null;
                                  if (nextTarget !== g.targetEur) {
                                    void apiMutate(
                                      `/api/sheets/goals/${encodeURIComponent(g.id)}`,
                                      'PUT',
                                      { targetEur: nextTarget }
                                    );
                                  }
                                }}
                                className="w-20 h-7 px-2 rounded bg-[#090D16] border border-white/[0.08] font-mono-tabular text-xs text-slate-200 text-right"
                              />
                            </label>
                          )}
                          <span className="font-mono-tabular font-semibold text-blue-300 w-24 text-right">
                            {formatEur(liveBal)}
                          </span>
                          {!g.archived && store.goals.filter((item) => !item.archived).length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setEntryModal({
                                  kind: 'movement',
                                  defaultType: 'reserve',
                                  defaultFromGoalId: g.id,
                                })
                              }
                              title={`Move money from ${g.name} to another goal`}
                              aria-label={`Move money from ${g.name}`}
                              className="p-1.5 rounded hover:bg-violet-500/20 text-slate-400 hover:text-violet-300"
                            >
                              <ArrowLeftRight size={13} />
                            </button>
                          )}
                          {!g.isDefaultFree && (
                            <button
                              type="button"
                              onClick={() =>
                                void apiMutate(
                                  `/api/sheets/goals/${encodeURIComponent(g.id)}`,
                                  g.archived ? 'PUT' : 'DELETE',
                                  g.archived ? { archived: false } : undefined
                                )
                              }
                              aria-label={g.archived ? 'Restore goal' : 'Archive or delete goal'}
                              className="p-1.5 rounded hover:bg-white/[0.08] text-slate-400 hover:text-slate-200"
                            >
                              {g.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Monthly Recurring Rules */}
            <section className="p-4 rounded-xl bg-[#0D1320] border border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">
                    Monthly Recurring Rules ({store.recurringRules.length})
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Automatically creates scheduled salaries, bills, or monthly goal reserves as each month arrives.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {derived.pendingRecurringCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleApplyPendingRecurring()}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                    >
                      Apply Pending ({derived.pendingRecurringCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEntryModal({ kind: 'recurring' })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                  >
                    <Plus size={13} />
                    <span>Add Recurring Rule</span>
                  </button>
                </div>
              </div>

              {store.recurringRules.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  No recurring rules yet. Add rules for fixed income (salary), fixed expenses (rent, subscriptions), or automated monthly reserves.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {store.recurringRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-100">{rule.description}</span>
                          <span className="font-mono-tabular text-[11px] text-slate-400">
                            · Day {rule.dayOfMonth} · {MOVEMENT_TYPE_LABELS[rule.type]} · From{' '}
                            {rule.startMonth}
                            {rule.endMonth ? ` to ${rule.endMonth}` : ''}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {rule.type === 'transfer'
                            ? `${locNameById.get(rule.locationId) ?? '?'} → ${locNameById.get(rule.toLocationId ?? '') ?? '?'}`
                            : rule.type === 'reserve'
                              ? `${goalNameById.get(rule.goalId) ?? 'Free'} → ${goalNameById.get(rule.toGoalId ?? '') ?? '?'}`
                              : rule.type === 'income' && rule.goalSplitStrategy === 'even_exclude_free'
                                ? `${locNameById.get(rule.locationId) ?? '?'} · Auto even split (excl. Free, skips 100%)`
                                : rule.type === 'income' && rule.goalSplits && rule.goalSplits.length > 0
                                  ? `${locNameById.get(rule.locationId) ?? '?'} · ${rule.goalSplits
                                      .map((s) => `${goalNameById.get(s.goalId) ?? 'Free'} ${s.percentage}%`)
                                      .join(' · ')}`
                                  : `${locNameById.get(rule.locationId) ?? '?'} · ${goalNameById.get(rule.goalId) ?? 'Free'}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular font-semibold text-slate-100">
                          {formatEur(rule.amountEur)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleRecurring(rule)}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                            rule.active
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                              : 'bg-[#141C2B] border-white/[0.08] text-slate-400'
                          }`}
                        >
                          {rule.active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEntryModal({ kind: 'recurring', editing: rule })}
                          aria-label="Edit recurring rule"
                          className="p-1.5 rounded hover:bg-white/[0.08] text-slate-400 hover:text-white"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRecurring(rule)}
                          aria-label="Delete recurring rule"
                          className="p-1.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Goals Monthly Balance Matrix */}
            <section className="space-y-2.5">
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Goals Monthly Balance Matrix
              </h2>
              <div className="rounded-xl bg-[#0D1320] border border-white/[0.08] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#111827] text-slate-400 border-b border-white/[0.08]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Month</th>
                      {visibleGoals.map((g) => (
                        <th
                          key={g.id}
                          className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap"
                        >
                          {g.name}
                        </th>
                      ))}
                      <th className="px-3.5 py-2.5 font-medium text-right whitespace-nowrap">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {derived.goalsMonthlyBalances.map((row) => (
                      <tr key={row.month} className="h-9 hover:bg-white/[0.025]">
                        <td className="px-3.5 py-2 font-medium text-slate-200 whitespace-nowrap">
                          {formatMonthLabel(row.month)}
                        </td>
                        {visibleGoals.map((g) => (
                          <td
                            key={g.id}
                            className="px-3.5 py-2 font-mono-tabular text-right text-slate-300 whitespace-nowrap"
                          >
                            {formatEur(row.goalBalances[g.id] ?? 0)}
                          </td>
                        ))}
                        <td className="px-3.5 py-2 font-mono-tabular text-right font-semibold text-slate-100 whitespace-nowrap">
                          {formatEur(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* SUB-TAB 4: CHARTS & ALERTS */}
        {subTab === 'charts' && (
          <SheetsChartsPanel
            store={store}
            derived={derived}
            onJumpToTab={(t) => setSubTab(t)}
            onUpdateThreshold={(val) => handleUpdateConfig({ lowBalanceThresholdEur: val })}
          />
        )}
      </div>

      <SheetsMovementModal
        state={entryModal}
        locations={orderedLocations}
        goals={orderedGoals}
        goalBalances={modalGoalBalances}
        freeGoalId={derived.freeGoalId}
        defaultStartMonth={store.configuration.startMonth}
        onClose={() => setEntryModal(null)}
        onSaveMovement={handleSaveMovement}
        onSaveRecurring={handleSaveRecurring}
      />

      <SheetsImportExportModal
        open={ioModal.open}
        initialTab={ioModal.tab}
        onClose={() => setIoModal((prev) => ({ ...prev, open: false }))}
        onImported={(nextStore, msg) => {
          setStore(nextStore);
          showToast(msg);
        }}
      />
    </div>
  );
}
