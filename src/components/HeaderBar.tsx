import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  PanelLeft,
  Plus,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCalendar } from '../context/CalendarContext';
import type { CalendarViewMode } from '../types/calendar';
import { formatPeriodTitle } from '../utils/dateUtils';
import { AppLogo } from './AppLogo';

interface TempoDesktopBridge {
  isDesktop?: boolean;
  platform?: string;
  minimize?: () => Promise<void>;
  toggleMaximize?: () => Promise<boolean>;
  close?: () => Promise<void>;
  isMaximized?: () => Promise<boolean>;
  onMaximizedChange?: (cb: (isMaximized: boolean) => void) => () => void;
}

function getDesktopBridge(): TempoDesktopBridge | undefined {
  return (window as unknown as { tempoDesktop?: TempoDesktopBridge }).tempoDesktop;
}

interface HeaderBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onNewEvent: () => void;
}

const VIEW_TABS: { id: CalendarViewMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

export function HeaderBar({
  sidebarOpen,
  onToggleSidebar,
  onNewEvent,
}: HeaderBarProps) {
  const {
    viewMode,
    setViewMode,
    anchorDate,
    goToToday,
    navigatePeriod,
  } = useCalendar();

  const desktop = getDesktopBridge();
  const isElectronWindow = Boolean(desktop?.isDesktop);
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!desktop?.isDesktop) return;
    desktop.isMaximized?.().then(setIsMaximized).catch(() => {});
    const unsub = desktop.onMaximizedChange?.(setIsMaximized);
    return () => {
      unsub?.();
    };
  }, [desktop]);

  return (
    <div className="shrink-0 bg-[#0B101B] border-b border-white/[0.08] select-none">
      {/* Native Electron Desktop Window Titlebar (only rendered inside Electron window) */}
      {isElectronWindow && (
        <div className="h-8 px-3 flex items-center justify-between border-b border-white/[0.06] bg-[#060910] electron-drag">
          <div className="flex items-center gap-2">
            <AppLogo size={16} />
            <span className="font-display text-xs font-medium text-slate-300 tracking-wide">
              Tempo
            </span>
          </div>
          <div className="flex items-center electron-no-drag">
            <button
              type="button"
              onClick={() => desktop?.minimize?.()}
              aria-label="Minimize window"
              className="w-8 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] rounded transition-colors"
            >
              <Minus size={13} />
            </button>
            <button
              type="button"
              onClick={() => desktop?.toggleMaximize?.()}
              aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
              className="w-8 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] rounded transition-colors"
            >
              {isMaximized ? <Copy size={11} /> : <Square size={11} />}
            </button>
            <button
              type="button"
              onClick={() => desktop?.close?.()}
              aria-label="Close window"
              className="w-8 h-7 flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-600 rounded transition-colors"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {/* Workspace 3-Zone Top Header */}
      <header className="h-14 px-4 flex items-center justify-between gap-8">
        {/* Zone 1: Brand & Sidebar Toggle */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <PanelLeft size={17} />
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <AppLogo size={26} />
            <span className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              Tempo
            </span>
          </div>
        </div>

        {/* Zone 2: Navigation & Day / Week / Month Switcher */}
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={goToToday}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(-1)}
              aria-label="Previous period"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => navigatePeriod(1)}
              aria-label="Next period"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <h1 className="font-display text-sm sm:text-base font-semibold text-slate-100 truncate hidden md:block">
            {formatPeriodTitle(anchorDate, viewMode)}
          </h1>

          <div
            role="tablist"
            aria-label="Calendar view"
            className="flex items-center p-1 rounded-lg bg-[#141C2B] border border-white/[0.08] shrink-0"
          >
            {VIEW_TABS.map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.id)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewEvent}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus size={15} />
            <span>New Event</span>
          </button>
        </div>
      </header>
    </div>
  );
}
