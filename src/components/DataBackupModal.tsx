import { Download, HardDrive, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useCalendar } from '../context/CalendarContext';
import {
  downloadIcsCalendar,
  downloadJsonBackup,
} from '../utils/exportUtils';

interface DataBackupModalProps {
  open: boolean;
  onClose: () => void;
}

export function DataBackupModal({ open, onClose }: DataBackupModalProps) {
  const {
    events,
    categories,
    tasks,
    kanbanColumns,
    sprints,
    pacts,
    fieldNotes,
    cognitiveScripts,
    resistanceLogs,
    plusMinusNext,
    storageInfo,
    importBackup,
  } = useCalendar();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) return null;

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const count = await importBackup({
        events: Array.isArray(parsed.events) ? parsed.events : [],
        categories: Array.isArray(parsed.categories) ? parsed.categories : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        kanbanColumns: Array.isArray(parsed.kanbanColumns)
          ? parsed.kanbanColumns
          : [],
        sprints: Array.isArray(parsed.sprints) ? parsed.sprints : [],
        pacts: Array.isArray(parsed.pacts) ? parsed.pacts : undefined,
        fieldNotes: Array.isArray(parsed.fieldNotes)
          ? parsed.fieldNotes
          : undefined,
        cognitiveScripts: Array.isArray(parsed.cognitiveScripts)
          ? parsed.cognitiveScripts
          : undefined,
        resistanceLogs: Array.isArray(parsed.resistanceLogs)
          ? parsed.resistanceLogs
          : undefined,
        plusMinusNext: Array.isArray(parsed.plusMinusNext)
          ? parsed.plusMinusNext
          : undefined,
        mode: importMode,
      });
      setStatusMessage(
        `Imported ${count} item${count === 1 ? '' : 's'} into local storage.`
      );
    } catch {
      setErrorMessage(
        'Could not read backup file. Please choose a valid Tempo JSON backup.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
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
      aria-labelledby="backup-modal-heading"
    >
      <div className="w-full max-w-md rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h2
            id="backup-modal-heading"
            className="font-display text-base font-semibold text-slate-50"
          >
            Local Storage &amp; Backups
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="p-3.5 rounded-lg bg-[#0B101B] border border-white/[0.08] space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <HardDrive size={14} className="text-blue-400 shrink-0" />
              <span>Unified Local Filesystem Store</span>
            </div>
            <p className="font-mono-tabular text-[11px] text-slate-400 break-all">
              {storageInfo?.dataFilePath ?? './data/calendar.json'}
            </p>
            <p className="font-mono-tabular text-xs text-slate-500">
              {events.length} events · {tasks.length} tasks · {sprints.length} sprints ·{' '}
              {pacts.length} pacts · {fieldNotes.length} field notes
            </p>
          </div>

          {statusMessage && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200">
              {statusMessage}
            </div>
          )}

          {errorMessage && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-medium text-slate-300">Export Data</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() =>
                  downloadJsonBackup({
                    events,
                    categories,
                    tasks,
                    kanbanColumns,
                    sprints,
                    pacts,
                    fieldNotes,
                    cognitiveScripts,
                    resistanceLogs,
                    plusMinusNext,
                  })
                }
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#161F30] hover:bg-[#1D2940] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
              >
                <Download size={14} className="text-blue-400" />
                <span>Full JSON Backup</span>
              </button>
              <button
                type="button"
                onClick={() => downloadIcsCalendar(events, categories)}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#161F30] hover:bg-[#1D2940] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
              >
                <Download size={14} className="text-emerald-400" />
                <span>Calendar (.ics)</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-medium text-slate-300">
                Restore from JSON Backup
              </h3>
              <select
                aria-label="Import mode"
                value={importMode}
                onChange={(e) =>
                  setImportMode(e.target.value as 'merge' | 'replace')
                }
                className="h-7 px-2 rounded bg-[#0B101B] border border-white/[0.1] text-xs text-slate-200"
              >
                <option value="merge">Merge with existing</option>
                <option value="replace">Replace existing</option>
              </select>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B101B] hover:bg-white/[0.05] border border-dashed border-white/[0.18] text-xs font-medium text-slate-200 transition-colors"
            >
              <Upload size={14} className="text-slate-400" />
              <span>Choose Backup File (.json)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
