import { Compass, RefreshCw, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  ExperimentPact,
  GrowthLoopDecision,
  KairosEnergyMode,
  PactFrequency,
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

const DURATION_PRESETS: { label: string; days: number }[] = [
  { label: '7 days', days: 7 },
  { label: '14 days', days: 14 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: '365 days', days: 365 },
];

const KAIROS_MODES: { id: KairosEnergyMode; label: string; hint: string }[] = [
  { id: 'deep', label: 'Deep Focus', hint: 'Best during peak mental clarity' },
  { id: 'gentle', label: 'Gentle / Low-Stakes', hint: 'Easy entry when energy is low' },
  { id: 'social', label: 'Social / Public', hint: 'Shared curiosity or accountability' },
];

const DECISIONS: { id: GrowthLoopDecision; label: string; desc: string }[] = [
  { id: 'persist', label: 'Persist', desc: 'Keep the experiment going for another cycle' },
  { id: 'pause', label: 'Pause', desc: 'Step back intentionally while keeping data' },
  { id: 'pivot', label: 'Pivot', desc: 'Adjust the hypothesis or design a fresh Pact' },
];

export function PactModal({ state, onClose }: PactModalProps) {
  const { categories, cognitiveScripts, createPact, updatePact } = useCalendar();

  const [action, setAction] = useState('');
  const [durationLabel, setDurationLabel] = useState('14 days');
  const [targetDays, setTargetDays] = useState(14);
  const [frequency, setFrequency] = useState<PactFrequency>('daily');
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
      setAction(p.action);
      setDurationLabel(p.durationLabel);
      setTargetDays(p.targetDays);
      setFrequency(p.frequency);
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
      setAction(state.initialAction ?? '');
      setDurationLabel('14 days');
      setTargetDays(14);
      setFrequency('daily');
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

  if (!state) return null;

  const liveStatement = `I will ${action.trim() || '[tiny repeatable action]'} for ${
    durationLabel.trim() || `${targetDays} days`
  }`;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanAction = action.trim();
    if (!cleanAction) {
      setError('Describe the small repeatable action you want to test.');
      return;
    }
    const cleanDuration = durationLabel.trim() || `${targetDays} days`;

    setSaving(true);
    setError(null);
    try {
      const payload = {
        action: cleanAction,
        durationLabel: cleanDuration,
        statement: `I will ${cleanAction} for ${cleanDuration}`,
        targetDays: Math.max(1, Math.min(3650, Number(targetDays) || 14)),
        frequency,
        kairosMode,
        purposefulWhy: purposefulWhy.trim(),
        hypothesis: hypothesis.trim(),
        categoryId: categoryId || categories[0]?.id || 'cat-focus',
        startDate,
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
      setError(err instanceof Error ? err.message : 'Unable to save Pact');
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
      <div className="w-full max-w-xl rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Compass size={16} className="text-emerald-400" />
            <h2
              id="pact-modal-heading"
              className="font-display text-base font-semibold text-slate-50"
            >
              {state.mode === 'create' ? 'Design a Tiny Experiment (PACT)' : 'Edit Pact & Growth Loop'}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Live Pact Formula Banner */}
          <div className="p-3.5 rounded-lg bg-[#090F1A] border border-emerald-500/30 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-emerald-300 font-medium">
              <span>Pact Statement</span>
              <span>Purposeful · Actionable · Continuous · Trackable</span>
            </div>
            <p className="font-display text-sm font-semibold text-slate-50">
              &ldquo;{liveStatement}&rdquo;
            </p>
          </div>

          <div>
            <label
              htmlFor="pact-action-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              I will… (Actionable &amp; Continuous)
            </label>
            <input
              id="pact-action-input"
              type="text"
              autoFocus
              maxLength={180}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="sketch one observation in my notebook, read 10 pages before coffee..."
              className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                For… (Duration Label)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={durationLabel}
                  onChange={(e) => setDurationLabel(e.target.value)}
                  placeholder="14 days"
                  className="flex-1 min-w-[120px] h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <div className="flex flex-wrap items-center gap-1">
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => {
                        setDurationLabel(preset.label);
                        setTargetDays(preset.days);
                      }}
                      className={`px-2 h-9 rounded-md font-mono-tabular text-xs border transition-colors ${
                        targetDays === preset.days && durationLabel === preset.label
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-[#0B101B] border-white/[0.08] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {preset.days}d
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="pact-target-days"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Target Check-ins
              </label>
              <input
                id="pact-target-days"
                type="number"
                min={1}
                max={3650}
                value={targetDays}
                onChange={(e) => setTargetDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Cadence
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as PactFrequency)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Biweekly (Every 2 weeks)</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly (Every 3 months)</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 [color-scheme:dark]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Calendar Category
              </label>
              <select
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

          {/* Kairos Mindful Productivity Alignment */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Kairos Energy Mode (Chronos vs. Kairos)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {KAIROS_MODES.map((km) => {
                const active = kairosMode === km.id;
                return (
                  <button
                    key={km.id}
                    type="button"
                    onClick={() => setKairosMode(km.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                        : 'bg-[#0B101B] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                    }`}
                  >
                    <p className="text-xs font-medium">{km.label}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{km.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5">
                <Sparkles size={12} className="text-cyan-400" />
                <span>Curiosity Question / Purposeful Why</span>
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={purposefulWhy}
                onChange={(e) => setPurposefulWhy(e.target.value)}
                placeholder="What makes this genuinely interesting right now?"
                className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Hypothesis to Test (Not Pass/Fail)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={hypothesis}
                onChange={(e) => setHypothesis(e.target.value)}
                placeholder="I wonder what happens to my focus when I..."
                className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {cognitiveScripts.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Linked Cognitive Script (optional)
              </label>
              <select
                value={linkedScriptId}
                onChange={(e) => setLinkedScriptId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-200"
              >
                <option value="">None</option>
                {cognitiveScripts.map((scr) => (
                  <option key={scr.id} value={scr.id}>
                    [{scr.scriptType}] {scr.oldBelief.slice(0, 70)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Growth Loop Reflection (Persist / Pause / Pivot) on Edit */}
          {state.mode === 'edit' && (
            <div className="p-3.5 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
                  <RefreshCw size={13} className="text-violet-400" />
                  <span>Growth Loop Decision</span>
                </div>
                <select
                  aria-label="Pact status"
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
                      <p className="text-[10px] text-slate-400 mt-0.5">{d.desc}</p>
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={2}
                maxLength={1200}
                value={reflectionSummary}
                onChange={(e) => setReflectionSummary(e.target.value)}
                placeholder="What did you learn about yourself from running this Pact?"
                className="w-full p-2.5 rounded-lg bg-[#111827] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500 resize-none"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : state.mode === 'create'
                  ? 'Start Experiment'
                  : 'Save Pact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
