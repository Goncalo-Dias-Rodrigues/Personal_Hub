import {
  ArrowDownUp,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Disc3,
  GripVertical,
  HardDriveDownload,
  Headphones,
  History,
  LayoutGrid,
  Lock,
  Palette,
  PanelLeft,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useCalendar } from '../../context/CalendarContext.tsx';
import type {
  AppMode,
  AppWorkspaceMode,
  BackupManifest,
} from '../../shared/types/index.ts';
import {
  getAvailableRewindYears,
  getDefaultRewindYear,
  type RewindKind,
  type RewindYearSelection,
} from '../../modules/dashboard/rewindStats.ts';
import {
  WORKSPACE_TAB_LABELS,
  normalizeModeTabOrder,
} from '../../shared/utils/taskMode.ts';
import {
  PASTEL_DARK_THEMES,
  type PastelThemeId,
} from '../../shared/utils/themes.ts';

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
    ensureExperimentsLoaded,
  } = useCalendar();
  const [themeTarget, setThemeTarget] = useState<AppMode>(appMode);
  const [tabOrderTarget, setTabOrderTarget] = useState<AppMode>(appMode);
  const [draggingTab, setDraggingTab] = useState<AppWorkspaceMode | null>(null);
  const [dragOverTab, setDragOverTab] = useState<AppWorkspaceMode | null>(null);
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
      setTabOrderTarget(appMode);
      setDraggingTab(null);
      setDragOverTab(null);
      void ensureExperimentsLoaded();
    }
  }, [open, appMode, ensureExperimentsLoaded]);

  const orderedTabsForTarget = useMemo(
    () =>
      normalizeModeTabOrder(
        tabOrderTarget,
        tabOrderTarget === 'hobby' ? settings.hobbyTabOrder : settings.workTabOrder
      ),
    [tabOrderTarget, settings.workTabOrder, settings.hobbyTabOrder]
  );

  const defaultTabsForTarget = useMemo(
    () => normalizeModeTabOrder(tabOrderTarget),
    [tabOrderTarget]
  );

  const isCustomTabOrder = useMemo(
    () =>
      orderedTabsForTarget.some(
        (tab, idx) => defaultTabsForTarget[idx] !== tab
      ),
    [orderedTabsForTarget, defaultTabsForTarget]
  );

  function saveTabOrderForTarget(nextOrder: AppWorkspaceMode[]) {
    const normalized = normalizeModeTabOrder(tabOrderTarget, nextOrder);
    if (tabOrderTarget === 'hobby') {
      void updateSettings({ hobbyTabOrder: normalized });
    } else {
      void updateSettings({ workTabOrder: normalized });
    }
  }

  function moveTabByOffset(index: number, delta: -1 | 1) {
    if (index <= 0) return; // Dashboard stays fixed at index 0
    const targetIndex = index + delta;
    if (targetIndex < 1 || targetIndex >= orderedTabsForTarget.length) return;
    const next = [...orderedTabsForTarget];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    saveTabOrderForTarget(next);
  }

  function handleDropReorder(targetTab: AppWorkspaceMode) {
    if (!draggingTab || draggingTab === 'dashboard' || targetTab === 'dashboard') {
      setDraggingTab(null);
      setDragOverTab(null);
      return;
    }
    const fromIndex = orderedTabsForTarget.indexOf(draggingTab);
    const toIndex = orderedTabsForTarget.indexOf(targetTab);
    setDraggingTab(null);
    setDragOverTab(null);
    if (fromIndex < 1 || toIndex < 1 || fromIndex === toIndex) return;
    const next = [...orderedTabsForTarget];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    saveTabOrderForTarget(next);
  }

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

            {/* Navigation Tab Order */}
            <div className="p-3.5 rounded-xl bg-[#0B101B] border border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <ArrowDownUp size={14} className="text-blue-400 shrink-0" />
                  <span>Navigation Tab Order</span>
                </div>

                <div className="flex items-center gap-2">
                  {isCustomTabOrder && (
                    <button
                      type="button"
                      onClick={() => saveTabOrderForTarget(defaultTabsForTarget)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-300 hover:text-white bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] transition-colors whitespace-nowrap"
                    >
                      <RotateCcw size={11} />
                      <span>Reset</span>
                    </button>
                  )}
                  <div className="flex items-center p-0.5 rounded-lg bg-[#111827] border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setTabOrderTarget('work')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        tabOrderTarget === 'work'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Briefcase size={12} />
                      <span>Work</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTabOrderTarget('hobby')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        tabOrderTarget === 'hobby'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Headphones size={12} />
                      <span>Hobby</span>
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                Drag rows or use the arrows to reorder tabs and number shortcuts (1–{orderedTabsForTarget.length}). Dashboard stays fixed first.
              </p>

              <div className="divide-y divide-white/[0.06] rounded-lg border border-white/[0.08] bg-[#111827] overflow-hidden">
                {orderedTabsForTarget.map((tabId, idx) => {
                  const isDashboard = tabId === 'dashboard';
                  const isDragTarget = dragOverTab === tabId && draggingTab !== tabId;
                  return (
                    <div
                      key={tabId}
                      draggable={!isDashboard}
                      onDragStart={(e) => {
                        if (isDashboard) {
                          e.preventDefault();
                          return;
                        }
                        setDraggingTab(tabId);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (isDashboard || !draggingTab) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverTab !== tabId) setDragOverTab(tabId);
                      }}
                      onDragLeave={() => {
                        if (dragOverTab === tabId) setDragOverTab(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropReorder(tabId);
                      }}
                      onDragEnd={() => {
                        setDraggingTab(null);
                        setDragOverTab(null);
                      }}
                      className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        isDashboard
                          ? 'bg-[#0F1624] text-slate-300'
                          : 'hover:bg-white/[0.03] cursor-grab active:cursor-grabbing'
                      } ${isDragTarget ? 'bg-blue-500/15' : ''} ${
                        draggingTab === tabId ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isDashboard ? (
                          <Lock size={13} className="text-slate-500 shrink-0" />
                        ) : (
                          <GripVertical size={13} className="text-slate-500 shrink-0" />
                        )}
                        <span className="font-mono-tabular text-[11px] text-slate-500 w-3 shrink-0">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-medium text-slate-100 truncate">
                          {WORKSPACE_TAB_LABELS[tabId]}
                        </span>
                      </div>

                      {isDashboard ? (
                        <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                          Fixed
                        </span>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx <= 1}
                            onClick={() => moveTabByOffset(idx, -1)}
                            aria-label={`Move ${WORKSPACE_TAB_LABELS[tabId]} left`}
                            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                          >
                            <ChevronUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx >= orderedTabsForTarget.length - 1}
                            onClick={() => moveTabByOffset(idx, 1)}
                            aria-label={`Move ${WORKSPACE_TAB_LABELS[tabId]} right`}
                            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/[0.08] disabled:opacity-25 disabled:pointer-events-none transition-colors"
                          >
                            <ChevronDown size={13} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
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
