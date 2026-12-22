import { Check, CheckSquare, Clock, Link2, MapPin, Repeat, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { EventDraftInput } from '../../context/CalendarContext.tsx';
import type {
  CalendarEvent,
  RecurrenceFrequency,
  TaskItem,
} from '../../shared/types/index.ts';
import { CATEGORY_COLORS } from '../../shared/utils/categoryColors.ts';
import {
  minutesToTimeInput,
  timeInputToMinutes,
} from '../../shared/utils/dateUtils.ts';
import { resolveOccurrenceTaskId } from '../../shared/utils/recurrence.ts';
import { isTaskInAppMode } from '../../shared/utils/taskMode.ts';

export interface EventModalState {
  mode: 'create' | 'edit';
  event?: CalendarEvent;
  occurrenceDate?: string;
  initialDate: string;
  initialStartMinutes: number;
  initialEndMinutes: number;
  initialIsAllDay?: boolean;
  initialTitle?: string;
  initialDescription?: string;
  initialLinkedPactId?: string;
  initialRecurrenceFrequency?: RecurrenceFrequency;
}

interface EventModalProps {
  state: EventModalState | null;
  onClose: () => void;
  onOpenLinkedTask?: (task: TaskItem) => void;
}

export function EventModal({
  state,
  onClose,
  onOpenLinkedTask,
}: EventModalProps) {
  const {
    appMode,
    categories,
    tasks,
    pacts,
    createEvent,
    updateEvent,
    deleteEvent,
    ensureEventOccurrenceTask,
    createTask,
    updateTask,
  } = useCalendar();

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [categoryId, setCategoryId] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');
  const [autoCreateOccurrenceTasks, setAutoCreateOccurrenceTasks] = useState(false);
  const [linkedPactId, setLinkedPactId] = useState<string>('');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('none');
  const [interval, setInterval] = useState(1);
  const [endMode, setEndMode] = useState<'never' | 'date' | 'count'>('never');
  const [endDate, setEndDate] = useState('');
  const [count, setCount] = useState(10);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [scopePrompt, setScopePrompt] = useState<'save' | 'delete' | null>(null);

  useEffect(() => {
    if (!state) return;
    setFormError(null);
    setScopePrompt(null);

    if (state.mode === 'edit' && state.event) {
      const ev = state.event;
      const targetOccDate = state.occurrenceDate || ev.date;
      setTitle(ev.title);
      setDate(targetOccDate);
      setIsAllDay(ev.isAllDay);
      setStartTime(minutesToTimeInput(ev.startMinutes));
      setEndTime(
        minutesToTimeInput(ev.endMinutes >= 1440 ? 1439 : ev.endMinutes)
      );
      setCategoryId(ev.categoryId);
      setLocation(ev.location || '');
      setDescription(ev.description || '');
      setLinkedTaskId(resolveOccurrenceTaskId(ev, targetOccDate) ?? '');
      setAutoCreateOccurrenceTasks(
        ev.recurrence.frequency !== 'none' &&
          ev.autoCreateOccurrenceTasks !== false &&
          Boolean(
            ev.autoCreateOccurrenceTasks ||
              ev.linkedTaskId ||
              (ev.occurrenceTaskIds && Object.keys(ev.occurrenceTaskIds).length > 0)
          )
      );
      setLinkedPactId(ev.linkedPactId || '');
      setFrequency(ev.recurrence.frequency);
      setInterval(ev.recurrence.interval || 1);
      if (ev.recurrence.endDate) {
        setEndMode('date');
        setEndDate(ev.recurrence.endDate);
      } else if (ev.recurrence.count) {
        setEndMode('count');
        setCount(ev.recurrence.count);
      } else {
        setEndMode('never');
        setEndDate('');
      }
    } else {
      setTitle(state.initialTitle ?? '');
      setDate(state.initialDate);
      setIsAllDay(Boolean(state.initialIsAllDay));
      setStartTime(minutesToTimeInput(state.initialStartMinutes));
      setEndTime(
        minutesToTimeInput(
          state.initialEndMinutes >= 1440 ? 1439 : state.initialEndMinutes
        )
      );
      setCategoryId(categories[0]?.id ?? 'cat-focus');
      setLocation('');
      setDescription(state.initialDescription ?? '');
      setLinkedTaskId('');
      setAutoCreateOccurrenceTasks(false);
      setLinkedPactId(state.initialLinkedPactId ?? '');
      setFrequency(state.initialRecurrenceFrequency ?? 'none');
      setInterval(1);
      setEndMode('never');
      setEndDate('');
      setCount(10);
    }
  }, [state, categories]);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, onClose]);

  const linkedTask = useMemo(
    () => tasks.find((t) => t.id === linkedTaskId),
    [tasks, linkedTaskId]
  );

  if (!state) return null;

  const isEditingRecurringMaster =
    state.mode === 'edit' &&
    Boolean(state.event && state.event.recurrence.frequency !== 'none');

  function buildDraft(overrideLinkedTaskId?: string | null): EventDraftInput | null {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Please enter an event title.');
      return null;
    }
    if (!date) {
      setFormError('Please choose a valid date.');
      return null;
    }

    const startMinutes = isAllDay ? 0 : timeInputToMinutes(startTime);
    const rawEnd = isAllDay ? 1440 : timeInputToMinutes(endTime);
    const endMinutes = rawEnd === 1439 && endTime === '23:59' ? 1440 : rawEnd;

    if (!isAllDay && endMinutes <= startMinutes) {
      setFormError('End time must be after start time.');
      return null;
    }

    const effectiveTaskId =
      overrideLinkedTaskId !== undefined
        ? overrideLinkedTaskId
        : linkedTaskId || null;

    return {
      title: cleanTitle,
      description: description.trim(),
      location: location.trim(),
      date,
      startMinutes,
      endMinutes,
      isAllDay,
      categoryId: categoryId || categories[0]?.id || 'cat-focus',
      linkedTaskId: effectiveTaskId,
      ...(frequency !== 'none' ? { autoCreateOccurrenceTasks } : {}),
      linkedPactId: linkedPactId || null,
      recurrence: {
        frequency,
        interval: Math.max(1, Math.min(365, Number(interval) || 1)),
        ...(frequency !== 'none' && endMode === 'date' && endDate
          ? { endDate }
          : {}),
        ...(frequency !== 'none' && endMode === 'count' && count > 0
          ? { count: Math.min(365, count) }
          : {}),
        excludedDates: state?.event?.recurrence.excludedDates ?? [],
      },
    };
  }

  async function executeSave(scope: 'single' | 'series') {
    const draft = buildDraft();
    if (!draft) return;
    setIsSubmitting(true);
    setFormError(null);
    try {
      if (state?.mode === 'create') {
        await createEvent(draft);
      } else if (state?.event) {
        const finalDraft =
          scope === 'series'
            ? { ...draft, date: state.event.date }
            : draft;
        await updateEvent(state.event.id, finalDraft, {
          scope,
          occurrenceDate: state.occurrenceDate || state.event.date,
        });
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save event');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const draft = buildDraft();
    if (!draft) return;
    if (isEditingRecurringMaster) {
      setScopePrompt('save');
      return;
    }
    await executeSave('series');
  }

  async function executeDelete(scope: 'single' | 'series') {
    if (!state?.event) return;
    setIsSubmitting(true);
    try {
      await deleteEvent(state.event.id, {
        scope,
        occurrenceDate: state.occurrenceDate || state.event.date,
        label: state.event.title,
      });
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to delete event');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCreateTaskFromEvent() {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Enter an event title before creating a task.');
      return;
    }
    const startMins = isAllDay ? 0 : timeInputToMinutes(startTime);
    const endMins = isAllDay ? 60 : timeInputToMinutes(endTime);
    const est = Math.max(15, Math.min(480, endMins - startMins));
    setIsSubmitting(true);
    try {
      if (state?.mode === 'edit' && state.event) {
        const targetOccDate = state.occurrenceDate || date || state.event.date;
        const created = await ensureEventOccurrenceTask(state.event.id, {
          occurrenceDate: targetOccDate,
          task: {
            title: cleanTitle,
            mode: appMode,
            description: description.trim(),
            categoryId: categoryId || categories[0]?.id,
            dueDate: targetOccDate || null,
            estimatedMinutes: est,
          },
        });
        setLinkedTaskId(created.id);
        if (state.event.recurrence.frequency !== 'none' || frequency !== 'none') {
          setAutoCreateOccurrenceTasks(true);
        }
      } else {
        const created = await createTask({
          title: cleanTitle,
          mode: appMode,
          description: description.trim(),
          categoryId: categoryId || categories[0]?.id,
          dueDate: date || null,
          estimatedMinutes: est,
        });
        setLinkedTaskId(created.id);
        if (frequency !== 'none') {
          setAutoCreateOccurrenceTasks(true);
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create linked task');
    } finally {
      setIsSubmitting(false);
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
      aria-labelledby="event-modal-heading"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h2
            id="event-modal-heading"
            className="font-display text-base font-semibold text-slate-50"
          >
            {state.mode === 'create' ? 'Schedule Event' : 'Edit Event'}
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

        {scopePrompt ? (
          <div className="p-5 space-y-4">
            <p className="text-sm text-slate-200">
              {scopePrompt === 'delete'
                ? 'This is a recurring event. Would you like to remove only this occurrence or the entire series?'
                : 'This is a recurring event. Would you like to update only this occurrence or the entire series?'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() =>
                  scopePrompt === 'delete'
                    ? executeDelete('single')
                    : executeSave('single')
                }
                className="w-full py-2.5 px-4 rounded-lg bg-[#1A2438] hover:bg-[#22304A] border border-white/[0.1] text-sm font-medium text-slate-100 text-left transition-colors"
              >
                This occurrence only ({state.occurrenceDate || date})
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() =>
                  scopePrompt === 'delete'
                    ? executeDelete('series')
                    : executeSave('series')
                }
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-400/40 text-sm font-medium text-blue-100 text-left transition-colors"
              >
                Entire recurring series
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setScopePrompt(null)}
                className="px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-100"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
            {formError && (
              <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="event-title-input"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Title
              </label>
              <input
                id="event-title-input"
                type="text"
                autoFocus
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Deep work block, standup, workout..."
                className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="event-date-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Date
                </label>
                <input
                  id="event-date-input"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm font-mono-tabular text-slate-100 [color-scheme:dark] focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="event-category-select"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Category
                </label>
                <select
                  id="event-category-select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const style =
                  CATEGORY_COLORS[cat.colorKey] ?? CATEGORY_COLORS.cobalt;
                const active = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? `${style.blockClass} ${style.titleClass}`
                        : 'bg-[#0B101B] border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${style.swatchClass}`}
                    />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Time Selection */}
            <div className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Clock size={14} className="text-slate-400" />
                  <span>Time Window</span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-blue-600 focus:ring-blue-500"
                  />
                  <span>All day</span>
                </label>
              </div>

              {!isAllDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="event-start-time"
                      className="block text-[11px] text-slate-400 mb-1"
                    >
                      Starts
                    </label>
                    <input
                      id="event-start-time"
                      type="time"
                      step={900}
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-sm text-slate-100 [color-scheme:dark] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="event-end-time"
                      className="block text-[11px] text-slate-400 mb-1"
                    >
                      Ends
                    </label>
                    <input
                      id="event-end-time"
                      type="time"
                      step={900}
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-sm text-slate-100 [color-scheme:dark] focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Linked To-Do Task */}
            <div className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Link2 size={14} className="text-slate-400" />
                  <span>Linked Task</span>
                </div>
                {!linkedTask && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleCreateTaskFromEvent}
                    className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 font-medium"
                  >
                    <CheckSquare size={12} />
                    <span>Create Task from Event</span>
                  </button>
                )}
              </div>

              {linkedTask ? (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[#111827] border border-white/[0.08]">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateTask(linkedTask.id, {
                          completed: !linkedTask.completed,
                        })
                      }
                      aria-label="Toggle linked task completion"
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        linkedTask.completed
                          ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                          : 'border-slate-500'
                      }`}
                    >
                      {linkedTask.completed && <Check size={11} strokeWidth={2.8} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenLinkedTask) {
                          onClose();
                          onOpenLinkedTask(linkedTask);
                        }
                      }}
                      className={`text-xs font-medium truncate hover:text-blue-300 ${
                        linkedTask.completed
                          ? 'line-through text-slate-500'
                          : 'text-slate-100'
                      }`}
                    >
                      {linkedTask.title}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLinkedTaskId('')}
                    className="text-[11px] text-slate-400 hover:text-rose-300 shrink-0"
                  >
                    Unlink
                  </button>
                </div>
              ) : (
                <select
                  aria-label="Link existing task"
                  value={linkedTaskId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setLinkedTaskId(id);
                    if (id && frequency !== 'none') {
                      setAutoCreateOccurrenceTasks(true);
                    }
                    const picked = tasks.find((t) => t.id === id);
                    if (picked && !title.trim()) {
                      setTitle(picked.title);
                      setCategoryId(picked.categoryId);
                    }
                  }}
                  className="w-full h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-200"
                >
                  <option value="">No linked task</option>
                  {tasks
                    .filter((t) => !t.completed && isTaskInAppMode(t, appMode))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
              )}

              {pacts.length > 0 && (
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400 shrink-0">
                    Linked Pact
                  </span>
                  <select
                    aria-label="Link experiment pact"
                    value={linkedPactId}
                    onChange={(e) => setLinkedPactId(e.target.value)}
                    className="h-8 px-2 rounded-md bg-[#111827] border border-white/[0.08] text-xs text-slate-200 max-w-[260px]"
                  >
                    <option value="">None</option>
                    {pacts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.statement.slice(0, 60)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Recurrence */}
            <div className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <Repeat size={14} className="text-slate-400" />
                  <span>Repeat</span>
                </div>
                <select
                  aria-label="Repeat frequency"
                  value={frequency}
                  onChange={(e) => {
                    const nextFreq = e.target.value as RecurrenceFrequency;
                    setFrequency(nextFreq);
                    if (nextFreq !== 'none' && linkedTaskId) {
                      setAutoCreateOccurrenceTasks(true);
                    }
                  }}
                  className="h-8 px-2.5 rounded-md bg-[#111827] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="none">Does not repeat</option>
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays (Mon – Fri)</option>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly (Every 2 weeks)</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly (Every 3 months)</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>

              {frequency !== 'none' && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Every
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={interval}
                          onChange={(e) =>
                            setInterval(Math.max(1, Number(e.target.value) || 1))
                          }
                          className="w-16 h-8 px-2 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                        />
                        <span className="text-xs text-slate-400">
                          {frequency === 'daily'
                            ? interval === 1
                              ? 'day'
                              : 'days'
                            : frequency === 'biweekly'
                              ? interval === 1
                                ? '2-week cycle'
                                : '2-week cycles'
                              : frequency === 'monthly'
                                ? interval === 1
                                  ? 'month'
                                  : 'months'
                                : frequency === 'quarterly'
                                  ? interval === 1
                                    ? 'quarter'
                                    : 'quarters'
                                  : frequency === 'yearly'
                                    ? interval === 1
                                      ? 'year'
                                      : 'years'
                                    : interval === 1
                                      ? 'week'
                                      : 'weeks'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Ends
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          value={endMode}
                          onChange={(e) =>
                            setEndMode(
                              e.target.value as 'never' | 'date' | 'count'
                            )
                          }
                          className="h-8 px-2 rounded-md bg-[#111827] border border-white/[0.1] text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                        >
                          <option value="never">Never</option>
                          <option value="date">On date</option>
                          <option value="count">After count</option>
                        </select>

                        {endMode === 'date' && (
                          <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="flex-1 h-8 px-2 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 [color-scheme:dark]"
                          />
                        )}
                        {endMode === 'count' && (
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={count}
                            onChange={(e) =>
                              setCount(Math.max(1, Number(e.target.value) || 1))
                            }
                            className="w-16 h-8 px-2 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-xs text-slate-100"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer pt-1 border-t border-white/[0.06]">
                    <input
                      type="checkbox"
                      checked={autoCreateOccurrenceTasks}
                      onChange={(e) => setAutoCreateOccurrenceTasks(e.target.checked)}
                      className="mt-0.5 rounded border-slate-600 bg-slate-900 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      Create a separate task for each occurrence
                      <span className="block text-[11px] text-slate-500">
                        Generates an independent task with its own due date for every repeat instead of sharing one task.
                      </span>
                    </span>
                  </label>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="event-location-input"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5"
              >
                <MapPin size={12} className="text-slate-400" />
                <span>Location (optional)</span>
              </label>
              <input
                id="event-location-input"
                type="text"
                maxLength={200}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Room, address, or link"
                className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="event-notes-input"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Notes (optional)
              </label>
              <textarea
                id="event-notes-input"
                rows={2}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Agenda items, preparation checklist..."
                className="w-full p-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
              {state.mode === 'edit' ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (isEditingRecurringMaster) {
                      setScopePrompt('delete');
                    } else {
                      executeDelete('series');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-500/15 transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : state.mode === 'create'
                      ? 'Save Event'
                      : 'Update Event'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
