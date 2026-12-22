/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RotateCcw, X } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { CalendarProvider, useCalendar } from './context/CalendarContext.tsx';
import type { EventModalState } from './modules/calendar/EventModal.tsx';
import { DashboardView } from './modules/dashboard/DashboardView.tsx';
import {
  getDefaultRewindYear,
  type RewindKind,
  type RewindYearSelection,
} from './modules/dashboard/rewindStats.ts';
import type { TaskModalState } from './modules/tasks/TaskModal.tsx';
import type {
  CalendarCategory,
  RecurrenceFrequency,
  TaskItem,
  TaskModeTag,
} from './shared/types/index.ts';
import {
  getTodayKey,
  isWorkspaceTabAllowedInMode,
  normalizeModeTabOrder,
  type PastelThemeId,
} from './shared/utils/index.ts';
import { HeaderBar, Sidebar } from './shell/index.ts';

const TimeGridView = lazy(() =>
  import('./modules/calendar/TimeGridView.tsx').then((m) => ({ default: m.TimeGridView }))
);
const MonthView = lazy(() =>
  import('./modules/calendar/MonthView.tsx').then((m) => ({ default: m.MonthView }))
);
const TasksView = lazy(() =>
  import('./modules/tasks/TasksView.tsx').then((m) => ({ default: m.TasksView }))
);
const KanbanBoardView = lazy(() =>
  import('./modules/tasks/KanbanBoardView.tsx').then((m) => ({
    default: m.KanbanBoardView,
  }))
);
const SprintsView = lazy(() =>
  import('./modules/tasks/SprintsView.tsx').then((m) => ({ default: m.SprintsView }))
);
const ExperimentsView = lazy(() =>
  import('./modules/experiments/ExperimentsView.tsx').then((m) => ({
    default: m.ExperimentsView,
  }))
);
const MusicView = lazy(() =>
  import('./modules/music/MusicView.tsx').then((m) => ({ default: m.MusicView }))
);
const WritingView = lazy(() =>
  import('./modules/writing/WritingView.tsx').then((m) => ({ default: m.WritingView }))
);
const SheetsView = lazy(() =>
  import('./modules/sheets/SheetsView.tsx').then((m) => ({ default: m.SheetsView }))
);

const EventModal = lazy(() =>
  import('./modules/calendar/EventModal.tsx').then((m) => ({ default: m.EventModal }))
);
const TaskModal = lazy(() =>
  import('./modules/tasks/TaskModal.tsx').then((m) => ({ default: m.TaskModal }))
);
const ScheduleTaskModal = lazy(() =>
  import('./modules/calendar/ScheduleTaskModal.tsx').then((m) => ({
    default: m.ScheduleTaskModal,
  }))
);
const CategoryModal = lazy(() =>
  import('./modules/calendar/CategoryModal.tsx').then((m) => ({
    default: m.CategoryModal,
  }))
);
const SettingsModal = lazy(() =>
  import('./modules/settings/SettingsModal.tsx').then((m) => ({
    default: m.SettingsModal,
  }))
);
const DataBackupModal = lazy(() =>
  import('./modules/settings/DataBackupModal.tsx').then((m) => ({
    default: m.DataBackupModal,
  }))
);
const RewindModal = lazy(() =>
  import('./modules/dashboard/RewindModal.tsx').then((m) => ({
    default: m.RewindModal,
  }))
);

function WorkspaceViewSkeleton() {
  return (
    <div className="h-full p-6 space-y-4">
      <div className="h-10 rounded-lg bg-[#111827] animate-pulse" />
      <div className="grid grid-cols-4 gap-3 h-[calc(100%-3.5rem)]">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="rounded-lg bg-[#111827]/70 border border-white/[0.05] animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

function CalendarWorkspace() {
  const {
    events,
    settings,
    settingsLoaded,
    updateSettings,
    isLoading,
    error,
    reload,
    appMode,
    workspaceMode,
    setWorkspaceMode,
    viewMode,
    setViewMode,
    anchorDate,
    goToToday,
    navigatePeriod,
    toast,
    dismissToast,
  } = useCalendar();

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(settings.sidebarDefaultOpen);
  const userToggledSidebarRef = useRef(false);
  const appliedInitialSettingsRef = useRef(false);

  useEffect(() => {
    if (!settingsLoaded || appliedInitialSettingsRef.current) return;
    appliedInitialSettingsRef.current = true;
    if (!userToggledSidebarRef.current) {
      setSidebarOpen(settings.sidebarDefaultOpen);
    }
  }, [settingsLoaded, settings.sidebarDefaultOpen]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eventModal, setEventModal] = useState<EventModalState | null>(null);
  const [taskModal, setTaskModal] = useState<TaskModalState | null>(null);
  const [schedulingTask, setSchedulingTask] = useState<TaskItem | null>(null);
  const [categoryModal, setCategoryModal] = useState<{
    open: boolean;
    editing?: CalendarCategory;
  }>({ open: false });
  const [backupOpen, setBackupOpen] = useState(false);
  const [rewindModal, setRewindModal] = useState<{
    open: boolean;
    kind: RewindKind;
    year: RewindYearSelection;
  }>({
    open: false,
    kind: 'general',
    year: getDefaultRewindYear(),
  });
  const [createAlbumSignal, setCreateAlbumSignal] = useState(0);
  const [createPactSignal, setCreatePactSignal] = useState(0);
  const [createWritingSignal, setCreateWritingSignal] = useState(0);
  const [createSheetSignal, setCreateSheetSignal] = useState(0);

  const handleSelectTheme = useCallback(
    (nextTheme: PastelThemeId) => {
      void updateSettings({ themeId: nextTheme });
    },
    [updateSettings]
  );

  const handleSelectHobbyTheme = useCallback(
    (nextTheme: PastelThemeId) => {
      void updateSettings({ hobbyThemeId: nextTheme });
    },
    [updateSettings]
  );

  const handleToggleSidebarDefault = useCallback(
    (val: boolean) => {
      void updateSettings({ sidebarDefaultOpen: val });
    },
    [updateSettings]
  );

  const openNewEvent = useCallback(
    (preset?: {
      date?: string;
      startMinutes?: number;
      endMinutes?: number;
      isAllDay?: boolean;
      title?: string;
      description?: string;
      linkedPactId?: string;
      recurrenceFrequency?: RecurrenceFrequency;
    }) => {
      setEventModal({
        mode: 'create',
        initialDate: preset?.date ?? anchorDate,
        initialStartMinutes: preset?.startMinutes ?? 540,
        initialEndMinutes: preset?.endMinutes ?? 600,
        initialIsAllDay: preset?.isAllDay,
        initialTitle: preset?.title,
        initialDescription: preset?.description,
        initialLinkedPactId: preset?.linkedPactId,
        initialRecurrenceFrequency: preset?.recurrenceFrequency,
      });
    },
    [anchorDate]
  );

  const openTaskEditor = useCallback(
    (
      task?: TaskItem,
      opts?: {
        columnId?: string;
        sprintId?: string;
        title?: string;
        description?: string;
        labels?: string[];
        linkedPactId?: string;
        initialMode?: TaskModeTag;
      }
    ) => {
      if (task) {
        setTaskModal({ mode: 'edit', task });
      } else {
        setTaskModal({
          mode: 'create',
          initialMode: opts?.initialMode ?? appMode,
          initialColumnId: opts?.columnId,
          initialSprintId: opts?.sprintId,
          initialTitle: opts?.title,
          initialDescription: opts?.description,
          initialLabels: opts?.labels,
          initialLinkedPactId: opts?.linkedPactId,
        });
      }
    },
    [appMode]
  );

  const handleSelectEvent = useCallback(
    (eventId: string, occurrenceDate: string) => {
      const target = events.find((e) => e.id === eventId);
      if (!target) return;
      setEventModal({
        mode: 'edit',
        event: target,
        occurrenceDate,
        initialDate: occurrenceDate,
        initialStartMinutes: target.startMinutes,
        initialEndMinutes: target.endMinutes,
        initialIsAllDay: target.isAllDay,
      });
    },
    [events]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (
        eventModal ||
        taskModal ||
        schedulingTask ||
        categoryModal.open ||
        backupOpen ||
        settingsOpen ||
        rewindModal.open ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      const modeTabList = normalizeModeTabOrder(
        appMode,
        appMode === 'hobby' ? settings.hobbyTabOrder : settings.workTabOrder
      );
      if (key === '0' || key === 'h') {
        e.preventDefault();
        setWorkspaceMode('dashboard');
      } else if (/^[1-7]$/.test(key)) {
        const targetTab = modeTabList[Number(key) - 1];
        if (targetTab) {
          e.preventDefault();
          setWorkspaceMode(targetTab);
        }
      } else if (key === 'n') {
        e.preventDefault();
        if (workspaceMode === 'dashboard') {
          openNewEvent({ date: getTodayKey() });
        } else if (workspaceMode === 'calendar') {
          openNewEvent();
        } else if (workspaceMode === 'music' && isWorkspaceTabAllowedInMode('music', appMode)) {
          setCreateAlbumSignal((c) => c + 1);
        } else if (workspaceMode === 'writing' && isWorkspaceTabAllowedInMode('writing', appMode)) {
          setCreateWritingSignal((c) => c + 1);
        } else if (
          workspaceMode === 'experiments' &&
          isWorkspaceTabAllowedInMode('experiments', appMode)
        ) {
          setCreatePactSignal((c) => c + 1);
        } else if (workspaceMode === 'sheets' && isWorkspaceTabAllowedInMode('sheets', appMode)) {
          setCreateSheetSignal((c) => c + 1);
        } else {
          openTaskEditor(undefined, { initialMode: appMode });
        }
      } else if (workspaceMode === 'calendar' && key === 'd') {
        e.preventDefault();
        setViewMode('day');
      } else if (workspaceMode === 'calendar' && key === 'w') {
        e.preventDefault();
        setViewMode('week');
      } else if (workspaceMode === 'calendar' && key === 'm') {
        e.preventDefault();
        setViewMode('month');
      } else if (workspaceMode === 'calendar' && key === 't') {
        e.preventDefault();
        goToToday();
      } else if (workspaceMode === 'calendar' && key === 'arrowleft') {
        e.preventDefault();
        navigatePeriod(-1);
      } else if (workspaceMode === 'calendar' && key === 'arrowright') {
        e.preventDefault();
        navigatePeriod(1);
      } else if (e.key === '/') {
        e.preventDefault();
        setSidebarOpen(true);
        window.setTimeout(() => {
          document.getElementById('calendar-search')?.focus();
        }, 20);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    appMode,
    eventModal,
    taskModal,
    schedulingTask,
    categoryModal.open,
    backupOpen,
    settingsOpen,
    rewindModal.open,
    workspaceMode,
    setWorkspaceMode,
    setViewMode,
    goToToday,
    openNewEvent,
    openTaskEditor,
    navigatePeriod,
    settings.workTabOrder,
    settings.hobbyTabOrder,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#090D16] text-slate-50 overflow-hidden">
      <HeaderBar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => {
          userToggledSidebarRef.current = true;
          setSidebarOpen((s) => !s);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenRewind={(kind) =>
          setRewindModal({
            open: true,
            kind,
            year: getDefaultRewindYear(),
          })
        }
        onPrimaryCreate={() => {
          if (workspaceMode === 'dashboard') {
            openNewEvent({ date: getTodayKey() });
          } else if (workspaceMode === 'calendar') {
            openNewEvent();
          } else if (workspaceMode === 'music') {
            setCreateAlbumSignal((c) => c + 1);
          } else if (workspaceMode === 'writing') {
            setCreateWritingSignal((c) => c + 1);
          } else if (workspaceMode === 'experiments') {
            setCreatePactSignal((c) => c + 1);
          } else if (workspaceMode === 'sheets') {
            setCreateSheetSignal((c) => c + 1);
          } else {
            openTaskEditor();
          }
        }}
      />

      <div className="flex-1 flex min-h-0 relative">
        {sidebarOpen && (
          <div className="hidden md:block h-full">
            <Sidebar
              onOpenNewEvent={(p) => openNewEvent(p)}
              onOpenCategoryModal={(cat) =>
                setCategoryModal({ open: true, editing: cat })
              }
              onOpenBackupModal={() => setBackupOpen(true)}
              onSelectEvent={handleSelectEvent}
              onSelectTask={(t) => openTaskEditor(t)}
            />
          </div>
        )}

        {sidebarOpen && (
          <div className="md:hidden fixed inset-0 z-40 flex">
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="relative z-10 h-full">
              <Sidebar
                onOpenNewEvent={(p) => {
                  setSidebarOpen(false);
                  openNewEvent(p);
                }}
                onOpenCategoryModal={(cat) =>
                  setCategoryModal({ open: true, editing: cat })
                }
                onOpenBackupModal={() => setBackupOpen(true)}
                onSelectEvent={(id, occ) => {
                  setSidebarOpen(false);
                  handleSelectEvent(id, occ);
                }}
                onSelectTask={(t) => {
                  setSidebarOpen(false);
                  openTaskEditor(t);
                }}
              />
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 h-full relative">
          {isLoading ? (
            <div className="h-full p-6 space-y-4">
              <div className="h-10 rounded-lg bg-[#111827] animate-pulse" />
              <div className="grid grid-cols-7 gap-3 h-[calc(100%-3.5rem)]">
                {Array.from({ length: 7 }, (_, i) => (
                  <div
                    key={i}
                    className="rounded-lg bg-[#111827]/70 border border-white/[0.05] animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
              <p className="text-sm font-medium text-rose-300">{error}</p>
              <button
                type="button"
                onClick={() => reload()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
              >
                <RotateCcw size={14} />
                <span>Retry Connection</span>
              </button>
            </div>
          ) : workspaceMode === 'dashboard' ? (
            <DashboardView
              onOpenNewEvent={(p) => openNewEvent(p)}
              onSelectEvent={handleSelectEvent}
              onOpenTaskModal={(t) => openTaskEditor(t)}
              onScheduleTask={(t) => setSchedulingTask(t)}
            />
          ) : (
            <Suspense fallback={<WorkspaceViewSkeleton />}>
              {workspaceMode === 'tasks' ? (
                <TasksView
                  onOpenTaskModal={(t) =>
                    openTaskEditor(t, { initialMode: appMode })
                  }
                  onScheduleTask={(t) => setSchedulingTask(t)}
                />
              ) : workspaceMode === 'board' && appMode === 'work' ? (
                <KanbanBoardView
                  onOpenTaskModal={(t, colId) =>
                    openTaskEditor(t, { columnId: colId, initialMode: 'work' })
                  }
                  onScheduleTask={(t) => setSchedulingTask(t)}
                />
              ) : workspaceMode === 'sprints' && appMode === 'work' ? (
                <SprintsView
                  onOpenTaskModal={(t, sprintId) =>
                    openTaskEditor(t, { sprintId, initialMode: 'work' })
                  }
                  onScheduleTask={(t) => setSchedulingTask(t)}
                />
              ) : workspaceMode === 'music' && appMode === 'hobby' ? (
                <MusicView
                  createAlbumSignal={createAlbumSignal}
                  onScheduleListen={(preset) =>
                    openNewEvent({
                      date: anchorDate,
                      startMinutes: 1080,
                      endMinutes: 1140,
                      title: preset.title,
                      description: preset.description,
                    })
                  }
                  onCreateListenTask={(preset) =>
                    openTaskEditor(undefined, {
                      title: preset.title,
                      description: preset.description,
                      labels: preset.labels,
                      initialMode: 'hobby',
                    })
                  }
                />
              ) : workspaceMode === 'writing' && appMode === 'hobby' ? (
                <WritingView
                  createProjectSignal={createWritingSignal}
                  onScheduleWritingSession={(preset) =>
                    openNewEvent({
                      date: anchorDate,
                      startMinutes: 1140,
                      endMinutes: 1200,
                      title: preset.title,
                      description: preset.description,
                    })
                  }
                />
              ) : workspaceMode === 'experiments' && appMode === 'work' ? (
                <ExperimentsView
                  createPactSignal={createPactSignal}
                  onSchedulePact={(pact) =>
                    openNewEvent({
                      date: pact.startDate || anchorDate,
                      startMinutes: 540,
                      endMinutes: 570,
                      title: pact.statement,
                      description: [pact.purposefulWhy, pact.hypothesis]
                        .filter(Boolean)
                        .join('\n'),
                      linkedPactId: pact.id,
                      recurrenceFrequency: pact.frequency,
                    })
                  }
                  onCreatePactTask={(pact) =>
                    openTaskEditor(undefined, {
                      title: pact.statement,
                      description: [pact.purposefulWhy, pact.hypothesis]
                        .filter(Boolean)
                        .join('\n'),
                      labels: ['tiny-experiment', pact.kairosMode],
                      linkedPactId: pact.id,
                      initialMode: 'work',
                    })
                  }
                />
              ) : workspaceMode === 'sheets' && appMode === 'work' ? (
                <SheetsView createSignal={createSheetSignal} />
              ) : viewMode === 'month' ? (
                <MonthView
                  onCreateOnDate={(dateKey) => openNewEvent({ date: dateKey })}
                  onSelectEvent={handleSelectEvent}
                  onSelectTask={(t) => openTaskEditor(t)}
                />
              ) : (
                <TimeGridView
                  mode={viewMode}
                  onCreateRange={(preset) => openNewEvent(preset)}
                  onSelectEvent={handleSelectEvent}
                  onSelectTask={(t) => openTaskEditor(t)}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-lg border shadow-xl text-xs font-medium ${
            toast.tone === 'error'
              ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
              : 'bg-[#141C2B] border-white/[0.12] text-slate-100'
          }`}
        >
          <span>{toast.message}</span>
          {toast.undoLabel && toast.onUndo && (
            <button
              type="button"
              onClick={async () => {
                const undoFn = toast.onUndo;
                dismissToast();
                await undoFn?.();
              }}
              className="text-blue-400 hover:text-blue-300 font-semibold"
            >
              {toast.undoLabel}
            </button>
          )}
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <Suspense fallback={null}>
        {eventModal && (
          <EventModal
            state={eventModal}
            onClose={() => setEventModal(null)}
            onOpenLinkedTask={(t) => openTaskEditor(t)}
          />
        )}
        {taskModal && (
          <TaskModal
            state={taskModal}
            onClose={() => setTaskModal(null)}
            onRequestSchedule={(t) => setSchedulingTask(t)}
          />
        )}
        {schedulingTask && (
          <ScheduleTaskModal
            task={schedulingTask}
            defaultDate={anchorDate}
            onClose={() => setSchedulingTask(null)}
          />
        )}
        {categoryModal.open && (
          <CategoryModal
            open={categoryModal.open}
            editingCategory={categoryModal.editing}
            onClose={() => setCategoryModal({ open: false })}
          />
        )}
        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            themeId={settings.themeId}
            onSelectTheme={handleSelectTheme}
            hobbyThemeId={settings.hobbyThemeId}
            onSelectHobbyTheme={handleSelectHobbyTheme}
            sidebarDefaultOpen={settings.sidebarDefaultOpen}
            onToggleSidebarDefault={handleToggleSidebarDefault}
            onOpenBackup={() => setBackupOpen(true)}
            onOpenRewind={(kind, year) =>
              setRewindModal({
                open: true,
                kind,
                year: year ?? getDefaultRewindYear(),
              })
            }
            onClose={() => setSettingsOpen(false)}
          />
        )}
        {backupOpen && (
          <DataBackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
        )}
        {rewindModal.open && (
          <RewindModal
            open={rewindModal.open}
            kind={rewindModal.kind}
            year={rewindModal.year}
            onChangeKind={(kind) =>
              setRewindModal((prev) => ({ ...prev, kind }))
            }
            onChangeYear={(year) =>
              setRewindModal((prev) => ({ ...prev, year }))
            }
            onClose={() =>
              setRewindModal((prev) => ({ ...prev, open: false }))
            }
          />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <CalendarProvider>
      <CalendarWorkspace />
    </CalendarProvider>
  );
}
