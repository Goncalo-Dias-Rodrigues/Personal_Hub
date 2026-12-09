/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CategoryModal } from './components/CategoryModal';
import { DashboardView } from './components/DashboardView';
import { DataBackupModal } from './components/DataBackupModal';
import { EventModal } from './components/EventModal';
import type { EventModalState } from './components/EventModal';
import { ExperimentsView } from './components/ExperimentsView';
import { HeaderBar } from './components/HeaderBar';
import { KanbanBoardView } from './components/KanbanBoardView';
import { MonthView } from './components/MonthView';
import { MusicView } from './components/MusicView';
import { ScheduleTaskModal } from './components/ScheduleTaskModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { SprintsView } from './components/SprintsView';
import { TaskModal } from './components/TaskModal';
import type { TaskModalState } from './components/TaskModal';
import { TasksView } from './components/TasksView';
import { TimeGridView } from './components/TimeGridView';
import { CalendarProvider, useCalendar } from './context/CalendarContext';
import type {
  CalendarCategory,
  RecurrenceFrequency,
  TaskItem,
} from './types/calendar';
import { getTodayKey } from './utils/dateUtils';
import {
  applyThemeToDocument,
  getSavedThemeId,
  saveAndApplyTheme,
  type PastelThemeId,
} from './utils/themes';

function CalendarWorkspace() {
  const {
    events,
    isLoading,
    error,
    reload,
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

  const [sidebarDefaultOpen, setSidebarDefaultOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('tempo-sidebar-default-open') === 'true';
    } catch {
      return false;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('tempo-sidebar-default-open') === 'true';
    } catch {
      return false;
    }
  });
  const [themeId, setThemeId] = useState<PastelThemeId>(() => {
    const initial = getSavedThemeId();
    applyThemeToDocument(initial);
    return initial;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eventModal, setEventModal] = useState<EventModalState | null>(null);
  const [taskModal, setTaskModal] = useState<TaskModalState | null>(null);
  const [schedulingTask, setSchedulingTask] = useState<TaskItem | null>(null);
  const [categoryModal, setCategoryModal] = useState<{
    open: boolean;
    editing?: CalendarCategory;
  }>({ open: false });
  const [backupOpen, setBackupOpen] = useState(false);
  const [createAlbumSignal, setCreateAlbumSignal] = useState(0);
  const [createPactSignal, setCreatePactSignal] = useState(0);

  const handleSelectTheme = useCallback((nextTheme: PastelThemeId) => {
    setThemeId(nextTheme);
    saveAndApplyTheme(nextTheme);
  }, []);

  const handleToggleSidebarDefault = useCallback((val: boolean) => {
    setSidebarDefaultOpen(val);
    try {
      window.localStorage.setItem('tempo-sidebar-default-open', val ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, []);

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
      }
    ) => {
      if (task) {
        setTaskModal({ mode: 'edit', task });
      } else {
        setTaskModal({
          mode: 'create',
          initialColumnId: opts?.columnId,
          initialSprintId: opts?.sprintId,
          initialTitle: opts?.title,
          initialDescription: opts?.description,
          initialLabels: opts?.labels,
          initialLinkedPactId: opts?.linkedPactId,
        });
      }
    },
    []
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
        settingsOpen
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === '0' || key === 'h') {
        e.preventDefault();
        setWorkspaceMode('dashboard');
      } else if (key === '1') {
        e.preventDefault();
        setWorkspaceMode('calendar');
      } else if (key === '2') {
        e.preventDefault();
        setWorkspaceMode('tasks');
      } else if (key === '3') {
        e.preventDefault();
        setWorkspaceMode('board');
      } else if (key === '4') {
        e.preventDefault();
        setWorkspaceMode('sprints');
      } else if (key === '5') {
        e.preventDefault();
        setWorkspaceMode('music');
      } else if (key === '6') {
        e.preventDefault();
        setWorkspaceMode('experiments');
      } else if (key === 'n') {
        e.preventDefault();
        if (workspaceMode === 'dashboard') {
          openNewEvent({ date: getTodayKey() });
        } else if (workspaceMode === 'calendar') {
          openNewEvent();
        } else if (workspaceMode === 'music') {
          setCreateAlbumSignal((c) => c + 1);
        } else if (workspaceMode === 'experiments') {
          setCreatePactSignal((c) => c + 1);
        } else {
          openTaskEditor();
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
    eventModal,
    taskModal,
    schedulingTask,
    categoryModal.open,
    backupOpen,
    settingsOpen,
    workspaceMode,
    setWorkspaceMode,
    setViewMode,
    goToToday,
    openNewEvent,
    openTaskEditor,
    navigatePeriod,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#090D16] text-slate-50 overflow-hidden">
      <HeaderBar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((s) => !s)}
        onOpenSettings={() => setSettingsOpen(true)}
        onPrimaryCreate={() => {
          if (workspaceMode === 'dashboard') {
            openNewEvent({ date: getTodayKey() });
          } else if (workspaceMode === 'calendar') {
            openNewEvent();
          } else if (workspaceMode === 'music') {
            setCreateAlbumSignal((c) => c + 1);
          } else if (workspaceMode === 'experiments') {
            setCreatePactSignal((c) => c + 1);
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
          ) : workspaceMode === 'tasks' ? (
            <TasksView
              onOpenTaskModal={(t) => openTaskEditor(t)}
              onScheduleTask={(t) => setSchedulingTask(t)}
            />
          ) : workspaceMode === 'board' ? (
            <KanbanBoardView
              onOpenTaskModal={(t, colId) =>
                openTaskEditor(t, { columnId: colId })
              }
              onScheduleTask={(t) => setSchedulingTask(t)}
            />
          ) : workspaceMode === 'sprints' ? (
            <SprintsView
              onOpenTaskModal={(t, sprintId) =>
                openTaskEditor(t, { sprintId })
              }
              onScheduleTask={(t) => setSchedulingTask(t)}
            />
          ) : workspaceMode === 'music' ? (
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
                  })
                }
              />
            ) : workspaceMode === 'experiments' ? (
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
                  })
                }
              />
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

      <EventModal
        state={eventModal}
        onClose={() => setEventModal(null)}
        onOpenLinkedTask={(t) => openTaskEditor(t)}
      />
      <TaskModal
        state={taskModal}
        onClose={() => setTaskModal(null)}
        onRequestSchedule={(t) => setSchedulingTask(t)}
      />
      <ScheduleTaskModal
        task={schedulingTask}
        defaultDate={anchorDate}
        onClose={() => setSchedulingTask(null)}
      />
      <CategoryModal
        open={categoryModal.open}
        editingCategory={categoryModal.editing}
        onClose={() => setCategoryModal({ open: false })}
      />
      <SettingsModal
        open={settingsOpen}
        themeId={themeId}
        onSelectTheme={handleSelectTheme}
        sidebarDefaultOpen={sidebarDefaultOpen}
        onToggleSidebarDefault={handleToggleSidebarDefault}
        onOpenBackup={() => setBackupOpen(true)}
        onClose={() => setSettingsOpen(false)}
      />
      <DataBackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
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
