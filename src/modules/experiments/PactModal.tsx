import { ChevronDown, ChevronUp, Minus, Plus, RefreshCw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  ExperimentPact,
  GrowthLoopDecision,
  KairosEnergyMode,
  PactFrequency,
  PactFrequencyRule,
  PactStatus,
} from '../../shared/types/index.ts';
import { getTodayKey } from '../../shared/utils/dateUtils.ts';

export interface PactModalState {
  mode: 'create' | 'edit';
  pact?: ExperimentPact;
  initialAction?: string;
  initialPurposefulWhy?: string;
  initialHypothesis?: string;
  initialLinkedScriptId?: string;
}

interface PactModalProps {
  state: PactModalState | null;
  onClose: () => void;
}

interface DurationPreset {
  label: string;
  count: number;
}

const PRIMARY_FREQUENCIES: { id: PactFrequency; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

const ALL_FREQUENCIES: { id: PactFrequency; label: string; phrase: string }[] = [
  { id: 'daily', label: 'Daily', phrase: 'every day' },
  { id: 'weekdays', label: 'Weekdays', phrase: 'on weekdays' },
  { id: 'weekly', label: 'Weekly', phrase: 'every week' },
  { id: 'biweekly', label: 'Every 2 weeks', phrase: 'every 2 weeks' },
  { id: 'monthly', label: 'Monthly', phrase: 'every month' },
  { id: 'quarterly', label: 'Quarterly', phrase: 'every quarter' },
  { id: 'yearly', label: 'Yearly', phrase: 'every year' },
];

const FREQUENCY_PHRASE: Record<PactFrequency, string> = ALL_FREQUENCIES.reduce(
  (acc, item) => {
    acc[item.id] = item.phrase;
    return acc;
  },
  {} as Record<PactFrequency, string>
);

const DURATION_PRESETS: Record<PactFrequency, DurationPreset[]> = {
  daily: [
    { label: '7 days', count: 7 },
    { label: '14 days', count: 14 },
    { label: '30 days', count: 30 },
    { label: '90 days', count: 90 },
  ],
  weekdays: [
    { label: '1 week', count: 5 },
    { label: '2 weeks', count: 10 },
    { label: '4 weeks', count: 20 },
    { label: '12 weeks', count: 60 },
  ],
  weekly: [
    { label: '4 weeks', count: 4 },
    { label: '8 weeks', count: 8 },
    { label: '12 weeks', count: 12 },
    { label: '1 year', count: 52 },
  ],
  biweekly: [
    { label: '2 months', count: 4 },
    { label: '3 months', count: 6 },
    { label: '6 months', count: 12 },
    { label: '1 year', count: 26 },
  ],
  monthly: [
    { label: '3 months', count: 3 },
    { label: '6 months', count: 6 },
    { label: '1 year', count: 12 },
  ],
  quarterly: [
    { label: '6 months', count: 2 },
    { label: '1 year', count: 4 },
    { label: '2 years', count: 8 },
  ],
  yearly: [
    { label: '1 year', count: 1 },
    { label: '2 years', count: 2 },
    { label: '3 years', count: 3 },
  ],
};

const DEFAULT_COUNT_BY_FREQ: Record<PactFrequency, number> = {
  daily: 14,
  weekdays: 10,
  weekly: 4,
  biweekly: 6,
  monthly: 3,
  quarterly: 4,
  yearly: 1,
};

const CUSTOM_UNIT_LABEL: Record<PactFrequency, string> = {
  daily: 'days',
  weekdays: 'weekdays',
  weekly: 'weeks',
  biweekly: '2-week cycles',
  monthly: 'months',
  quarterly: 'quarters',
  yearly: 'years',
};

const RULE_OPTIONS: { id: '' | PactFrequencyRule; label: string }[] = [
  { id: '', label: 'Once' },
  { id: 'at-least', label: 'At least' },
  { id: 'at-most', label: 'At most' },
];

const ENERGY_MODES: { id: KairosEnergyMode; label: string }[] = [
  { id: 'gentle', label: 'Gentle' },
  { id: 'deep', label: 'Deep focus' },
  { id: 'social', label: 'Social' },
];

const DECISIONS: { id: GrowthLoopDecision; label: string; desc: string }[] = [
  { id: 'persist', label: 'Keep going', desc: 'Continue for another cycle' },
  { id: 'pause', label: 'Pause', desc: 'Step back and keep your data' },
  { id: 'pivot', label: 'Pivot', desc: 'Adjust the plan or start fresh' },
];

function supportsFrequencyRule(frequency: PactFrequency): boolean {
  return frequency === 'weekly' || frequency === 'monthly';
}

function getMaxRuleCount(frequency: PactFrequency): number {
  return frequency === 'weekly' ? 7 : 31;
}

function formatFrequencyPhrase(
  frequency: PactFrequency,
  rule: '' | PactFrequencyRule,
  count: number
): string {
  if (supportsFrequencyRule(frequency) && rule) {
    const unit = frequency === 'weekly' ? 'week' : 'month';
    const timesPhrase = count === 1 ? 'once' : `${count} times`;
    const prefix = rule === 'at-least' ? 'at least' : 'at most';
    return `${prefix} ${timesPhrase} a ${unit}`;
  }
  return FREQUENCY_PHRASE[frequency] ?? 'every day';
}

function formatDurationLabel(frequency: PactFrequency, count: number): string {
  const safe = Math.max(1, Math.round(count) || 1);
  const preset = DURATION_PRESETS[frequency].find((p) => p.count === safe);
  if (preset) return preset.label;

  switch (frequency) {
    case 'daily':
      return safe === 1 ? '1 day' : `${safe} days`;
    case 'weekdays':
      if (safe % 5 === 0) {
        const weeks = safe / 5;
        return weeks === 1 ? '1 week' : `${weeks} weeks`;
      }
      return safe === 1 ? '1 weekday' : `${safe} weekdays`;
    case 'weekly':
      return safe === 1 ? '1 week' : `${safe} weeks`;
    case 'biweekly':
      return `${safe * 2} weeks`;
    case 'monthly':
      return safe === 1 ? '1 month' : `${safe} months`;
    case 'quarterly':
      return safe === 1 ? '1 quarter' : `${safe} quarters`;
    case 'yearly':
      return safe === 1 ? '1 year' : `${safe} years`;
  }
}

function buildStatement(
  action: string,
  frequency: PactFrequency,
  rule: '' | PactFrequencyRule,
  ruleCount: number,
  durationLabel: string
): string {
  const phrase = formatFrequencyPhrase(frequency, rule, ruleCount);
  return `I will ${action} ${phrase} for ${durationLabel}`;
}

function parseUtcDate(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  );
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function toDateKeyUtc(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeEndDate(
  startDate: string,
  frequency: PactFrequency,
  periodCount: number
): string | undefined {
  const start = parseUtcDate(startDate);
  if (!start) return undefined;
  const safe = Math.max(1, Math.round(periodCount) || 1);

  if (frequency === 'daily') {
    start.setUTCDate(start.getUTCDate() + safe - 1);
    return toDateKeyUtc(start);
  }
  if (frequency === 'weekdays') {
    let remaining = safe;
    const cursor = new Date(start.getTime());
    while (remaining > 0) {
      const dow = cursor.getUTCDay();
      if (dow !== 0 && dow !== 6) {
        remaining -= 1;
        if (remaining === 0) break;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return toDateKeyUtc(cursor);
  }
  if (frequency === 'weekly') {
    start.setUTCDate(start.getUTCDate() + safe * 7 - 1);
    return toDateKeyUtc(start);
  }
  if (frequency === 'biweekly') {
    start.setUTCDate(start.getUTCDate() + safe * 14 - 1);
    return toDateKeyUtc(start);
  }
  if (frequency === 'monthly') {
    start.setUTCMonth(start.getUTCMonth() + safe);
    start.setUTCDate(start.getUTCDate() - 1);
    return toDateKeyUtc(start);
  }
  if (frequency === 'quarterly') {
    start.setUTCMonth(start.getUTCMonth() + safe * 3);
    start.setUTCDate(start.getUTCDate() - 1);
    return toDateKeyUtc(start);
  }
  start.setUTCFullYear(start.getUTCFullYear() + safe);
  start.setUTCDate(start.getUTCDate() - 1);
  return toDateKeyUtc(start);
}

function formatShortDate(dateKey: string): string {
  const dt = parseUtcDate(dateKey);
  if (!dt) return dateKey;
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function PactModal({ state, onClose }: PactModalProps) {
  const { categories, cognitiveScripts, createPact, updatePact } = useCalendar();

  const [action, setAction] = useState('');
  const [frequency, setFrequency] = useState<PactFrequency>('daily');
  const [frequencyRule, setFrequencyRule] = useState<'' | PactFrequencyRule>('');
  const [frequencyCount, setFrequencyCount] = useState(3);
  const [periodCount, setPeriodCount] = useState(14);
  const [showCustom, setShowCustom] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const [kairosMode, setKairosMode] = useState<KairosEnergyMode>('gentle');
  const [purposefulWhy, setPurposefulWhy] = useState('');
  const [hypothesis, setHypothesis] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [startDate, setStartDate] = useState(getTodayKey());
  const [linkedScriptId, setLinkedScriptId] = useState('');
  const [status, setStatus] = useState<PactStatus>('active');
  const [growthDecision, setGrowthDecision] = useState<GrowthLoopDecision | ''>('');
  const [reflectionSummary, setReflectionSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setError(null);
    if (state.mode === 'edit' && state.pact) {
      const p = state.pact;
      const ruleActive = supportsFrequencyRule(p.frequency) && p.frequencyRule;
      const restoredRule: '' | PactFrequencyRule = ruleActive ? p.frequencyRule! : '';
      const restoredRuleCount =
        restoredRule && p.frequencyCount
          ? p.frequencyCount
          : p.frequency === 'weekly'
            ? 3
            : 4;
      const restoredPeriods =
        restoredRule && restoredRuleCount > 0
          ? Math.max(1, Math.round(p.targetDays / restoredRuleCount))
          : p.targetDays;
      const isPreset = DURATION_PRESETS[p.frequency].some(
        (preset) => preset.count === restoredPeriods
      );

      setAction(p.action);
      setFrequency(p.frequency);
      setFrequencyRule(restoredRule);
      setFrequencyCount(restoredRuleCount);
      setPeriodCount(restoredPeriods);
      setShowCustom(!isPreset);
      setShowMore(
        Boolean(p.purposefulWhy || p.hypothesis || p.linkedScriptId) ||
          !PRIMARY_FREQUENCIES.some((f) => f.id === p.frequency)
      );
      setKairosMode(p.kairosMode);
      setPurposefulWhy(p.purposefulWhy || '');
      setHypothesis(p.hypothesis || '');
      setCategoryId(p.categoryId || categories[0]?.id || 'cat-focus');
      setStartDate(p.startDate);
      setLinkedScriptId(p.linkedScriptId || '');
      setStatus(p.status);
      setGrowthDecision(p.growthDecision ?? '');
      setReflectionSummary(p.reflectionSummary || '');
    } else {
      const hasPrefilledExtras = Boolean(
        state.initialPurposefulWhy ||
          state.initialHypothesis ||
          state.initialLinkedScriptId
      );
      setAction(state.initialAction ?? '');
      setFrequency('daily');
      setFrequencyRule('');
      setFrequencyCount(3);
      setPeriodCount(DEFAULT_COUNT_BY_FREQ.daily);
      setShowCustom(false);
      setShowMore(hasPrefilledExtras);
      setKairosMode('gentle');
      setPurposefulWhy(state.initialPurposefulWhy ?? '');
      setHypothesis(state.initialHypothesis ?? '');
      setCategoryId(categories[0]?.id ?? 'cat-focus');
      setStartDate(getTodayKey());
      setLinkedScriptId(state.initialLinkedScriptId ?? '');
      setStatus('active');
      setGrowthDecision('');
      setReflectionSummary('');
    }
  }, [state, categories]);

  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onClose]);

  const ruleSupported = supportsFrequencyRule(frequency);
  const activeRule: '' | PactFrequencyRule = ruleSupported ? frequencyRule : '';
  const maxRuleCount = getMaxRuleCount(frequency);
  const safeRuleCount = Math.max(1, Math.min(maxRuleCount, Math.round(frequencyCount) || 1));
  const safePeriods = Math.max(1, Math.min(3650, Math.round(periodCount) || 1));
  const totalTarget = Math.min(
    3650,
    activeRule ? safePeriods * safeRuleCount : safePeriods
  );

  const durationLabel = useMemo(
    () => formatDurationLabel(frequency, safePeriods),
    [frequency, safePeriods]
  );
  const frequencyPhrase = useMemo(
    () => formatFrequencyPhrase(frequency, activeRule, safeRuleCount),
    [frequency, activeRule, safeRuleCount]
  );
  const endDate = useMemo(
    () => computeEndDate(startDate, frequency, safePeriods),
    [startDate, frequency, safePeriods]
  );
  const todayKey = getTodayKey();
  const isRareFrequency = !PRIMARY_FREQUENCIES.some((f) => f.id === frequency);

  if (!state) return null;

  const trimmedAction = action.trim();
  const presets = DURATION_PRESETS[frequency];
  const periodUnitShort = frequency === 'weekly' ? 'week' : 'month';

  const summaryMeta = (() => {
    if (activeRule === 'at-most') {
      return `Up to ${totalTarget} total (${safeRuleCount}/${periodUnitShort} max)`;
    }
    if (activeRule === 'at-least') {
      return `${totalTarget} check-ins target (${safeRuleCount}+/${periodUnitShort})`;
    }
    return `${totalTarget} ${totalTarget === 1 ? 'check-in' : 'check-ins'}`;
  })();

  function handleFrequencyChange(nextFreq: PactFrequency) {
    setFrequency(nextFreq);
    setPeriodCount(DEFAULT_COUNT_BY_FREQ[nextFreq]);
    setShowCustom(false);
    if (!supportsFrequencyRule(nextFreq)) {
      setFrequencyRule('');
    } else {
      const nextMax = getMaxRuleCount(nextFreq);
      setFrequencyCount((prev) =>
        Math.max(1, Math.min(nextMax, prev || (nextFreq === 'weekly' ? 3 : 4)))
      );
    }
  }

  function handleRuleChange(nextRule: '' | PactFrequencyRule) {
    setFrequencyRule(nextRule);
    if (nextRule && (frequencyCount < 1 || frequencyCount > maxRuleCount)) {
      setFrequencyCount(frequency === 'weekly' ? 3 : 4);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!trimmedAction) {
      setError('Write the action you want to try.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        action: trimmedAction,
        durationLabel,
        statement: buildStatement(
          trimmedAction,
          frequency,
          activeRule,
          safeRuleCount,
          durationLabel
        ),
        targetDays: totalTarget,
        frequency,
        frequencyRule: activeRule,
        frequencyCount: activeRule ? safeRuleCount : null,
        kairosMode,
        purposefulWhy: purposefulWhy.trim(),
        hypothesis: hypothesis.trim(),
        categoryId: categoryId || categories[0]?.id || 'cat-focus',
        startDate,
        ...(endDate ? { endDate } : {}),
        linkedScriptId: linkedScriptId || undefined,
        status,
        ...(growthDecision ? { growthDecision } : {}),
        reflectionSummary: reflectionSummary.trim(),
      };

      if (state?.mode === 'create') {
        await createPact(payload);
      } else if (state?.pact) {
        await updatePact(state.pact.id, payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save experiment');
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
      aria-labelledby="pact-modal-heading"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h2
            id="pact-modal-heading"
            className="font-display text-base font-semibold text-slate-50"
          >
            {state.mode === 'create' ? 'New Experiment' : 'Edit Experiment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Live Plain-English Summary */}
          <div className="px-4 py-3.5 rounded-lg bg-[#090F1A] border border-white/[0.08] space-y-1.5">
            <p className="font-display text-[15px] leading-snug text-slate-100">
              I will{' '}
              <span className={trimmedAction ? 'text-emerald-300 font-semibold' : 'text-slate-500'}>
                {trimmedAction || 'do something small'}
              </span>{' '}
              <span className="text-slate-200">{frequencyPhrase}</span> for{' '}
              <span className="text-emerald-300 font-semibold">{durationLabel}</span>
            </p>
            <p className="font-mono-tabular text-xs text-slate-400">
              <span>{summaryMeta}</span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span>
                {startDate === todayKey ? 'Starts today' : `Starts ${formatShortDate(startDate)}`}
              </span>
              {endDate && (
                <>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span>Ends {formatShortDate(endDate)}</span>
                </>
              )}
            </p>
          </div>

          {/* 1. Action */}
          <div className="space-y-1.5">
            <label
              htmlFor="pact-action-input"
              className="block text-xs font-medium text-slate-200"
            >
              What will you try?
            </label>
            <input
              id="pact-action-input"
              type="text"
              autoFocus
              maxLength={180}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="e.g. read 10 pages before coffee"
              className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.12] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>

          {/* 2. Frequency (+ optional At least / At most rule for Weekly & Monthly) */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-200">
              How often?
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B101B] border border-white/[0.08]">
              {PRIMARY_FREQUENCIES.map((item) => {
                const active = frequency === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleFrequencyChange(item.id)}
                    aria-pressed={active}
                    className={`h-8 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {ruleSupported && (
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B101B] border border-white/[0.08]">
                  {RULE_OPTIONS.map((opt) => {
                    const active = activeRule === opt.id;
                    return (
                      <button
                        key={opt.id || 'once'}
                        type="button"
                        onClick={() => handleRuleChange(opt.id)}
                        aria-pressed={active}
                        className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-[#1E293B] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {activeRule && (
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <div className="inline-flex items-center rounded-lg bg-[#0B101B] border border-white/[0.1] overflow-hidden">
                      <button
                        type="button"
                        aria-label="Decrease count"
                        onClick={() =>
                          setFrequencyCount((prev) => Math.max(1, prev - 1))
                        }
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                      >
                        <Minus size={13} />
                      </button>
                      <input
                        type="number"
                        aria-label={`Times per ${periodUnitShort}`}
                        min={1}
                        max={maxRuleCount}
                        value={safeRuleCount}
                        onChange={(e) => {
                          const next = Math.round(Number(e.target.value) || 1);
                          setFrequencyCount(
                            Math.max(1, Math.min(maxRuleCount, next))
                          );
                        }}
                        className="w-10 h-8 bg-transparent text-center font-mono-tabular text-xs font-semibold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        aria-label="Increase count"
                        onClick={() =>
                          setFrequencyCount((prev) =>
                            Math.min(maxRuleCount, prev + 1)
                          )
                        }
                        className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
                      >
                        <Plus size={13} />
                      </button>
                    </div>
                    <span className="whitespace-nowrap">
                      {safeRuleCount === 1 ? 'time' : 'times'} per {periodUnitShort}
                    </span>
                  </div>
                )}
              </div>
            )}

            {isRareFrequency && (
              <p className="text-[11px] text-slate-400">
                Currently set to{' '}
                <span className="text-slate-200 font-medium">
                  {ALL_FREQUENCIES.find((f) => f.id === frequency)?.label}
                </span>
                . Change it in More options.
              </p>
            )}
          </div>

          {/* 3. Duration */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-200">
              For how long?
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {presets.map((preset) => {
                const active = !showCustom && safePeriods === preset.count;
                return (
                  <button
                    key={preset.count}
                    type="button"
                    onClick={() => {
                      setPeriodCount(preset.count);
                      setShowCustom(false);
                    }}
                    aria-pressed={active}
                    className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : 'bg-[#0B101B] border-white/[0.08] text-slate-300 hover:border-white/[0.2] hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowCustom((prev) => !prev)}
                aria-pressed={showCustom}
                className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                  showCustom
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                    : 'bg-[#0B101B] border-white/[0.08] text-slate-400 hover:border-white/[0.2] hover:text-slate-200'
                }`}
              >
                Custom
              </button>
            </div>

            {showCustom && (
              <div className="flex items-center gap-2 pt-1.5">
                <input
                  id="pact-target-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={periodCount}
                  onChange={(e) =>
                    setPeriodCount(Math.max(1, Math.min(3650, Number(e.target.value) || 1)))
                  }
                  className="w-24 h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.12] font-mono-tabular text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <span className="text-xs text-slate-400">
                  {CUSTOM_UNIT_LABEL[frequency]}
                </span>
              </div>
            )}
          </div>

          {/* Optional Details Disclosure */}
          <div className="pt-1 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => setShowMore((prev) => !prev)}
              aria-expanded={showMore}
              className="flex items-center gap-1.5 py-1 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
            >
              {showMore ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>More options</span>
            </button>

            {showMore && (
              <div className="pt-3 space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pact-why-input"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Why try this?
                  </label>
                  <input
                    id="pact-why-input"
                    type="text"
                    maxLength={400}
                    value={purposefulWhy}
                    onChange={(e) => setPurposefulWhy(e.target.value)}
                    placeholder="What are you curious to notice?"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pact-hypothesis-input"
                    className="block text-xs font-medium text-slate-300"
                  >
                    What do you expect might happen?
                  </label>
                  <input
                    id="pact-hypothesis-input"
                    type="text"
                    maxLength={400}
                    value={hypothesis}
                    onChange={(e) => setHypothesis(e.target.value)}
                    placeholder="Optional guess to compare against later"
                    className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pact-start-date"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Start date
                    </label>
                    <input
                      id="pact-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 [color-scheme:dark]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pact-frequency-select"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Schedule
                    </label>
                    <select
                      id="pact-frequency-select"
                      value={frequency}
                      onChange={(e) =>
                        handleFrequencyChange(e.target.value as PactFrequency)
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
                    >
                      {ALL_FREQUENCIES.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pact-category-select"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Category
                    </label>
                    <select
                      id="pact-category-select"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-300">
                    Energy level
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B101B] border border-white/[0.08]">
                    {ENERGY_MODES.map((mode) => {
                      const active = kairosMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setKairosMode(mode.id)}
                          aria-pressed={active}
                          className={`h-8 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-[#1E293B] text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {cognitiveScripts.length > 0 && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="pact-script-select"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Linked script
                    </label>
                    <select
                      id="pact-script-select"
                      value={linkedScriptId}
                      onChange={(e) => setLinkedScriptId(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-200"
                    >
                      <option value="">None</option>
                      {cognitiveScripts.map((scr) => (
                        <option key={scr.id} value={scr.id}>
                          {scr.oldBelief.slice(0, 70)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Reflection & Status on Edit */}
          {state.mode === 'edit' && (
            <div className="p-3.5 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <RefreshCw size={13} className="text-violet-400" />
                  <span>Status &amp; Next Step</span>
                </div>
                <select
                  aria-label="Experiment status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PactStatus)}
                  className="h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.1] text-xs text-slate-100"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="pivoted">Pivoted</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {DECISIONS.map((d) => {
                  const active = growthDecision === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setGrowthDecision(d.id);
                        if (d.id === 'pause') setStatus('paused');
                        if (d.id === 'pivot') setStatus('pivoted');
                        if (d.id === 'persist') setStatus('active');
                      }}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        active
                          ? 'bg-violet-500/20 border-violet-400/50 text-violet-100'
                          : 'bg-[#111827] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                      }`}
                    >
                      <p className="text-xs font-semibold">{d.label}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{d.desc}</p>
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={2}
                maxLength={1200}
                value={reflectionSummary}
                onChange={(e) => setReflectionSummary(e.target.value)}
                placeholder="What did you notice or learn from this experiment?"
                className="w-full p-2.5 rounded-lg bg-[#111827] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-violet-400"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] whitespace-nowrap transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap transition-colors"
            >
              {saving
                ? 'Saving...'
                : state.mode === 'create'
                  ? 'Start Experiment'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
