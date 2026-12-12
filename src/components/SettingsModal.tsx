import {
  Briefcase,
  Check,
  Clock,
  Database,
  Disc3,
  HardDriveDownload,
  Headphones,
  History,
  LayoutGrid,
  Palette,
  PanelLeft,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useCalendar } from '../context/CalendarContext';
import type { AppMode, BackupManifest } from '../types/calendar';
import {
  getAvailableRewindYears,
  getDefaultRewindYear,
  type RewindKind,
  type RewindYearSelection,
} from '../utils/rewindStats';
import {
  PASTEL_DARK_THEMES,
  type PastelThemeId,
} from '../utils/themes';

interface SettingsModalProps {
  open: boolean;
  themeId: PastelThemeId;
  onSelectTheme: (themeId: PastelThemeId) => void;
  hobbyThemeId: PastelThemeId;
  onSelectHobbyTheme: (themeId: PastelThemeId) => void;
  sidebarDefaultOpen: boolean;
  onToggleSidebarDefault: (val: boolean) => void;
  onOpenBackup: () => void;
  onOpenRewind: (kind: RewindKind, year?: RewindYearSelection) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  themeId,
  onSelectTheme,
  hobbyThemeId,
  onSelectHobbyTheme,
  sidebarDefaultOpen,
  onToggleSidebarDefault,
  onOpenBackup,
  onOpenRewind,
  onClose,
}: SettingsModalProps) {
  const {
    appMode,
    use24h,
    setUse24h,
    settings,
    updateSettings,
    runFullBackup,
    events,
    tasks,
    sprints,
    pacts,
    fieldNotes,
    plusMinusNext,
  } = useCalendar();
  const [themeTarget, setThemeTarget] = useState<AppMode>(appMode);
  const [rewindYear, setRewindYear] = useState<RewindYearSelection>(() =>
    getDefaultRewindYear()
  );
  const [backingUp, setBackingUp] = useState(false);
  const [lastBackupResult, setLastBackupResult] = useState<BackupManifest | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const rewindYears = useMemo(
    () =>
      getAvailableRewindYears({
        events,
        tasks,
        sprints,
        pacts,
        fieldNotes,
        plusMinusNext,
        musicLibrary: null,
      }),
    [events, tasks, sprints, pacts, fieldNotes, plusMinusNext]
  );

  useEffect(() => {
    if (open) {
      setThemeTarget(appMode);
    }
  }, [open, appMode]);

  async function handleRunBackupFromSettings() {
    setBackingUp(true);
    setBackupError(null);
    try {
      const outcome = await runFullBackup();
      setLastBackupResult(outcome.manifest);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Backup failed');
    } finally {
      setBackingUp(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="App Settings"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#111827] border border-white/[0.12] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="font-display text-sm font-semibold text-white">
              Settings
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Customize pastel dark theme and workspace preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Pastel Dark Themes (Per-Mode) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Palette size={14} className="text-blue-400" />
                <span>Pastel Dark Theme</span>
              </div>

              <div className="flex items-center p-0.5 rounded-lg bg-[#0B101B] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setThemeTarget('work')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    themeTarget === 'work'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Briefcase size={12} />
                  <span>Working Mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => setThemeTarget('hobby')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    themeTarget === 'hobby'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Headphones size={12} />
                  <span>Hobby Mode</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-400">
              {themeTarget === 'hobby'
                ? 'Choose a separate pastel theme when switched to Hobby Mode.'
                : 'Choose the pastel theme for Working Mode.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PASTEL_DARK_THEMES.map((theme) => {
                const selectedId = themeTarget === 'hobby' ? hobbyThemeId : themeId;
                const selected = theme.id === selectedId;
                const onPick =
                  themeTarget === 'hobby' ? onSelectHobbyTheme : onSelectTheme;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onPick(theme.id)}
                    aria-pressed={selected}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'bg-[#141C2B] border-blue-500/60'
                        : 'bg-[#0B101B] border-white/[0.08] hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded border border-white/15"
                          style={{ backgroundColor: theme.canvas }}
                          title="Canvas"
                        />
                        <span
                          className="w-4 h-4 rounded border border-white/15"
                          style={{ backgroundColor: theme.surface3 }}
                          title="Surface"
                        />
                        <span
                          className="w-4 h-4 rounded border border-white/15"
                          style={{ backgroundColor: theme.accent }}
                          title="Primary Accent"
                        />
                        <span
                          className="w-4 h-4 rounded border border-white/15"
                          style={{ backgroundColor: theme.accentMuted }}
                          title="Secondary Pastel"
                        />
                      </div>
                      {selected && (
                        <Check size={14} className="text-blue-400 shrink-0" />
                      )}
                    </div>

                    <p className="text-xs font-semibold text-slate-100">
                      {theme.name}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                      {theme.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-px bg-white/[0.08]" />

          {/* Workspace Preferences */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <PanelLeft size={15} className="text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs font-medium text-slate-100">
                    Sidebar on App Launch
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Off by default for a focused workspace.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleSidebarDefault(!sidebarDefaultOpen)}
                aria-pressed={sidebarDefaultOpen}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  sidebarDefaultOpen
                    ? 'bg-blue-600 text-white border-transparent'
                    : 'bg-[#0B101B] text-slate-300 border-white/[0.1] hover:text-white'
                }`}
              >
                {sidebarDefaultOpen ? 'Open' : 'Hidden'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock size={15} className="text-slate-400 shrink-0" />
                <div>
                  <p className="text-xs font-medium text-slate-100">
                    Clock Display
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Used in Calendar grids and Today’s Dashboard.
                  </p>
                </div>
              </div>
              <div className="flex items-center p-0.5 rounded-lg bg-[#0B101B] border border-white/[0.08] shrink-0">
                <button
                  type="button"
                  onClick={() => setUse24h(false)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    !use24h
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  12H
                </button>
                <button
                  type="button"
                  onClick={() => setUse24h(true)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    use24h
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  24H
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-slate-100">
                      Auto-Backup on App Close
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Saves events, tasks, settings, Music .md files, photo links &amp; photos.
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
                  {settings.autoBackupOnClose ? 'Enabled' : 'Off'}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center gap-2 min-w-0">
                  <Database size={14} className="text-blue-400 shrink-0" />
                  <span className="text-xs font-medium text-slate-200">
                    Full Local Backup
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={backingUp}
                    onClick={() => void handleRunBackupFromSettings()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <HardDriveDownload size={13} />
                    <span>{backingUp ? 'Backing up...' : 'Back Up Everything Now'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBackup();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.1] text-xs font-medium text-slate-200 whitespace-nowrap"
                  >
                    Manage &amp; Restore
                  </button>
                </div>
              </div>

              {backupError && (
                <p className="text-[11px] text-rose-300">{backupError}</p>
              )}
              {lastBackupResult && (
                <p className="font-mono-tabular text-[11px] text-emerald-300">
                  Saved snapshot: {lastBackupResult.eventsCount} events ·{' '}
                  {lastBackupResult.tasksCount} tasks ·{' '}
                  {lastBackupResult.musicMarkdownCount} .md ·{' '}
                  {lastBackupResult.photoLinksCount} links ·{' '}
                  {lastBackupResult.photoFilesCount} photos
                </p>
              )}
            </div>

            {/* Year in Review / Rewind Launcher (always accessible year-round) */}
            <div className="p-3.5 rounded-xl bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <History size={15} className="text-blue-400 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-slate-100">
                      Year in Review (Rewind)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Appears next to New Event in December, and stays accessible here all year.
                    </p>
                  </div>
                </div>
                <select
                  aria-label="Rewind year in settings"
                  value={String(rewindYear)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRewindYear(val === 'all' ? 'all' : Number(val));
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#111827] border border-white/[0.1] font-mono-tabular text-xs text-slate-100 focus:outline-none focus:border-blue-500 shrink-0"
                >
                  {rewindYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                  <option value="all">All Time</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRewind('general', rewindYear);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.1] text-xs font-medium text-slate-100 transition-colors"
                >
                  <LayoutGrid size={13} className="text-blue-400" />
                  <span>Tempo Rewind (Everything)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRewind('music', rewindYear);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.1] text-xs font-medium text-slate-100 transition-colors"
                >
                  <Disc3 size={13} className="text-blue-400" />
                  <span>Music Vault Rewind</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#0B101B] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
