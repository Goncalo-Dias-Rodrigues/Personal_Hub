import {
  BookOpen,
  CalendarPlus,
  Check,
  CheckSquare,
  Compass,
  Copy,
  Download,
  Eye,
  FolderOutput,
  PauseCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  CognitiveScript,
  CognitiveScriptType,
  EnergyImpact,
  ExperimentPact,
  FieldNote,
  FieldNoteType,
  PlusMinusNextEntry,
} from '../../shared/types/index.ts';
import { getTodayKey } from '../../shared/utils/dateUtils.ts';
import { downloadMarkdownFile } from '../../shared/utils/exportUtils.ts';
import { CuriosityHeatmap } from './CuriosityHeatmap';
import { PactModal } from './PactModal';
import type { PactModalState } from './PactModal';
import { ResistanceModal } from './ResistanceModal';
import type { ResistanceModalState } from './ResistanceModal';
import { TinyCityDiorama } from './TinyCityDiorama';

interface ExperimentsViewProps {
  createPactSignal: number;
  onSchedulePact: (pact: ExperimentPact) => void;
  onCreatePactTask: (pact: ExperimentPact) => void;
}

type LabTab = 'pacts' | 'anthropology' | 'reviews';

const PACT_FREQUENCY_LABELS: Record<ExperimentPact['frequency'], string> = {
  daily: 'daily',
  weekdays: 'weekdays',
  weekly: 'weekly',
  biweekly: 'biweekly',
  monthly: 'monthly',
  quarterly: 'quarterly',
  yearly: 'yearly',
};

function formatPactCadence(pact: ExperimentPact): string {
  if (
    pact.frequencyRule &&
    pact.frequencyCount &&
    (pact.frequency === 'weekly' || pact.frequency === 'monthly')
  ) {
    const unit = pact.frequency === 'weekly' ? 'week' : 'month';
    const ruleText = pact.frequencyRule === 'at-least' ? 'at least' : 'at most';
    return `${ruleText} ${pact.frequencyCount}×/${unit}`;
  }
  return PACT_FREQUENCY_LABELS[pact.frequency] ?? pact.frequency;
}

function getCurrentPeriodDoneCount(pact: ExperimentPact, todayKey: string): number {
  if (pact.frequency === 'monthly') {
    const monthPrefix = todayKey.slice(0, 7);
    return pact.checkIns.filter(
      (c) => c.status === 'done' && c.date.startsWith(monthPrefix)
    ).length;
  }
  // ISO Mon–Sun week
  const dt = new Date(`${todayKey}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return 0;
  const day = dt.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(dt.getTime());
  start.setUTCDate(start.getUTCDate() + diffToMonday);
  const end = new Date(start.getTime());
  end.setUTCDate(end.getUTCDate() + 6);
  const startKey = start.toISOString().slice(0, 10);
  const endKey = end.toISOString().slice(0, 10);
  return pact.checkIns.filter(
    (c) => c.status === 'done' && c.date >= startKey && c.date <= endKey
  ).length;
}

const SCRIPT_META: {
  id: CognitiveScriptType;
  label: string;
  cue: string;
}[] = [
  {
    id: 'sequel',
    label: 'The Sequel Script',
    cue: 'Doing what follows your past path instead of testing what fits now.',
  },
  {
    id: 'crowd-pleaser',
    label: 'The Crowd-Pleaser Script',
    cue: 'Chasing external applause or inherited definitions of success.',
  },
  {
    id: 'epic',
    label: 'The Epic Script',
    cue: 'Believing you need one grand passion or massive all-or-nothing goal.',
  },
];

function deriveDefaultExportFolder(
  experimentsExportPath: string,
  musicVaultPath: string
): string {
  if (experimentsExportPath.trim()) return experimentsExportPath;
  if (musicVaultPath.trim()) {
    const cleaned = musicVaultPath.replace(/[\\/]+$/, '');
    const sep = cleaned.includes('\\') ? '\\' : '/';
    const parts = cleaned.split(/[\\/]/);
    if (parts.length > 1) {
      parts.pop();
      return `${parts.join(sep)}${sep}Tiny Experiments`;
    }
  }
  return 'Tiny Experiments';
}

function buildExperimentMarkdown(input: {
  title: string;
  pact?: ExperimentPact;
  review?: PlusMinusNextEntry;
  relatedNotes: FieldNote[];
  unlearnedScripts: CognitiveScript[];
}): string {
  const today = getTodayKey();
  const lines: string[] = [
    '---',
    `date: ${today}`,
    'tags: [tiny-experiments, pact, learn-in-public]',
    '---',
    '',
    `# ${input.title}`,
    '',
  ];

  if (input.pact) {
    const doneCount = input.pact.checkIns.filter((c) => c.status === 'done').length;
    const skipCount = input.pact.checkIns.filter((c) => c.status === 'skipped-data').length;
    lines.push('## Pact');
    lines.push(`> "${input.pact.statement}"`);
    lines.push('');
    lines.push(`- **Status:** ${input.pact.status}`);
    lines.push(`- **Cadence:** ${formatPactCadence(input.pact)} · **Kairos mode:** ${input.pact.kairosMode}`);
    lines.push(`- **Check-ins:** ${doneCount} done · ${skipCount} neutral skips (Target: ${input.pact.targetDays})`);
    if (input.pact.purposefulWhy) {
      lines.push(`- **Purposeful Why:** ${input.pact.purposefulWhy}`);
    }
    if (input.pact.hypothesis) {
      lines.push(`- **Hypothesis:** ${input.pact.hypothesis}`);
    }
    if (input.pact.growthDecision) {
      lines.push(`- **Growth Loop Decision:** ${input.pact.growthDecision}`);
    }
    if (input.pact.reflectionSummary) {
      lines.push(`- **Reflection:** ${input.pact.reflectionSummary}`);
    }
    lines.push('');
  }

  if (input.review) {
    lines.push(`## Plus-Minus-Next (${input.review.date})`);
    lines.push('');
    lines.push('### + Plus (What worked / energized)');
    for (const item of input.review.plus) lines.push(`- ${item}`);
    if (input.review.plus.length === 0) lines.push('- (none recorded)');
    lines.push('');
    lines.push('### - Minus (Friction / drained)');
    for (const item of input.review.minus) lines.push(`- ${item}`);
    if (input.review.minus.length === 0) lines.push('- (none recorded)');
    lines.push('');
    lines.push('### -> Next (Next tiny experiment)');
    for (const item of input.review.next) lines.push(`- ${item}`);
    if (input.review.next.length === 0) lines.push('- (none recorded)');
    lines.push('');
    if (input.review.learnInPublicSummary) {
      lines.push('### Learn in Public');
      lines.push(input.review.learnInPublicSummary);
      lines.push('');
    }
  }

  if (input.relatedNotes.length > 0) {
    lines.push('## Field Notes (Self-Anthropology)');
    for (const n of input.relatedNotes.slice(0, 12)) {
      lines.push(`- **${n.date} ${n.time}** (${n.noteType}, ${n.energyImpact}): ${n.text}`);
    }
    lines.push('');
  }

  if (input.unlearnedScripts.length > 0) {
    lines.push('## Scripts Examined');
    for (const scr of input.unlearnedScripts.slice(0, 6)) {
      lines.push(`- **${scr.scriptType}:** "${scr.oldBelief}" -> *${scr.curiosityReframe || 'Examining'}*`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function ExperimentsView({
  createPactSignal,
  onSchedulePact,
  onCreatePactTask,
}: ExperimentsViewProps) {
  const {
    pacts,
    fieldNotes,
    cognitiveScripts,
    resistanceLogs,
    plusMinusNext,
    experimentsExportPath,
    musicVaultPath,
    checkInPact,
    updatePact,
    deletePact,
    createFieldNote,
    deleteFieldNote,
    createCognitiveScript,
    updateCognitiveScript,
    deleteCognitiveScript,
    createPlusMinusNext,
    deletePlusMinusNext,
    exportExperimentMarkdown,
    settings,
    updateSettings,
  } = useCalendar();

  const todayKey = getTodayKey();
  const [activeTab, setActiveTab] = useState<LabTab>('pacts');
  const visualMode = settings.experimentsVisualMode;
  const setVisualMode = (mode: 'city' | 'graph' | 'both' | 'none') => {
    void updateSettings({ experimentsVisualMode: mode });
  };
  const [pactModal, setPactModal] = useState<PactModalState | null>(null);
  const [resistanceModal, setResistanceModal] =
    useState<ResistanceModalState | null>(null);
  const [pactFilter, setPactFilter] = useState<'all' | 'active' | 'archived'>('all');

  // Quick check-in optional note state
  const [checkInNoteByPact, setCheckInNoteByPact] = useState<Record<string, string>>({});
  const [checkInEnergyByPact, setCheckInEnergyByPact] = useState<
    Record<string, EnergyImpact>
  >({});

  // Field Note composer
  const [noteText, setNoteText] = useState('');
  const [noteType, setNoteType] = useState<FieldNoteType>('curiosity');
  const [noteEnergy, setNoteEnergy] = useState<EnergyImpact>('fueled');
  const [notePactId, setNotePactId] = useState('');

  // Cognitive Script composer
  const [scriptType, setScriptType] = useState<CognitiveScriptType>('epic');
  const [oldBelief, setOldBelief] = useState('');
  const [curiosityReframe, setCuriosityReframe] = useState('');

  // Plus-Minus-Next composer
  const [reviewTitle, setReviewTitle] = useState('Weekly Lab Reflection');
  const [reviewPactId, setReviewPactId] = useState('');
  const [plusText, setPlusText] = useState('');
  const [minusText, setMinusText] = useState('');
  const [nextText, setNextText] = useState('');
  const [learnInPublicText, setLearnInPublicText] = useState('');

  // Markdown Exporter state
  const [exportFolderPath, setExportFolderPath] = useState(() =>
    deriveDefaultExportFolder(experimentsExportPath, musicVaultPath)
  );
  const [exportFileName, setExportFileName] = useState(
    `Tiny Experiments - ${todayKey}`
  );
  const [exportPactId, setExportPactId] = useState('');
  const [exportReviewId, setExportReviewId] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  const prevCreatePactSignalRef = useRef(createPactSignal);
  useEffect(() => {
    if (createPactSignal > prevCreatePactSignalRef.current) {
      prevCreatePactSignalRef.current = createPactSignal;
      setPactModal({ mode: 'create' });
    }
  }, [createPactSignal]);

  useEffect(() => {
    if (experimentsExportPath && !exportFolderPath) {
      setExportFolderPath(experimentsExportPath);
    }
  }, [experimentsExportPath, exportFolderPath]);

  const filteredPacts = useMemo(() => {
    return pacts.filter((p) => {
      if (pactFilter === 'active') return p.status === 'active';
      if (pactFilter === 'archived') return p.status !== 'active';
      return true;
    });
  }, [pacts, pactFilter]);

  const totalCheckIns = useMemo(
    () => pacts.reduce((sum, p) => sum + p.checkIns.length, 0),
    [pacts]
  );

  const selectedExportPact = useMemo(
    () => pacts.find((p) => p.id === exportPactId) ?? pacts[0],
    [pacts, exportPactId]
  );
  const selectedExportReview = useMemo(
    () => plusMinusNext.find((r) => r.id === exportReviewId) ?? plusMinusNext[0],
    [plusMinusNext, exportReviewId]
  );

  const generatedMarkdown = useMemo(() => {
    const relatedNotes = selectedExportPact
      ? fieldNotes.filter(
          (n) => !n.linkedPactId || n.linkedPactId === selectedExportPact.id
        )
      : fieldNotes;
    return buildExperimentMarkdown({
      title: exportFileName.trim() || `Tiny Experiments - ${todayKey}`,
      pact: selectedExportPact,
      review: selectedExportReview,
      relatedNotes,
      unlearnedScripts: cognitiveScripts.filter((s) => s.unlearned),
    });
  }, [
    exportFileName,
    todayKey,
    selectedExportPact,
    selectedExportReview,
    fieldNotes,
    cognitiveScripts,
  ]);

  async function handleAddFieldNote(e: FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    await createFieldNote({
      text: noteText.trim(),
      noteType,
      energyImpact: noteEnergy,
      linkedPactId: notePactId || undefined,
    });
    setNoteText('');
  }

  async function handleAddScript(e: FormEvent) {
    e.preventDefault();
    if (!oldBelief.trim()) return;
    await createCognitiveScript({
      scriptType,
      oldBelief: oldBelief.trim(),
      curiosityReframe: curiosityReframe.trim(),
      unlearned: Boolean(curiosityReframe.trim()),
    });
    setOldBelief('');
    setCuriosityReframe('');
  }

  async function handleSaveReview(e: FormEvent) {
    e.preventDefault();
    const plus = plusText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const minus = minusText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = nextText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (plus.length === 0 && minus.length === 0 && next.length === 0) return;

    const created = await createPlusMinusNext({
      title: reviewTitle.trim() || 'Weekly Lab Reflection',
      pactId: reviewPactId || undefined,
      plus,
      minus,
      next,
      learnInPublicSummary: learnInPublicText.trim(),
    });
    setPlusText('');
    setMinusText('');
    setNextText('');
    setLearnInPublicText('');
    setExportReviewId(created.id);
  }

  async function handleCopyMarkdown() {
    await navigator.clipboard.writeText(generatedMarkdown);
    setCopiedNotice(true);
    window.setTimeout(() => setCopiedNotice(false), 2000);
  }

  async function handleWriteToObsidian() {
    await exportExperimentMarkdown({
      folderPath: exportFolderPath,
      fileName: exportFileName,
      markdown: generatedMarkdown,
    });
  }

  return (
    <div className="h-full overflow-y-auto bg-[#090D16] p-5 md:p-6 space-y-6">
      {/* Header Strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-50 tracking-tight">
            Tiny Experiments Lab
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Replace rigid linear goals with curiosity-driven Pacts, mindful energy checks, and joyful field notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="font-mono-tabular text-xs text-slate-300 flex flex-wrap items-center gap-2">
            <span>{pacts.filter((p) => p.status === 'active').length} active Pacts</span>
            <span className="text-slate-600">·</span>
            <span>{totalCheckIns} check-ins</span>
            <span className="text-slate-600">·</span>
            <span>{fieldNotes.length} field notes</span>
            <span className="text-slate-600">·</span>
            <span>{cognitiveScripts.filter((s) => s.unlearned).length} scripts unlearned</span>
          </div>

          <div
            role="group"
            aria-label="Progress visualization mode"
            className="inline-flex items-center p-0.5 rounded-lg bg-[#0F1624] border border-white/[0.08] text-xs"
          >
            {(
              [
                { id: 'city', label: 'Only City' },
                { id: 'graph', label: 'Only Graph' },
                { id: 'both', label: 'Both' },
                { id: 'none', label: 'Nothing' },
              ] as const
            ).map((opt) => {
              const active = visualMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVisualMode(opt.id)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Gamification & Progress Overview: Configurable City / Graph / Both / Nothing */}
      {visualMode !== 'none' && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            visualMode === 'both' ? 'xl:grid-cols-2' : ''
          }`}
        >
          {(visualMode === 'city' || visualMode === 'both') && (
            <TinyCityDiorama
              pacts={pacts}
              fieldNotes={fieldNotes}
              cognitiveScripts={cognitiveScripts}
              resistanceLogs={resistanceLogs}
              plusMinusNext={plusMinusNext}
            />
          )}
          {(visualMode === 'graph' || visualMode === 'both') && (
            <CuriosityHeatmap
              pacts={pacts}
              fieldNotes={fieldNotes}
              cognitiveScripts={cognitiveScripts}
              resistanceLogs={resistanceLogs}
              plusMinusNext={plusMinusNext}
            />
          )}
        </div>
      )}

      {/* Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'pacts', label: 'Pacts & Growth Loops', count: pacts.length },
              {
                id: 'anthropology',
                label: 'Field Notes & Scripts',
                count: fieldNotes.length + cognitiveScripts.length,
              },
              {
                id: 'reviews',
                label: 'Plus-Minus-Next & Export',
                count: plusMinusNext.length,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative pb-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-2 font-mono-tabular text-xs text-slate-500">
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPactModal({ mode: 'create' })}
          className="mb-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
        >
          <Plus size={14} />
          <span>New Experiment</span>
        </button>
      </div>

      {/* TAB 1: PACTS & GROWTH LOOPS */}
      {activeTab === 'pacts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              {(['all', 'active', 'archived'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPactFilter(f)}
                  className={`px-3 py-1.5 rounded-md border transition-colors capitalize ${
                    pactFilter === f
                      ? 'bg-[#172236] border-white/[0.2] text-white font-medium'
                      : 'bg-[#0E1523] border-white/[0.07] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-400">
              Skip = neutral data point, never failure.
            </span>
          </div>

          {filteredPacts.length === 0 ? (
            <div className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-8 text-center space-y-3">
              <Compass size={26} className="mx-auto text-emerald-400/80" />
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Ready for your first Tiny Experiment
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                Start with a gentle, repeatable Pact — &ldquo;I will [action] for [duration]&rdquo; — to gather honest data about what energizes you.
              </p>
              <button
                type="button"
                onClick={() => setPactModal({ mode: 'create' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
              >
                <Plus size={14} />
                <span>New Experiment</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredPacts.map((pact) => {
                const todayEntry = pact.checkIns.find((c) => c.date === todayKey);
                const doneCount = pact.checkIns.filter((c) => c.status === 'done').length;
                const skipCount = pact.checkIns.filter(
                  (c) => c.status === 'skipped-data'
                ).length;
                const pct = Math.min(
                  100,
                  Math.round((pact.checkIns.length / Math.max(1, pact.targetDays)) * 100)
                );

                const hasPeriodRule =
                  Boolean(pact.frequencyRule && pact.frequencyCount) &&
                  (pact.frequency === 'weekly' || pact.frequency === 'monthly');
                const periodLabel = pact.frequency === 'monthly' ? 'This month' : 'This week';
                const periodDone = hasPeriodRule
                  ? getCurrentPeriodDoneCount(pact, todayKey)
                  : 0;
                const periodTarget = pact.frequencyCount ?? 1;
                const isOverLimit =
                  hasPeriodRule &&
                  pact.frequencyRule === 'at-most' &&
                  periodDone > periodTarget;
                const isAtLimit =
                  hasPeriodRule &&
                  pact.frequencyRule === 'at-most' &&
                  periodDone === periodTarget;
                const isPeriodMet =
                  hasPeriodRule &&
                  pact.frequencyRule === 'at-least' &&
                  periodDone >= periodTarget;
                const barPct =
                  pact.frequencyRule === 'at-most'
                    ? Math.min(100, Math.round((doneCount / Math.max(1, pact.targetDays)) * 100))
                    : pct;

                return (
                  <article
                    key={pact.id}
                    className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono-tabular text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                            <span
                              className={
                                pact.status === 'active'
                                  ? 'text-emerald-300 font-medium'
                                  : 'text-slate-400'
                              }
                            >
                              {pact.status.toUpperCase()}
                            </span>
                            <span>·</span>
                            <span>{formatPactCadence(pact)}</span>
                            <span>·</span>
                            <span className="text-amber-300/90">
                              Kairos: {pact.kairosMode}
                            </span>
                            {pact.growthDecision && (
                              <>
                                <span>·</span>
                                <span className="text-violet-300">
                                  Loop: {pact.growthDecision}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="font-display text-base font-semibold text-slate-50 mt-1">
                            &ldquo;{pact.statement}&rdquo;
                          </h3>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPactModal({ mode: 'edit', pact })}
                            className="px-2.5 py-1 rounded-md text-xs text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePact(pact.id)}
                            aria-label={`Delete ${pact.statement}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-rose-300 hover:bg-rose-500/10"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {(pact.purposefulWhy || pact.hypothesis) && (
                        <div className="text-xs text-slate-300 space-y-1 bg-[#0B101B] border border-white/[0.06] rounded-lg p-2.5">
                          {pact.purposefulWhy && (
                            <p>
                              <span className="text-cyan-300 font-medium">Why: </span>
                              {pact.purposefulWhy}
                            </p>
                          )}
                          {pact.hypothesis && (
                            <p>
                              <span className="text-emerald-300 font-medium">
                                Hypothesis:{' '}
                              </span>
                              {pact.hypothesis}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-xs">
                          <span className="text-slate-300">
                            {doneCount} done · {skipCount} skipped-data
                          </span>
                          <span className="text-slate-400">
                            {pact.frequencyRule === 'at-most'
                              ? `${doneCount}/${pact.targetDays} max`
                              : `${pact.checkIns.length}/${pact.targetDays} (${pct}%)`}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#192338] overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              isOverLimit
                                ? 'bg-rose-400'
                                : isAtLimit
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        {hasPeriodRule && (
                          <p
                            className={`font-mono-tabular text-[11px] ${
                              isOverLimit
                                ? 'text-rose-300'
                                : isAtLimit
                                  ? 'text-amber-300'
                                  : isPeriodMet
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                            }`}
                          >
                            {periodLabel}: {periodDone}/{periodTarget}{' '}
                            {pact.frequencyRule === 'at-most'
                              ? isOverLimit
                                ? '· over limit'
                                : isAtLimit
                                  ? '· at limit'
                                  : `· ${periodTarget - periodDone} remaining`
                              : isPeriodMet
                                ? '· target met'
                                : `· ${periodTarget - periodDone} left`}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Today Check-In Row */}
                    <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={checkInNoteByPact[pact.id] ?? ''}
                          onChange={(e) =>
                            setCheckInNoteByPact((prev) => ({
                              ...prev,
                              [pact.id]: e.target.value,
                            }))
                          }
                          placeholder="Quick observation for today (optional)..."
                          className="flex-1 min-w-[160px] h-8 px-2.5 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-100 placeholder:text-slate-500"
                        />
                        <select
                          aria-label="Check-in energy"
                          value={checkInEnergyByPact[pact.id] ?? 'fueled'}
                          onChange={(e) =>
                            setCheckInEnergyByPact((prev) => ({
                              ...prev,
                              [pact.id]: e.target.value as EnergyImpact,
                            }))
                          }
                          className="h-8 px-2 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-200"
                        >
                          <option value="fueled">Fueled</option>
                          <option value="neutral">Neutral</option>
                          <option value="drained">Drained</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await checkInPact(pact.id, {
                                date: todayKey,
                                status: 'done',
                                note: checkInNoteByPact[pact.id] || undefined,
                                energy: checkInEnergyByPact[pact.id] ?? 'fueled',
                              });
                              setCheckInNoteByPact((p) => ({ ...p, [pact.id]: '' }));
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                              todayEntry?.status === 'done'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200'
                            }`}
                          >
                            <Check size={13} />
                            <span>
                              {todayEntry?.status === 'done' ? 'Done Today' : 'Log Done'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              await checkInPact(pact.id, {
                                date: todayKey,
                                status: 'skipped-data',
                                note: checkInNoteByPact[pact.id] || undefined,
                                energy: checkInEnergyByPact[pact.id] ?? 'neutral',
                              });
                              setCheckInNoteByPact((p) => ({ ...p, [pact.id]: '' }));
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                              todayEntry?.status === 'skipped-data'
                                ? 'bg-slate-200 text-slate-950'
                                : 'bg-[#161F30] hover:bg-[#1E2A40] border border-white/[0.1] text-slate-300'
                            }`}
                          >
                            <Eye size={13} />
                            <span>Skip (Data)</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setResistanceModal({
                                pact,
                                title: pact.statement,
                              })
                            }
                            title="Run Head / Heart / Hand resistance check"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-xs text-amber-200"
                          >
                            <ShieldAlert size={12} />
                            <span>Triple-Check</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSchedulePact(pact)}
                            title="Schedule block on Calendar"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200"
                          >
                            <CalendarPlus size={12} className="text-blue-400" />
                            <span>Calendar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onCreatePactTask(pact)}
                            title="Create linked Task"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs text-slate-200"
                          >
                            <CheckSquare size={12} className="text-emerald-400" />
                            <span>Task</span>
                          </button>

                          {pact.status === 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                updatePact(pact.id, {
                                  status: 'paused',
                                  growthDecision: 'pause',
                                })
                              }
                              title="Pause experiment intentionally"
                              className="p-1.5 rounded-md text-slate-400 hover:text-amber-200 hover:bg-white/[0.06]"
                            >
                              <PauseCircle size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FIELD NOTES & COGNITIVE SCRIPTS */}
      {activeTab === 'anthropology' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Self-Anthropology Field Notes */}
          <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Self-Anthropology Field Notes
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Notice what sparks curiosity, lifts your energy, or quietly drains you — without judging it.
              </p>
            </div>

            <form onSubmit={handleAddFieldNote} className="space-y-2.5">
              <textarea
                rows={2}
                maxLength={800}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="What caught my attention today? What energized or drained me?"
                className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500 resize-none focus:outline-none focus:border-cyan-400"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Note type"
                    value={noteType}
                    onChange={(e) => setNoteType(e.target.value as FieldNoteType)}
                    className="h-8 px-2 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-200"
                  >
                    <option value="curiosity">Curiosity Spark</option>
                    <option value="energy">Energy Shift</option>
                    <option value="mood">Mood Observation</option>
                    <option value="insight">Insight</option>
                  </select>

                  <select
                    aria-label="Energy impact"
                    value={noteEnergy}
                    onChange={(e) => setNoteEnergy(e.target.value as EnergyImpact)}
                    className="h-8 px-2 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-200"
                  >
                    <option value="fueled">Fueled</option>
                    <option value="neutral">Neutral</option>
                    <option value="drained">Drained</option>
                  </select>

                  {pacts.length > 0 && (
                    <select
                      aria-label="Link to pact"
                      value={notePactId}
                      onChange={(e) => setNotePactId(e.target.value)}
                      className="h-8 px-2 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-200 max-w-[160px]"
                    >
                      <option value="">General life</option>
                      {pacts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.action.slice(0, 36)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="submit"
                  className="h-8 px-3 rounded-md bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white"
                >
                  Log Note
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {fieldNotes.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No field notes yet. Observe one tiny moment of curiosity or energy today.
                </p>
              ) : (
                fieldNotes.map((note) => (
                  <div
                    key={note.id}
                    className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.07] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-400">
                      <span>
                        {note.date} {note.time} · {note.noteType} ·{' '}
                        <span
                          className={
                            note.energyImpact === 'fueled'
                              ? 'text-emerald-300'
                              : note.energyImpact === 'drained'
                                ? 'text-rose-300'
                                : 'text-slate-300'
                          }
                        >
                          {note.energyImpact}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPactModal({
                              mode: 'create',
                              initialAction: `explore "${note.text.slice(0, 80)}"`,
                              initialPurposefulWhy: note.text,
                            })
                          }
                          className="text-emerald-400 hover:text-emerald-300 font-sans font-medium"
                        >
                          Turn into Pact
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFieldNote(note.id)}
                          aria-label="Delete field note"
                          className="text-slate-500 hover:text-rose-300"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-100 leading-relaxed">{note.text}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Cognitive Scripts Workshop */}
          <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Unlearning Cognitive Scripts
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Spot invisible rules — Sequel, Crowd-Pleaser, or Epic — and reframe them into playful experiments.
              </p>
            </div>

            <form onSubmit={handleAddScript} className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                {SCRIPT_META.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setScriptType(m.id)}
                    className={`p-2 rounded-lg border text-left transition-colors ${
                      scriptType === m.id
                        ? 'bg-sky-500/15 border-sky-400/50 text-sky-100'
                        : 'bg-[#0B101B] border-white/[0.08] text-slate-300 hover:border-white/[0.16]'
                    }`}
                  >
                    <p className="text-xs font-semibold truncate">{m.label.replace('The ', '')}</p>
                    <p className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{m.cue}</p>
                  </button>
                ))}
              </div>

              <input
                type="text"
                maxLength={500}
                value={oldBelief}
                onChange={(e) => setOldBelief(e.target.value)}
                placeholder="Old script: e.g. 'If I don't have a 5-year plan, I'm wasting time'"
                className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
              />
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={500}
                  value={curiosityReframe}
                  onChange={(e) => setCuriosityReframe(e.target.value)}
                  placeholder="Curiosity reframe: e.g. 'What if I run a 14-day test instead?'"
                  className="flex-1 h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white shrink-0"
                >
                  Save Script
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {cognitiveScripts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No scripts examined yet. Capture one belief holding you back.
                </p>
              ) : (
                cognitiveScripts.map((scr) => (
                  <div
                    key={scr.id}
                    className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.07] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-400">
                      <span className="uppercase text-sky-300">{scr.scriptType}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateCognitiveScript(scr.id, { unlearned: !scr.unlearned })
                          }
                          className={`font-sans font-medium ${
                            scr.unlearned ? 'text-emerald-300' : 'text-slate-400'
                          }`}
                        >
                          {scr.unlearned ? 'Unlearned ✓' : 'Mark Unlearned'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPactModal({
                              mode: 'create',
                              initialAction: scr.curiosityReframe || scr.oldBelief,
                              initialHypothesis: `Testing an alternative to: ${scr.oldBelief}`,
                              initialLinkedScriptId: scr.id,
                            })
                          }
                          className="font-sans font-medium text-emerald-400 hover:text-emerald-300"
                        >
                          Launch Pact
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCognitiveScript(scr.id)}
                          aria-label="Delete script"
                          className="text-slate-500 hover:text-rose-300"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-400 line-through">{scr.oldBelief}</p>
                    {scr.curiosityReframe && (
                      <p className="text-xs text-slate-100">
                        <Sparkles size={11} className="inline mr-1 text-sky-400" />
                        {scr.curiosityReframe}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: PLUS-MINUS-NEXT & OBSIDIAN MARKDOWN EXPORT */}
      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* REACT: Plus-Minus-Next Review Builder */}
          <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 space-y-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                REACT · Plus-Minus-Next Review
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Turn raw experiment data into reflection (+) (-) (-&gt;) and a shareable Learn in Public note.
              </p>
            </div>

            <form onSubmit={handleSaveReview} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  maxLength={140}
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Review title..."
                  className="h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100"
                />
                <select
                  aria-label="Review pact"
                  value={reviewPactId}
                  onChange={(e) => setReviewPactId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-200"
                >
                  <option value="">General Lab Cycle</option>
                  {pacts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.statement.slice(0, 50)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-emerald-300 mb-1">
                    + Plus (Worked)
                  </label>
                  <textarea
                    rows={3}
                    value={plusText}
                    onChange={(e) => setPlusText(e.target.value)}
                    placeholder="One point per line..."
                    className="w-full p-2 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-rose-300 mb-1">
                    - Minus (Friction)
                  </label>
                  <textarea
                    rows={3}
                    value={minusText}
                    onChange={(e) => setMinusText(e.target.value)}
                    placeholder="One point per line..."
                    className="w-full p-2 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-violet-300 mb-1">
                    -&gt; Next (Test next)
                  </label>
                  <textarea
                    rows={3}
                    value={nextText}
                    onChange={(e) => setNextText(e.target.value)}
                    placeholder="One idea per line..."
                    className="w-full p-2 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 resize-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-300 mb-1">
                  IMPACT · Learn in Public Takeaway (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={2500}
                  value={learnInPublicText}
                  onChange={(e) => setLearnInPublicText(e.target.value)}
                  placeholder="Share one honest lesson you discovered while running this experiment..."
                  className="w-full p-2.5 rounded-lg bg-[#0B101B] border border-white/[0.1] text-xs text-slate-100 resize-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
              >
                <RefreshCw size={13} />
                <span>Save Plus-Minus-Next</span>
              </button>
            </form>

            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1 pt-2 border-t border-white/[0.06]">
              {plusMinusNext.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.07] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      {rev.title}{' '}
                      <span className="font-mono-tabular text-[11px] text-slate-500 font-normal">
                        · {rev.date}
                      </span>
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      {rev.next[0] && (
                        <button
                          type="button"
                          onClick={() =>
                            setPactModal({
                              mode: 'create',
                              initialAction: rev.next[0],
                              initialPurposefulWhy: `Next step from ${rev.title}`,
                            })
                          }
                          className="text-emerald-400 hover:text-emerald-300 font-medium"
                        >
                          Spawn Pact from -&gt;
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deletePlusMinusNext(rev.id)}
                        aria-label="Delete review"
                        className="text-slate-500 hover:text-rose-300"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <p className="text-emerald-300 font-medium">+</p>
                      {rev.plus.map((x, idx) => (
                        <p key={idx} className="text-slate-300 truncate">
                          • {x}
                        </p>
                      ))}
                    </div>
                    <div>
                      <p className="text-rose-300 font-medium">-</p>
                      {rev.minus.map((x, idx) => (
                        <p key={idx} className="text-slate-300 truncate">
                          • {x}
                        </p>
                      ))}
                    </div>
                    <div>
                      <p className="text-violet-300 font-medium">-&gt;</p>
                      {rev.next.map((x, idx) => (
                        <p key={idx} className="text-slate-300 truncate">
                          • {x}
                        </p>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* IMPACT: Learn in Public & Obsidian Markdown Export */}
          <section className="rounded-xl bg-[#0F1624] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  IMPACT · Obsidian Markdown Export
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Export Pacts, Field Notes, and Plus-Minus-Next reflections as clean `.md` notes.
                </p>
              </div>
              <BookOpen size={16} className="text-violet-400 shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Include Pact
                </label>
                <select
                  value={exportPactId}
                  onChange={(e) => setExportPactId(e.target.value)}
                  className="w-full h-8 px-2 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-200"
                >
                  <option value="">Latest Pact</option>
                  {pacts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.statement.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Include Review
                </label>
                <select
                  value={exportReviewId}
                  onChange={(e) => setExportReviewId(e.target.value)}
                  className="w-full h-8 px-2 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-200"
                >
                  <option value="">Latest Plus-Minus-Next</option>
                  {plusMinusNext.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.date})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Note File Name
                </label>
                <input
                  type="text"
                  value={exportFileName}
                  onChange={(e) => setExportFileName(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-md bg-[#0B101B] border border-white/[0.08] text-xs text-slate-100"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Obsidian Folder Path
                </label>
                <input
                  type="text"
                  value={exportFolderPath}
                  onChange={(e) => setExportFolderPath(e.target.value)}
                  placeholder="C:\Users\...\Obsidian\...\Tiny Experiments"
                  className="w-full h-8 px-2.5 rounded-md bg-[#0B101B] border border-white/[0.08] font-mono-tabular text-xs text-slate-100"
                />
              </div>
            </div>

            <pre className="h-[230px] overflow-auto p-3 rounded-lg bg-[#090D16] border border-white/[0.07] font-mono-tabular text-[11px] text-slate-300 whitespace-pre-wrap">
              {generatedMarkdown}
            </pre>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#161F30] hover:bg-[#1E2A40] border border-white/[0.1] text-xs font-medium text-slate-200"
                >
                  <Copy size={13} />
                  <span>{copiedNotice ? 'Copied!' : 'Copy Markdown'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadMarkdownFile(exportFileName, generatedMarkdown)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#161F30] hover:bg-[#1E2A40] border border-white/[0.1] text-xs font-medium text-slate-200"
                >
                  <Download size={13} />
                  <span>Download .md</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleWriteToObsidian}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
              >
                <FolderOutput size={13} />
                <span>Save to Obsidian Folder</span>
              </button>
            </div>
          </section>
        </div>
      )}

      <PactModal state={pactModal} onClose={() => setPactModal(null)} />
      <ResistanceModal
        state={resistanceModal}
        onClose={() => setResistanceModal(null)}
      />
    </div>
  );
}
