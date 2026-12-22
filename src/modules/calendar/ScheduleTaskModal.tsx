import { CalendarPlus, Clock, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { TaskItem } from '../../shared/types/index.ts';
import {
  getTodayKey,
  minutesToTimeInput,
  timeInputToMinutes,
} from '../../shared/utils/dateUtils.ts';

interface ScheduleTaskModalProps {
  task: TaskItem | null;
  defaultDate?: string;
  onClose: () => void;
}

export function ScheduleTaskModal({
  task,
  defaultDate,
  onClose,
}: ScheduleTaskModalProps) {
  const { scheduleTaskOnCalendar } = useCalendar();
  const [date, setDate] = useState(getTodayKey());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [isAllDay, setIsAllDay] = useState(false);
  const [location, setLocation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!task) return;
    setError(null);
    setDate(task.dueDate || defaultDate || getTodayKey());
    const startMins = 540; // 09:00
    const duration = Math.max(15, Math.min(480, task.estimatedMinutes ?? 60));
    setStartTime(minutesToTimeInput(startMins));
    setEndTime(minutesToTimeInput(Math.min(1439, startMins + duration)));
    setIsAllDay(false);
    setLocation('');
  }, [task, defaultDate]);

  if (!task) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!task) return;
    const startMinutes = isAllDay ? 0 : timeInputToMinutes(startTime);
    const endMinutes = isAllDay ? 1440 : timeInputToMinutes(endTime);
    if (!isAllDay && endMinutes <= startMinutes) {
      setError('End time must be after start time.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await scheduleTaskOnCalendar(task.id, {
        date,
        startMinutes,
        endMinutes,
        isAllDay,
        location: location.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule task');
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
      aria-labelledby="schedule-task-heading"
    >
      <div className="w-full max-w-md rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2">
            <CalendarPlus size={16} className="text-blue-400" />
            <h2
              id="schedule-task-heading"
              className="font-display text-sm font-semibold text-slate-50"
            >
              Time-Block Task on Calendar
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
          <div className="px-3 py-2.5 rounded-lg bg-[#0B101B] border border-white/[0.08]">
            <p className="text-xs text-slate-400">Task</p>
            <p className="text-sm font-medium text-slate-100 truncate mt-0.5">
              {task.title}
            </p>
          </div>

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="schedule-date-input"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Calendar Date
            </label>
            <input
              id="schedule-date-input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] font-mono-tabular text-sm text-slate-100 [color-scheme:dark] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="p-3 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <Clock size={14} className="text-slate-400" />
                <span>Work Block</span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => setIsAllDay(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-900 text-blue-600"
                />
                <span>All day</span>
              </label>
            </div>

            {!isAllDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Starts
                  </label>
                  <input
                    type="time"
                    step={900}
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-sm text-slate-100 [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Ends
                  </label>
                  <input
                    type="time"
                    step={900}
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-md bg-[#111827] border border-white/[0.1] font-mono-tabular text-sm text-slate-100 [color-scheme:dark]"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Location (optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Desk, office, call link..."
              className="w-full h-9 px-3 rounded-lg bg-[#0B101B] border border-white/[0.1] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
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
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60"
            >
              {saving ? 'Scheduling...' : 'Add to Calendar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
