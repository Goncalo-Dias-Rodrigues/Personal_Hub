import { Brain, Hand, Heart, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { ExperimentPact, ResistanceLens } from '../../shared/types/index.ts';

export interface ResistanceModalState {
  pact?: ExperimentPact;
  taskId?: string;
  title: string;
}

interface ResistanceModalProps {
  state: ResistanceModalState | null;
  onClose: () => void;
}

const LENS_CONFIG: {
  id: ResistanceLens;
  title: string;
  subtitle: string;
  question: string;
  quickFixLabel: string;
  defaultAdjustment: string;
}[] = [
  {
    id: 'head',
    title: 'Head · Cognitive',
    subtitle: 'Clarity & Scope',
    question: 'Is the next step vague, overwhelming, or lacking a clear starting cue?',
    quickFixLabel: 'Shrink Pact to a 5-minute micro-step',
    defaultAdjustment: 'Shrink scope to a 5-minute entry ritual.',
  },
  {
    id: 'heart',
    title: 'Heart · Emotional',
    subtitle: 'Fear & Boredom',
    question: 'Are perfectionism, fear of judgment, or boredom making this feel heavy?',
    quickFixLabel: 'Switch Pact to Gentle / Low-Stakes mode',
    defaultAdjustment: 'Lower the stakes and switch to Gentle Kairos mode.',
  },
  {
    id: 'hand',
    title: 'Hand · Practical',
    subtitle: 'Environment & Timing',
    question: 'Does your physical setup, calendar timing, or energy window work against you?',
    quickFixLabel: 'Note a better time window & prep cue',
    defaultAdjustment: 'Pair with an existing daily anchor at a gentler hour.',
  },
];

export function ResistanceModal({ state, onClose }: ResistanceModalProps) {
  const { createResistanceLog, updatePact } = useCalendar();
  const [lens, setLens] = useState<ResistanceLens>('head');
  const [signal, setSignal] = useState('');
  const [adjustment, setAdjustment] = useState('');
  const [applyToPact, setApplyToPact] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!state) return;
    setLens('head');
    setSignal('');
    setAdjustment(LENS_CONFIG[0].defaultAdjustment);
    setApplyToPact(Boolean(state.pact));
    setError(null);
  }, [state]);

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

  const activeLens = LENS_CONFIG.find((l) => l.id === lens) ?? LENS_CONFIG[0];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanSignal = signal.trim();
    if (!cleanSignal) {
      setError('Name what signal you notice without blaming yourself.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await createResistanceLog({
        lens,
        signal: cleanSignal,
        adjustment: adjustment.trim(),
        pactId: state?.pact?.id,
        taskId: state?.taskId,
      });

      if (state?.pact && applyToPact) {
        if (lens === 'heart' && state.pact.kairosMode !== 'gentle') {
          await updatePact(state.pact.id, { kairosMode: 'gentle' });
        } else if (lens === 'head' && !state.pact.action.includes('(5m micro-step)')) {
          await updatePact(state.pact.id, {
            action: `${state.pact.action} (5m micro-step)`.slice(0, 180),
          });
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reflection');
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
      aria-labelledby="resistance-modal-heading"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2
              id="resistance-modal-heading"
              className="font-display text-base font-semibold text-slate-50"
            >
              Triple-Check Resistance
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-md">
              {state.title}
            </p>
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
          <p className="text-xs text-slate-300 leading-relaxed">
            Procrastination is information, not a character flaw. Check which signal is speaking through your resistance:
          </p>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {LENS_CONFIG.map((item) => {
              const active = lens === item.id;
              const Icon =
                item.id === 'head' ? Brain : item.id === 'heart' ? Heart : Hand;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setLens(item.id);
                    setAdjustment(item.defaultAdjustment);
                  }}
                  className={`p-3 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                      : 'bg-[#0B101B] border-white/[0.08] text-slate-300 hover:border-white/[0.18]'
                  }`}
                >
                  <Icon
                    size={15}
                    className={active ? 'text-amber-300 mb-1.5' : 'text-slate-400 mb-1.5'}
                  />
                  <p className="text-xs font-semibold">{item.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{item.subtitle}</p>
                </button>
              );
            })}
          </div>

          <div className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.08] text-xs text-slate-300">
            {activeLens.question}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              What signal am I noticing?
            </label>
            <textarea
              rows={2}
              autoFocus
              maxLength={500}
              value={signal}
              onChange={(e) => setSignal(e.target.value)}
              placeholder="e.g., I'm hesitating because the scope feels fuzzy after work..."
              className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Kind, experimental adjustment
            </label>
            <input
              type="text"
              maxLength={500}
              value={adjustment}
              onChange={(e) => setAdjustment(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>

          {state.pact && (lens === 'head' || lens === 'heart') && (
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToPact}
                onChange={(e) => setApplyToPact(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-amber-500"
              />
              <span>{activeLens.quickFixLabel} automatically</span>
            </label>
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
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-60"
            >
              {saving ? 'Logging...' : 'Log Check-In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
