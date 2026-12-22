import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckSquare,
  Compass,
  Disc3,
  Headphones,
  Kanban,
  LayoutGrid,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { MusicLibraryState } from '../../shared/types/index.ts';
import { getMusicRatingColorClass } from '../../modules/music/musicRating.ts';
import {
  computeGeneralRewindStats,
  computeMusicRewindStats,
  getAvailableRewindYears,
  type RewindKind,
  type RewindYearSelection,
} from './rewindStats.ts';

interface RewindModalProps {
  open: boolean;
  kind: RewindKind;
  year: RewindYearSelection;
  onChangeKind: (kind: RewindKind) => void;
  onChangeYear: (year: RewindYearSelection) => void;
  onClose: () => void;
}

const GENERAL_SLIDE_LABELS = [
  'Overview',
  'Calendar',
  'Tasks',
  'Sprints',
  'Experiments',
  'Summary',
] as const;

const MUSIC_SLIDE_LABELS = [
  'Overview',
  'Top Albums',
  'Rating Scale',
  'Release Eras',
  'Artists & Stars',
  'Summary',
] as const;

function formatRewindRating(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function RewindModal({
  open,
  kind,
  year,
  onChangeKind,
  onChangeYear,
  onClose,
}: RewindModalProps) {
  const {
    events,
    categories,
    tasks,
    sprints,
    pacts,
    fieldNotes,
    cognitiveScripts,
    resistanceLogs,
    plusMinusNext,
    ensureExperimentsLoaded,
  } = useCalendar();

  const [slideIndex, setSlideIndex] = useState(0);
  const [musicLibrary, setMusicLibrary] = useState<MusicLibraryState | null>(null);
  const [musicLoading, setMusicLoading] = useState(false);

  const slideLabels =
    kind === 'music' ? MUSIC_SLIDE_LABELS : GENERAL_SLIDE_LABELS;
  const totalSlides = slideLabels.length;
  const isSummarySlide = slideIndex === totalSlides - 1;

  useEffect(() => {
    if (!open) return;
    setSlideIndex(0);
    void ensureExperimentsLoaded();
  }, [open, kind, year, ensureExperimentsLoaded]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setMusicLoading(true);
    fetch('/api/music')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MusicLibraryState | null) => {
        if (!cancelled && data && Array.isArray(data.albums)) {
          setMusicLibrary(data);
        }
      })
      .catch(() => {
        // Music vault optional if not configured
      })
      .finally(() => {
        if (!cancelled) setMusicLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isFormElement =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isFormElement) return;

      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIndex((prev) => Math.max(0, prev - 1));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, totalSlides]);

  const availableYears = useMemo(
    () =>
      getAvailableRewindYears({
        events,
        tasks,
        sprints,
        pacts,
        fieldNotes,
        plusMinusNext,
        musicLibrary,
      }),
    [events, tasks, sprints, pacts, fieldNotes, plusMinusNext, musicLibrary]
  );

  const generalStats = useMemo(
    () =>
      computeGeneralRewindStats({
        year,
        events,
        categories,
        tasks,
        sprints,
        pacts,
        fieldNotes,
        cognitiveScripts,
        resistanceLogs,
        plusMinusNext,
        musicLibrary,
      }),
    [
      year,
      events,
      categories,
      tasks,
      sprints,
      pacts,
      fieldNotes,
      cognitiveScripts,
      resistanceLogs,
      plusMinusNext,
      musicLibrary,
    ]
  );

  const musicStats = useMemo(
    () => computeMusicRewindStats({ year, musicLibrary }),
    [year, musicLibrary]
  );

  if (!open) return null;

  const yearLabel = year === 'all' ? 'All Time' : String(year);

  const maxMonthlyEvents = Math.max(
    1,
    ...generalStats.calendar.monthly.map((m) => m.events)
  );
  const maxDecadeCount = Math.max(
    1,
    ...musicStats.releaseInsights.decades.map((d) => d.count)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={kind === 'music' ? 'Music Rewind' : 'Tempo Rewind'}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0D1320] border border-white/[0.12] shadow-2xl overflow-hidden">
        {/* Progress Segments + Header Controls */}
        <div className="shrink-0 px-5 pt-4 pb-3 border-b border-white/[0.08] bg-[#0B101B] space-y-3">
          {/* Clickable story progress bar */}
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${totalSlides}, minmax(0, 1fr))` }}
            role="tablist"
            aria-label="Rewind story slides"
          >
            {slideLabels.map((label, idx) => {
              const passed = idx < slideIndex;
              const active = idx === slideIndex;
              return (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Slide ${idx + 1}: ${label}`}
                  onClick={() => setSlideIndex(idx)}
                  className="group py-1 text-left focus-visible:outline-none"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-colors ${
                      active
                        ? 'bg-blue-400'
                        : passed
                          ? 'bg-blue-500/55 group-hover:bg-blue-400/80'
                          : 'bg-white/[0.12] group-hover:bg-white/[0.24]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{kind === 'music' ? 'Music Vault' : 'Everything in Tempo'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{yearLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {slideIndex + 1} / {totalSlides}
                </span>
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight text-white">
                {kind === 'music'
                  ? `Music Rewind ${yearLabel}`
                  : `Tempo Rewind ${yearLabel}`}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center p-0.5 rounded-lg bg-[#090D16] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => onChangeKind('general')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    kind === 'general'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  All Activity
                </button>
                <button
                  type="button"
                  onClick={() => onChangeKind('music')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    kind === 'music'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  Music Only
                </button>
              </div>

              <select
                aria-label="Select Rewind year"
                value={String(year)}
                onChange={(e) => {
                  const raw = e.target.value;
                  onChangeYear(raw === 'all' ? 'all' : Number(raw));
                }}
                className="h-8 px-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
                <option value="all">All Time</option>
              </select>

              {!isSummarySlide && (
                <button
                  type="button"
                  onClick={() => setSlideIndex(totalSlides - 1)}
                  className="h-8 px-2.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  Jump to Summary
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Rewind"
                className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Story Stage / Summary Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-8 py-6">
          {kind === 'general' ? (
            <div key={`general-${year}-${slideIndex}`} className="tempo-rewind-slide-in space-y-6">
              {!generalStats.hasAnyData && slideIndex === 0 ? (
                <div className="py-12 text-center max-w-md mx-auto space-y-3">
                  <p className="font-display text-xl font-bold text-white">
                    Nothing logged for {yearLabel} yet
                  </p>
                  <p className="text-sm text-slate-400">
                    Schedule events, complete tasks, run sprints, or check in on Tiny Experiments to populate your {yearLabel} Rewind.
                  </p>
                  {year !== 'all' && (
                    <button
                      type="button"
                      onClick={() => onChangeYear('all')}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
                    >
                      View All Time Instead
                    </button>
                  )}
                </div>
              ) : slideIndex === 0 ? (
                /* General Slide 1: Year Overview */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      01. Year at a Glance · {yearLabel}
                    </p>
                    <h3 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {generalStats.calendar.totalTimedHours} hours scheduled and{' '}
                      {generalStats.tasks.completedTotal} tasks completed.
                    </h3>
                    <p className="text-sm text-slate-400">
                      Combined across Working Mode and Hobby Mode in Tempo.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Calendar Events</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {generalStats.calendar.totalEvents}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.calendar.totalTimedHours}h timed
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Tasks Completed</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {generalStats.tasks.completedTotal}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.tasks.workCompleted} Work ·{' '}
                        {generalStats.tasks.hobbyCompleted} Hobby
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Sprints Finished</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {generalStats.sprints.completedSprints}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.sprints.sprintPointsDelivered} pts delivered
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Experiment Check-ins</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {generalStats.experiments.totalCheckIns}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.experiments.fieldNotesCount} field notes
                      </p>
                    </div>
                  </div>
                </div>
              ) : slideIndex === 1 ? (
                /* General Slide 2: Calendar & Rhythm */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      02. Calendar &amp; Time Rhythm
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {generalStats.calendar.busiestMonth &&
                      generalStats.calendar.busiestMonth.events > 0
                        ? `${generalStats.calendar.busiestMonth.fullLabel} was your busiest month with ${generalStats.calendar.busiestMonth.events} events.`
                        : 'No calendar events recorded in this period.'}
                    </h3>
                    <p className="text-sm text-slate-400">
                      {generalStats.calendar.busiestWeekday
                        ? `Peak day of the week: ${generalStats.calendar.busiestWeekday.label} (${generalStats.calendar.busiestWeekday.count} occurrences).`
                        : 'Add timed or all-day blocks to reveal your weekly rhythm.'}
                    </p>
                  </div>

                  {/* 12-Month Rhythm Bars */}
                  <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08] space-y-4">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Monthly Event Volume</span>
                      <span className="font-mono-tabular">
                        {generalStats.calendar.timedEvents} timed ·{' '}
                        {generalStats.calendar.allDayEvents} all-day
                      </span>
                    </div>
                    <div className="grid grid-cols-12 gap-2 items-end h-36 pt-2">
                      {generalStats.calendar.monthly.map((m) => {
                        const pct =
                          m.events > 0
                            ? Math.max(10, Math.round((m.events / maxMonthlyEvents) * 100))
                            : 4;
                        const isPeak =
                          generalStats.calendar.busiestMonth?.monthIndex ===
                            m.monthIndex && m.events > 0;
                        return (
                          <div
                            key={m.monthIndex}
                            className="flex flex-col items-center justify-end h-full gap-1.5"
                            title={`${m.fullLabel}: ${m.events} events (${m.hours}h)`}
                          >
                            <span className="font-mono-tabular text-[11px] text-slate-400">
                              {m.events > 0 ? m.events : ''}
                            </span>
                            <div className="w-full flex-1 flex items-end">
                              <div
                                className={`w-full rounded-t-md transition-colors ${
                                  isPeak
                                    ? 'bg-blue-400'
                                    : m.events > 0
                                      ? 'bg-blue-600/60'
                                      : 'bg-white/[0.06]'
                                }`}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono-tabular text-[11px] text-slate-400">
                              {m.shortLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {generalStats.calendar.topCategories.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {generalStats.calendar.topCategories.map((cat) => (
                        <div
                          key={cat.id}
                          className="p-3.5 rounded-xl bg-[#111827] border border-white/[0.08]"
                        >
                          <p className="text-xs text-slate-400 truncate">{cat.name}</p>
                          <p className="mt-1 font-mono-tabular text-lg font-semibold text-white">
                            {cat.count} blocks
                          </p>
                          <p className="font-mono-tabular text-xs text-slate-400">
                            {cat.hours}h scheduled
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : slideIndex === 2 ? (
                /* General Slide 3: Tasks & Work/Hobby Balance */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      03. Tasks &amp; Work / Hobby Balance
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {generalStats.tasks.completedTotal} tasks finished at a{' '}
                      {generalStats.tasks.completionRate}% completion rate.
                    </h3>
                    <p className="text-sm text-slate-400">
                      {generalStats.tasks.estimatedHoursCompleted > 0
                        ? `${generalStats.tasks.estimatedHoursCompleted} estimated hours cleared across completed items.`
                        : 'Breakdown of completed items across Working Mode and Hobby Mode.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2">
                      <p className="text-xs text-slate-400">Working Mode Tasks</p>
                      <p className="font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.tasks.workCompleted}
                        <span className="text-sm font-normal text-slate-400 ml-1.5">
                          / {generalStats.tasks.workTotal} total
                        </span>
                      </p>
                      <p className="text-xs text-slate-400">
                        Top category: {generalStats.tasks.topCategoryName ?? '—'}
                      </p>
                    </div>

                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2">
                      <p className="text-xs text-slate-400">Hobby Mode Tasks</p>
                      <p className="font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.tasks.hobbyCompleted}
                        <span className="text-sm font-normal text-slate-400 ml-1.5">
                          / {generalStats.tasks.hobbyTotal} total
                        </span>
                      </p>
                      <p className="text-xs text-slate-400">
                        {generalStats.tasks.storyPointsCompleted} story points completed overall
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                    <p className="text-xs text-slate-400 mb-3">
                      Completed Tasks by Priority
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
                      <div>
                        <p className="text-xs text-rose-300">Urgent</p>
                        <p className="text-xl font-semibold text-white">
                          {generalStats.tasks.priorityCompleted.urgent}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-amber-300">High</p>
                        <p className="text-xl font-semibold text-white">
                          {generalStats.tasks.priorityCompleted.high}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-sky-300">Medium</p>
                        <p className="text-xl font-semibold text-white">
                          {generalStats.tasks.priorityCompleted.medium}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Low</p>
                        <p className="text-xl font-semibold text-white">
                          {generalStats.tasks.priorityCompleted.low}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : slideIndex === 3 ? (
                /* General Slide 4: Sprints & Execution */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      04. Sprints &amp; Execution
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {generalStats.sprints.totalSprints > 0
                        ? `${generalStats.sprints.sprintPointsDelivered} story points delivered across ${generalStats.sprints.totalSprints} sprints.`
                        : 'No sprint cycles recorded in this period.'}
                    </h3>
                    <p className="text-sm text-slate-400">
                      {generalStats.sprints.topSprint
                        ? `Top sprint: ${generalStats.sprints.topSprint.name} (${generalStats.sprints.topSprint.points} pts · ${generalStats.sprints.topSprint.tasksCompleted} tasks).`
                        : 'Plan and complete sprints in Working Mode to track cycle velocity.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Completed Sprints</p>
                      <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.sprints.completedSprints}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.sprints.activeSprints} active now
                      </p>
                    </div>
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Sprint Tasks Finished</p>
                      <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.sprints.sprintTasksCompleted}
                      </p>
                    </div>
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Story Points Shipped</p>
                      <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.sprints.sprintPointsDelivered}
                      </p>
                    </div>
                  </div>
                </div>
              ) : slideIndex === 4 ? (
                /* General Slide 5: Tiny Experiments & City Growth */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-emerald-300">
                      05. Tiny Experiments &amp; City Growth
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      Tiny City reached {generalStats.experiments.cityEra} ({generalStats.experiments.cityState}/100).
                    </h3>
                    <p className="text-sm text-slate-400">
                      {generalStats.experiments.pactsCount} experiments explored with{' '}
                      {generalStats.experiments.doneCheckIns} Done and{' '}
                      {generalStats.experiments.skippedDataCheckIns} Skip (Data) check-ins.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Curiosity Check-ins</p>
                      <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.experiments.totalCheckIns}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.experiments.completedOrPivotedPacts} concluded pacts
                      </p>
                    </div>
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Field Notes Energy</p>
                      <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.experiments.fieldNotesCount}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {generalStats.experiments.energyBalance.fueled} Fueled ·{' '}
                        {generalStats.experiments.energyBalance.neutral} Neutral ·{' '}
                        {generalStats.experiments.energyBalance.drained} Drained
                      </p>
                    </div>
                    <div className="p-5 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Plus-Minus-Next Reviews</p>
                      <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
                        {generalStats.experiments.reviewsCount}
                      </p>
                      <p className="mt-1 text-xs text-emerald-300">
                        Era: {generalStats.experiments.cityEra}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* General Final Summary Page */
                <div className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-blue-300">
                        Final Summary · {yearLabel}
                      </p>
                      <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                        Your Complete Tempo Rewind
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSlideIndex(0)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
                    >
                      <RotateCcw size={13} />
                      <span>Replay Story</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Calendar size={14} className="text-blue-400" />
                        <span>Calendar</span>
                      </div>
                      <p className="font-mono-tabular text-xl font-bold text-white">
                        {generalStats.calendar.totalEvents} events ·{' '}
                        {generalStats.calendar.totalTimedHours}h
                      </p>
                      <p className="text-xs text-slate-400">
                        Peak month:{' '}
                        {generalStats.calendar.busiestMonth &&
                        generalStats.calendar.busiestMonth.events > 0
                          ? `${generalStats.calendar.busiestMonth.fullLabel} (${generalStats.calendar.busiestMonth.events})`
                          : '—'}{' '}
                        · Peak day: {generalStats.calendar.busiestWeekday?.label ?? '—'}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <CheckSquare size={14} className="text-blue-400" />
                        <span>Tasks (Work + Hobby)</span>
                      </div>
                      <p className="font-mono-tabular text-xl font-bold text-white">
                        {generalStats.tasks.completedTotal} done (
                        {generalStats.tasks.completionRate}%)
                      </p>
                      <p className="font-mono-tabular text-xs text-slate-400">
                        {generalStats.tasks.workCompleted} Work ·{' '}
                        {generalStats.tasks.hobbyCompleted} Hobby ·{' '}
                        {generalStats.tasks.estimatedHoursCompleted}h estimated
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Kanban size={14} className="text-blue-400" />
                        <span>Sprints</span>
                      </div>
                      <p className="font-mono-tabular text-xl font-bold text-white">
                        {generalStats.sprints.completedSprints} completed ·{' '}
                        {generalStats.sprints.sprintPointsDelivered} pts
                      </p>
                      <p className="text-xs text-slate-400">
                        Top sprint: {generalStats.sprints.topSprint?.name ?? '—'}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Compass size={14} className="text-emerald-400" />
                        <span>Tiny Experiments</span>
                      </div>
                      <p className="font-mono-tabular text-xl font-bold text-white">
                        {generalStats.experiments.totalCheckIns} check-ins ·{' '}
                        {generalStats.experiments.cityState}/100 City
                      </p>
                      <p className="text-xs text-slate-400">
                        Era: {generalStats.experiments.cityEra} ·{' '}
                        {generalStats.experiments.fieldNotesCount} field notes
                      </p>
                    </div>
                  </div>

                  {/* Bridge Card into Dedicated Music Rewind */}
                  <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Headphones size={14} className="text-blue-400" />
                        <span>Music Vault Snapshot ({yearLabel})</span>
                      </div>
                      <p className="font-mono-tabular text-xs text-slate-400">
                        {musicLoading
                          ? 'Loading Music Vault stats...'
                          : `${generalStats.musicSnapshot.albumsInYear} albums logged in ${yearLabel} · ${generalStats.musicSnapshot.ratedCount} rated · ${generalStats.musicSnapshot.starredTracksCount} ★ tracks`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeKind('music')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Disc3 size={14} />
                      <span>Open Music Rewind</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* MUSIC-ONLY REWIND */
            <div key={`music-${year}-${slideIndex}`} className="tempo-rewind-slide-in space-y-6">
              {musicLoading && !musicLibrary ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  Loading Music Vault...
                </div>
              ) : !musicStats.hasAnyData && slideIndex === 0 ? (
                <div className="py-12 text-center max-w-md mx-auto space-y-3">
                  <Disc3 size={28} className="mx-auto text-slate-500" />
                  <p className="font-display text-xl font-bold text-white">
                    {musicStats.vaultExists
                      ? `No albums logged or updated in ${yearLabel}`
                      : 'Music Vault folder not found'}
                  </p>
                  <p className="text-sm text-slate-400">
                    {musicStats.vaultExists && musicStats.totalVaultAlbums > 0
                      ? `Your vault has ${musicStats.totalVaultAlbums} total albums (${musicStats.untimestampedAlbumsCount} index-only without file dates). Switch to All Time to review the full vault.`
                      : 'Configure your Obsidian Music folder in the Music tab to generate Music Rewind.'}
                  </p>
                  {year !== 'all' && musicStats.totalVaultAlbums > 0 && (
                    <button
                      type="button"
                      onClick={() => onChangeYear('all')}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
                    >
                      View All Time Vault ({musicStats.totalVaultAlbums} albums)
                    </button>
                  )}
                </div>
              ) : slideIndex === 0 ? (
                /* Music Slide 1: Overview */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      01. Music Vault Overview · {yearLabel}
                    </p>
                    <h3 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {musicStats.overview.albumsLoggedCount} albums logged across{' '}
                      {musicStats.overview.artistsInYearCount} artists.
                    </h3>
                    <p className="text-sm text-slate-400">
                      Grouped by the year album notes were logged or updated, paired with release-year history.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Albums Logged</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {musicStats.overview.albumsLoggedCount}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {musicStats.overview.ratedCount} rated
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Average Rating</p>
                      <p
                        className={`mt-2 font-mono-tabular text-2xl font-bold ${
                          musicStats.overview.averageRating !== null
                            ? getMusicRatingColorClass(musicStats.overview.averageRating)
                            : 'text-slate-400'
                        }`}
                      >
                        {musicStats.overview.averageRating !== null
                          ? `${formatRewindRating(musicStats.overview.averageRating)}/10`
                          : '—'}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {musicStats.overview.coversCount} with cover art
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Liked Songs</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {musicStats.overview.likedTracksCount}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-amber-300">
                        {musicStats.overview.starredTracksCount}★ starred
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08]">
                      <p className="text-xs text-slate-400">Vault Artists</p>
                      <p className="mt-2 font-mono-tabular text-2xl font-bold text-white">
                        {musicStats.overview.listenedArtistsTotal}
                      </p>
                      <p className="mt-1 font-mono-tabular text-xs text-slate-400">
                        {musicStats.overview.toListenArtistsTotal} To Listen
                      </p>
                    </div>
                  </div>
                </div>
              ) : slideIndex === 1 ? (
                /* Music Slide 2: Top Rated Albums */
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-blue-300">
                      02. Highest-Rated Standouts
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      {musicStats.topAlbums.length > 0
                        ? `Top ${musicStats.topAlbums.length} albums from ${yearLabel}`
                        : 'No rated albums in this period'}
                    </h3>
                  </div>

                  {musicStats.topAlbums.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      Log and rate albums in the Music tab to showcase your top picks here.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {musicStats.topAlbums.map((alb, idx) => (
                        <div
                          key={alb.id}
                          className="p-3.5 rounded-xl bg-[#111827] border border-white/[0.08] flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono-tabular text-xs text-slate-500 w-5 shrink-0">
                              #{idx + 1}
                            </span>
                            {alb.coverUrl ? (
                              <img
                                src={alb.coverUrl}
                                alt={`${alb.title} cover`}
                                className="w-12 h-12 rounded-lg object-cover border border-white/[0.12] shrink-0 bg-[#090D16]"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-600 shrink-0">
                                <Disc3 size={18} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-white truncate">
                                {alb.title}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                {alb.artistName}
                                {alb.releaseDate ? ` · ${alb.releaseDate}` : ''}
                              </p>
                              <p className="font-mono-tabular text-[11px] text-slate-400 mt-0.5">
                                {alb.likedCount} liked
                                {alb.starredCount > 0 ? ` · ${alb.starredCount}★` : ''}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`font-mono-tabular text-sm font-bold shrink-0 ${alb.ratingColorClass}`}
                          >
                            {alb.rating !== undefined
                              ? `${formatRewindRating(alb.rating)}/10`
                              : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : slideIndex === 2 ? (
                /* Music Slide 3: Rating Personality & Color Tiers */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      03. Rating Distribution
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {musicStats.overview.averageRating !== null
                        ? `Your average album score was ${formatRewindRating(
                            musicStats.overview.averageRating
                          )}/10 across ${musicStats.overview.ratedCount} rated albums.`
                        : 'No album ratings recorded for this period.'}
                    </h3>
                    <p className="text-sm text-slate-400">
                      Grouped across your green, blue, orange, and red score tiers.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {musicStats.ratingTiers.map((tier) => (
                      <div
                        key={tier.id}
                        className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`font-semibold ${tier.colorClass}`}>
                              {tier.label}
                            </span>
                            <span className="text-slate-500">·</span>
                            <span className="font-mono-tabular text-slate-400">
                              {tier.rangeLabel}
                            </span>
                          </div>
                          <span className={`font-mono-tabular font-semibold ${tier.colorClass}`}>
                            {tier.count} albums ({tier.percentage}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#090D16] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${tier.barClass}`}
                            style={{ width: `${tier.count > 0 ? Math.max(4, tier.percentage) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : slideIndex === 3 ? (
                /* Music Slide 4: Release-Year Insights & Eras */
                <div className="space-y-6">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs font-medium text-blue-300">
                      04. Release-Year Insights
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
                      {musicStats.releaseInsights.topDecade
                        ? `Your most-explored release era was the ${musicStats.releaseInsights.topDecade.label} (${musicStats.releaseInsights.topDecade.count} albums).`
                        : 'Add album release dates to unlock era insights.'}
                    </h3>
                    <p className="text-sm text-slate-400">
                      {musicStats.releaseInsights.averageReleaseYear
                        ? `Average release year: ${musicStats.releaseInsights.averageReleaseYear} across ${musicStats.releaseInsights.datedCount} dated albums.`
                        : 'Supports DD/MM/YYYY, MM/YYYY, or YYYY album release dates.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-1">
                      <p className="text-xs text-slate-400">Oldest Release Explored</p>
                      <p className="font-mono-tabular text-2xl font-bold text-white">
                        {musicStats.releaseInsights.oldestRelease?.year ?? '—'}
                      </p>
                      <p className="text-xs text-slate-300 truncate">
                        {musicStats.releaseInsights.oldestRelease
                          ? `${musicStats.releaseInsights.oldestRelease.title} · ${musicStats.releaseInsights.oldestRelease.artistName}`
                          : 'No release dates recorded'}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-1">
                      <p className="text-xs text-slate-400">Newest Release Explored</p>
                      <p className="font-mono-tabular text-2xl font-bold text-white">
                        {musicStats.releaseInsights.newestRelease?.year ?? '—'}
                      </p>
                      <p className="text-xs text-slate-300 truncate">
                        {musicStats.releaseInsights.newestRelease
                          ? `${musicStats.releaseInsights.newestRelease.title} · ${musicStats.releaseInsights.newestRelease.artistName}`
                          : 'No release dates recorded'}
                      </p>
                    </div>
                  </div>

                  {musicStats.releaseInsights.decades.length > 0 && (
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-3">
                      <p className="text-xs text-slate-400">Release Decades Explored</p>
                      <div className="space-y-2.5">
                        {musicStats.releaseInsights.decades.map((d) => {
                          const pct = Math.max(
                            8,
                            Math.round((d.count / maxDecadeCount) * 100)
                          );
                          return (
                            <div
                              key={d.decade}
                              className="grid grid-cols-[64px_1fr_56px] items-center gap-3 text-xs"
                            >
                              <span className="font-mono-tabular font-semibold text-slate-200">
                                {d.label}
                              </span>
                              <div className="h-2 rounded-full bg-[#090D16] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-blue-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="font-mono-tabular text-right text-slate-400">
                                {d.count}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : slideIndex === 4 ? (
                /* Music Slide 5: Top Artists & Starred Tracks */
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-blue-300">
                      05. Top Artists &amp; Starred Favorites
                    </p>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                      {musicStats.topArtists[0]
                        ? `${musicStats.topArtists[0].name} led your vault with ${musicStats.topArtists[0].albumsCount} ${
                            musicStats.topArtists[0].albumsCount === 1 ? 'album' : 'albums'
                          }.`
                        : 'Artists & Starred Tracks'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-3">
                      <p className="text-xs font-semibold text-slate-200">
                        Top Artists ({yearLabel})
                      </p>
                      {musicStats.topArtists.length === 0 ? (
                        <p className="text-xs text-slate-500">No artist links yet.</p>
                      ) : (
                        <ul className="divide-y divide-white/[0.06]">
                          {musicStats.topArtists.map((art, i) => (
                            <li
                              key={art.name}
                              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-mono-tabular text-slate-500 mr-2">
                                  {i + 1}.
                                </span>
                                <span className="font-medium text-slate-100">
                                  {art.name}
                                </span>
                                <span className="text-slate-400 ml-1.5 font-mono-tabular">
                                  · {art.albumsCount} albums
                                </span>
                              </div>
                              <span
                                className={`font-mono-tabular font-semibold shrink-0 ${
                                  art.averageRating !== null
                                    ? getMusicRatingColorClass(art.averageRating)
                                    : 'text-slate-500'
                                }`}
                              >
                                {art.averageRating !== null
                                  ? `${formatRewindRating(art.averageRating)}/10`
                                  : '—'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                        <Star size={13} className="text-amber-300" />
                        <span>Starred Tracks Spotlight</span>
                      </div>
                      {musicStats.starredHighlights.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Star your favorite songs inside albums to feature them here.
                        </p>
                      ) : (
                        <ul className="divide-y divide-white/[0.06]">
                          {musicStats.starredHighlights.map((track, i) => (
                            <li
                              key={`${track.albumTitle}-${track.trackTitle}-${i}`}
                              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-medium text-slate-100 truncate">
                                  {track.trackTitle}
                                </p>
                                <p className="text-[11px] text-slate-400 truncate">
                                  {track.albumTitle} · {track.artistName}
                                </p>
                              </div>
                              {track.albumRating !== undefined && (
                                <span
                                  className={`font-mono-tabular font-semibold shrink-0 ${getMusicRatingColorClass(
                                    track.albumRating
                                  )}`}
                                >
                                  {formatRewindRating(track.albumRating)}/10
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Music Final Summary Page */
                <div className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-blue-300">
                        Music Final Summary · {yearLabel}
                      </p>
                      <h3 className="font-display text-2xl font-bold tracking-tight text-white">
                        Your Music Vault Rewind
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSlideIndex(0)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
                    >
                      <RotateCcw size={13} />
                      <span>Replay Story</span>
                    </button>
                  </div>

                  {/* Cover Strip */}
                  {musicStats.topAlbums.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {musicStats.topAlbums.slice(0, 4).map((alb) => (
                        <div
                          key={alb.id}
                          className="p-3 rounded-xl bg-[#111827] border border-white/[0.08] space-y-2"
                        >
                          {alb.coverUrl ? (
                            <img
                              src={alb.coverUrl}
                              alt={`${alb.title} cover`}
                              className="w-full aspect-square rounded-lg object-cover border border-white/[0.1] bg-[#090D16]"
                            />
                          ) : (
                            <div className="w-full aspect-square rounded-lg border border-white/[0.08] bg-[#090D16] flex items-center justify-center text-slate-600">
                              <Disc3 size={28} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {alb.title}
                            </p>
                            <div className="flex items-center justify-between gap-2 text-[11px] mt-0.5">
                              <span className="text-slate-400 truncate">
                                {alb.artistName}
                              </span>
                              <span
                                className={`font-mono-tabular font-semibold shrink-0 ${alb.ratingColorClass}`}
                              >
                                {alb.rating !== undefined
                                  ? `${formatRewindRating(alb.rating)}/10`
                                  : '—'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-1.5">
                      <p className="text-xs text-slate-400">Listening Totals</p>
                      <p className="font-mono-tabular text-lg font-bold text-white">
                        {musicStats.overview.albumsLoggedCount} albums ·{' '}
                        <span
                          className={
                            musicStats.overview.averageRating !== null
                              ? getMusicRatingColorClass(
                                  musicStats.overview.averageRating
                                )
                              : 'text-slate-400'
                          }
                        >
                          {musicStats.overview.averageRating !== null
                            ? `${formatRewindRating(
                                musicStats.overview.averageRating
                              )}/10 avg`
                            : 'No ratings'}
                        </span>
                      </p>
                      <p className="font-mono-tabular text-xs text-slate-400">
                        {musicStats.overview.likedTracksCount} liked ·{' '}
                        {musicStats.overview.starredTracksCount}★ starred
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-1.5">
                      <p className="text-xs text-slate-400">Score Tier Breakdown</p>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono-tabular text-xs">
                        {musicStats.ratingTiers.map((t) => (
                          <span key={t.id} className={t.colorClass}>
                            {t.rangeLabel}: {t.count}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] space-y-1.5">
                      <p className="text-xs text-slate-400">Release-Year Insights</p>
                      <p className="font-mono-tabular text-lg font-bold text-white">
                        {musicStats.releaseInsights.topDecade
                          ? `${musicStats.releaseInsights.topDecade.label} top era`
                          : 'No release dates'}
                      </p>
                      <p className="font-mono-tabular text-xs text-slate-400">
                        {musicStats.releaseInsights.oldestRelease &&
                        musicStats.releaseInsights.newestRelease
                          ? `${musicStats.releaseInsights.oldestRelease.year} – ${musicStats.releaseInsights.newestRelease.year}`
                          : 'Log release dates on albums'}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#111827] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <LayoutGrid size={14} className="text-blue-400" />
                      <span>
                        Want to review Calendar, Tasks, Sprints, and Tiny Experiments too?
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeKind('general')}
                      className="px-3.5 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors"
                    >
                      Open Tempo Rewind (All)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Story Stepper */}
        <div className="shrink-0 px-5 py-3.5 border-t border-white/[0.08] bg-[#0B101B] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={slideIndex === 0}
            onClick={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] disabled:opacity-40 border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>

          <span className="font-mono-tabular text-xs text-slate-400 truncate">
            {slideLabels[slideIndex]}
          </span>

          {!isSummarySlide ? (
            <button
              type="button"
              onClick={() =>
                setSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1))
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
            >
              <span>
                {slideIndex === totalSlides - 2 ? 'View Summary' : 'Next'}
              </span>
              <ArrowRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
