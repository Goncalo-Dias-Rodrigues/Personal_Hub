import {
  CheckCircle2,
  Clock,
  Download,
  FolderOpen,
  HardDrive,
  HardDriveDownload,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type { BackupManifest, BackupsState } from '../../shared/types/index.ts';
import { downloadIcsCalendar } from '../../shared/utils/exportUtils.ts';

interface DataBackupModalProps {
  open: boolean;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatSnapshotDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function DataBackupModal({ open, onClose }: DataBackupModalProps) {
  const {
    events,
    categories,
    tasks,
    sprints,
    pacts,
    fieldNotes,
    musicVaultPath,
    storageInfo,
    settings,
    updateSettings,
    runFullBackup,
    importBackup,
    reload,
  } = useCalendar();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('replace');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [backupsState, setBackupsState] = useState<BackupsState | null>(null);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoreMusicVault, setRestoreMusicVault] = useState(true);
  const [backupFolderInput, setBackupFolderInput] = useState('');

  const loadBackups = useCallback(async () => {
    setLoadingBackups(true);
    try {
      const res = await fetch('/api/backups');
      if (!res.ok) throw new Error('Unable to read backups');
      const data = (await res.json()) as BackupsState;
      setBackupsState(data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load backups');
    } finally {
      setLoadingBackups(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBackupFolderInput(settings.backupFolderPath || '');
    void loadBackups();
  }, [open, settings.backupFolderPath, loadBackups]);

  if (!open) return null;

  async function handleRunBackupNow() {
    setRunningBackup(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const { manifest, backupsState: nextState } = await runFullBackup();
      setBackupsState(nextState);
      setStatusMessage(
        `Backed up ${manifest.eventsCount} events, ${manifest.tasksCount} tasks, ${manifest.musicMarkdownCount} Music .md files, ${manifest.photoLinksCount} photo links & ${manifest.photoFilesCount} cover photos.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setRunningBackup(false);
    }
  }

  async function handleSaveBackupFolder(e: FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updateSettings({
        backupFolderPath: backupFolderInput.trim() || undefined,
      });
      await loadBackups();
      setStatusMessage(
        backupFolderInput.trim()
          ? `Backup folder set to ${backupFolderInput.trim()}`
          : 'Backup folder reset to default local storage'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to save backup folder'
      );
    }
  }

  async function handleRestoreSnapshot(snapshot: BackupManifest) {
    setRestoringId(snapshot.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/backups/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backupId: snapshot.id,
          mode: importMode,
          restoreSettings: importMode === 'replace',
          restoreMusicVault,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Restore failed');
      }
      await reload();
      setStatusMessage(
        `Restored snapshot from ${formatSnapshotDate(snapshot.createdAt)} (${data.importedCount ?? 0} events & tasks, ${data.restoredMdCount ?? 0} .md files, ${data.restoredPhotoCount ?? 0} photos).`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not restore backup snapshot'
      );
    } finally {
      setRestoringId(null);
    }
  }

  async function handleFileSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const count = await importBackup({
        ...parsed,
        events: Array.isArray(parsed.events) ? parsed.events : [],
        categories: Array.isArray(parsed.categories) ? parsed.categories : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        kanbanColumns: Array.isArray(parsed.kanbanColumns)
          ? parsed.kanbanColumns
          : [],
        sprints: Array.isArray(parsed.sprints) ? parsed.sprints : [],
        mode: importMode,
      });
      setStatusMessage(
        `Imported ${count} item${count === 1 ? '' : 's'} (including Music files, photo links, and cover photos if included).`
      );
      await loadBackups();
    } catch {
      setErrorMessage(
        'Could not read backup file. Please choose a valid Tempo JSON backup or Full Bundle.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleDownloadFullBundle() {
    const link = document.createElement('a');
    link.href = '/api/backups/export-bundle';
    link.download = `tempo-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2
              id="backup-modal-heading"
              className="font-display text-base font-semibold text-slate-50"
            >
              Complete Local Backups &amp; Restore
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Backs up events, tasks, sprints, experiments, finance sheets, settings, Music .md files, photo links &amp; photos.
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Storage Paths Overview */}
          <div className="p-3.5 rounded-xl bg-[#0B101B] border border-white/[0.08] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                <HardDrive size={14} className="text-blue-400 shrink-0" />
                <span>Unified Local Store</span>
              </div>
              <span className="font-mono-tabular text-[11px] text-slate-400">
                {events.length} events · {tasks.length} tasks · {sprints.length} sprints ·{' '}
                {pacts.length} pacts · {fieldNotes.length} notes
              </span>
            </div>
            <p className="font-mono-tabular text-[11px] text-slate-400 break-all">
              Data: {storageInfo?.dataFilePath ?? './data/calendar.json'}
            </p>
            {storageInfo?.settingsFilePath && (
              <p className="font-mono-tabular text-[11px] text-slate-500 break-all">
                Settings: {storageInfo.settingsFilePath}
              </p>
            )}
            {musicVaultPath && (
              <p className="font-mono-tabular text-[11px] text-slate-500 break-all">
                Music Vault (.md): {musicVaultPath}
              </p>
            )}
          </div>

          {statusMessage && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {/* Auto-Backup & Destination Folder */}
          <div className="p-4 rounded-xl bg-[#0B101B] border border-white/[0.08] space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck size={16} className="text-emerald-400 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-100">
                    Automatic Backup on App Close
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Automatically saves a complete snapshot every time Tempo closes (keeps last 30 snapshots).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void updateSettings({
                    autoBackupOnClose: !settings.autoBackupOnClose,
                  })
                }
                aria-pressed={settings.autoBackupOnClose}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  settings.autoBackupOnClose
                    ? 'bg-blue-600 text-white border-transparent'
                    : 'bg-[#111827] text-slate-300 border-white/[0.1] hover:text-white'
                }`}
              >
                {settings.autoBackupOnClose ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <form onSubmit={handleSaveBackupFolder} className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <label
                htmlFor="tempo-backup-folder-input"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
              >
                <FolderOpen size={13} className="text-blue-400" />
                <span>Backup Snapshots Folder (leave blank for default)</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="tempo-backup-folder-input"
                  type="text"
                  value={backupFolderInput}
                  onChange={(e) => setBackupFolderInput(e.target.value)}
                  placeholder={backupsState?.defaultBackupDir || './data/backups'}
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-[#090D16] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-[#161F30] hover:bg-[#1D2940] border border-white/[0.08] text-xs font-medium text-slate-200 whitespace-nowrap"
                >
                  Save Folder
                </button>
                <button
                  type="button"
                  disabled={runningBackup}
                  onClick={() => void handleRunBackupNow()}
                  className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <HardDriveDownload size={14} />
                  <span>{runningBackup ? 'Backing up...' : 'Back Up Everything Now'}</span>
                </button>
              </div>
              {backupsState?.activeBackupDir && (
                <p className="font-mono-tabular text-[11px] text-slate-500 break-all">
                  Active folder: {backupsState.activeBackupDir}
                </p>
              )}
            </form>
          </div>

          {/* Local Snapshot History */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock size={14} className="text-slate-400" />
                <h3 className="text-xs font-semibold text-slate-200">
                  Saved Local Snapshots ({backupsState?.backups.length ?? 0})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={restoreMusicVault}
                    onChange={(e) => setRestoreMusicVault(e.target.checked)}
                    className="accent-blue-500 rounded"
                  />
                  <span>
                    {importMode === 'merge' ? 'Add missing .md' : 'Restore .md files'}
                  </span>
                </label>
                <select
                  aria-label="Restore mode"
                  value={importMode}
                  onChange={(e) =>
                    setImportMode(e.target.value as 'merge' | 'replace')
                  }
                  className="h-7 px-2 rounded bg-[#0B101B] border border-white/[0.1] text-xs text-slate-200"
                >
                  <option value="replace">Restore mode: Replace</option>
                  <option value="merge">Restore mode: Merge</option>
                </select>
                <button
                  type="button"
                  onClick={() => void loadBackups()}
                  disabled={loadingBackups}
                  aria-label="Refresh backups list"
                  className="h-7 w-7 flex items-center justify-center rounded bg-[#0B101B] hover:bg-[#1C273C] border border-white/[0.08] text-slate-300"
                >
                  <RefreshCw size={12} className={loadingBackups ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#0B101B] border border-white/[0.08] divide-y divide-white/[0.06] max-h-52 overflow-y-auto">
              {loadingBackups && !backupsState ? (
                <div className="p-4 text-xs text-slate-400">Loading snapshots...</div>
              ) : !backupsState || backupsState.backups.length === 0 ? (
                <div className="p-4 text-xs text-slate-400">
                  No snapshots created yet. Click “Back Up Everything Now” or close Tempo to save your first complete snapshot.
                </div>
              ) : (
                backupsState.backups.map((snap) => (
                  <div
                    key={snap.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-100">
                        <span>{formatSnapshotDate(snap.createdAt)}</span>
                        <span className="font-mono-tabular text-[11px] text-slate-400">
                          · {snap.trigger === 'on-close' ? 'Auto on close' : 'Manual'}
                        </span>
                      </div>
                      <p className="font-mono-tabular text-[11px] text-slate-400 truncate mt-0.5">
                        {snap.eventsCount} events · {snap.tasksCount} tasks ·{' '}
                        {snap.musicMarkdownCount} .md · {snap.photoLinksCount} links ·{' '}
                        {snap.photoFilesCount} photos
                        {snap.writingProjectsCount !== undefined
                          ? ` · ${snap.writingProjectsCount} stories (${(snap.writingWordsCount ?? 0).toLocaleString()}w)`
                          : ''}
                        {snap.sheetsMovementsCount !== undefined
                          ? ` · ${snap.sheetsMovementsCount} finance rows`
                          : ''}{' '}
                        ({formatBytes(snap.totalBytes)})
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={restoringId !== null}
                      onClick={() => void handleRestoreSnapshot(snap)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161F30] hover:bg-blue-600 border border-white/[0.08] hover:border-transparent text-xs font-medium text-slate-200 hover:text-white transition-colors shrink-0 disabled:opacity-50"
                    >
                      <RotateCcw size={12} />
                      <span>{restoringId === snap.id ? 'Restoring...' : 'Restore'}</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Portable File Export & Import */}
          <div className="space-y-3 pt-2 border-t border-white/[0.08]">
            <h3 className="text-xs font-semibold text-slate-200">
              Portable Archive Export &amp; Import
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadFullBundle}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#161F30] hover:bg-[#1D2940] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
              >
                <Download size={14} className="text-blue-400" />
                <span>Download Full Bundle (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => downloadIcsCalendar(events, categories)}
                className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[#161F30] hover:bg-[#1D2940] border border-white/[0.08] text-xs font-medium text-slate-100 transition-colors whitespace-nowrap"
              >
                <Download size={14} className="text-emerald-400" />
                <span>Calendar Events (.ics)</span>
              </button>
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
              <span>Restore from Full Bundle or JSON Backup (.json)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
