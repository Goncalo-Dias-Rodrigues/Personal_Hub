/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { RotateCcw, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CategoryModal } from './components/CategoryModal';
import { DataBackupModal } from './components/DataBackupModal';
import { EventModal } from './components/EventModal';
import type { EventModalState } from './components/EventModal';
import { HeaderBar } from './components/HeaderBar';
import { MonthView } from './components/MonthView';
import { Sidebar } from './components/Sidebar';
import { TimeGridView } from './components/TimeGridView';
import { CalendarProvider, useCalendar } from './context/CalendarContext';
import type { CalendarCategory } from './types/calendar';

function CalendarWorkspace() {
  const {
    events,
    isLoading,
    error,
    reload,
    viewMode,
    setViewMode,
    anchorDate,
    goToToday,
    navigatePeriod,
    toast,
    dismissToast,
  } = useCalendar();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [eventModal, setEventModal] = useState<EventModalState | null>(null);
  const [categoryModal, setCategoryModal] = useState<{
    open: boolean;
    editing?: CalendarCategory;
  }>({ open: false });
  const [backupOpen, setBackupOpen] = useState(false);

  const openNewEvent = useCallback(
    (preset?: {
      date?: string;
      startMinutes?: number;
      endMinutes?: number;
      isAllDay?: boolean;
    }) => {
      setEventModal({
        mode: 'create',
        initialDate: preset?.date ?? anchorDate,
        initialStartMinutes: preset?.startMinutes ?? 540,
        initialEndMinutes: preset?.endMinutes ?? 600,
        initialIsAllDay: preset?.isAllDay,
      });
    },
    [anchorDate]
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
      if (eventModal || categoryModal.open || backupOpen) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'd') {
        e.preventDefault();
        setViewMode('day');
      } else if (key === 'w') {
        e.preventDefault();
        setViewMode('week');
      } else if (key === 'm') {
        e.preventDefault();
        setViewMode('month');
      } else if (key === 't') {
        e.preventDefault();
        goToToday();
      } else if (key === 'n') {
        e.preventDefault();
        openNewEvent();
      } else if (key === 'arrowleft') {
        e.preventDefault();
        navigatePeriod(-1);
      } else if (key === 'arrowright') {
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
    categoryModal.open,
    backupOpen,
    setViewMode,
    goToToday,
    openNewEvent,
    navigatePeriod,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#090D16] text-slate-50 overflow-hidden">
      <HeaderBar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((s) => !s)}
        onNewEvent={() => openNewEvent()}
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
            />
          </div>
        )}

        {/* Mobile Overlay Sidebar */}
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
          ) : viewMode === 'month' ? (
            <MonthView
              onCreateOnDate={(dateKey) => openNewEvent({ date: dateKey })}
              onSelectEvent={handleSelectEvent}
            />
          ) : (
            <TimeGridView
              mode={viewMode}
              onCreateRange={(preset) => openNewEvent(preset)}
              onSelectEvent={handleSelectEvent}
            />
          )}
        </main>
      </div>

      {/* Action Feedback & Undo Toast */}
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

      <EventModal state={eventModal} onClose={() => setEventModal(null)} />
      <CategoryModal
        open={categoryModal.open}
        editingCategory={categoryModal.editing}
        onClose={() => setCategoryModal({ open: false })}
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
