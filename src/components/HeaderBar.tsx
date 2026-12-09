import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Minus,
  PanelLeft,
  Plus,
  Settings,
  Square,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCalendar } from '../context/CalendarContext';
import type {
  AppWorkspaceMode,
  CalendarViewMode,
} from '../types/calendar';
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
  getAppVersion?: () => Promise<string>;
  restartAndInstallUpdate?: () => Promise<void>;
  onUpdateDownloaded?: (cb: (info: { version?: string }) => void) => () => void;
}

function getDesktopBridge(): TempoDesktopBridge | undefined {
  return (window as unknown as { tempoDesktop?: TempoDesktopBridge }).tempoDesktop;
}

interface HeaderBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onPrimaryCreate: () => void;
  onOpenSettings: () => void;
}

const MODE_TABS: { id: AppWorkspaceMode; label: string; featured?: boolean }[] = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'board', label: 'Board' },
  { id: 'dashboard', label: 'Dashboard', featured: true },
  { id: 'sprints', label: 'Sprints' },
  { id: 'music', label: 'Music' },
  { id: 'experiments', label: 'Experiments' },
];

const CALENDAR_VIEWS: { id: CalendarViewMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

export function HeaderBar({
  sidebarOpen,
  onToggleSidebar,
  onPrimaryCreate,
  onOpenSettings,
}: HeaderBarProps) {
  const {
    workspaceMode,
    setWorkspaceMode,
    viewMode,
    setViewMode,
    anchorDate,
    goToToday,
    navigatePeriod,
    showDueTasksOnCalendar,
    setShowDueTasksOnCalendar,
  } = useCalendar();

  const desktop = getDesktopBridge();
  const isElectronWindow = Boolean(desktop?.isDesktop);
  const [isMaximized, setIsMaximized] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const [readyUpdateVersion, setReadyUpdateVersion] = useState<string | null>(null);

  useEffect(() => {
    if (!desktop?.isDesktop) return;
    desktop.isMaximized?.().then(setIsMaximized).catch(() => {});
    desktop.getAppVersion?.().then(setAppVersion).catch(() => {});
    const unsubMax = desktop.onMaximizedChange?.(setIsMaximized);
    const unsubUpdate = desktop.onUpdateDownloaded?.((info) => {
      setReadyUpdateVersion(info?.version || 'new');
    });
    return () => {
      unsubMax?.();
      unsubUpdate?.();
    };
  }, [desktop]);

  return (
    <div className="shrink-0 bg-[#0B101B] border-b border-white/[0.08] select-none">
      {/* Native Electron Desktop Window Titlebar (only inside Electron window) */}
      {isElectronWindow && (
        <div className="h-8 px-3 flex items-center justify-between border-b border-white/[0.06] bg-[#060910] electron-drag">
          <div className="flex items-center gap-2">
            <AppLogo size={16} />
            <span className="font-display text-xs font-medium text-slate-300 tracking-wide">
              Tempo
            </span>
            {appVersion && (
              <span className="font-mono-tabular text-[10px] text-slate-500">
                v{appVersion}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 electron-no-drag">
            {readyUpdateVersion && (
              <button
                type="button"
                onClick={() => desktop?.restartAndInstallUpdate?.()}
                className="mr-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 font-mono-tabular text-[10px] font-medium text-emerald-200 transition-colors"
              >
                <Download size={10} />
                <span>Update v{readyUpdateVersion} ready · Restart</span>
              </button>
            )}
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

      {/* Top Bar Contract: Zone 1 (Brand) — Zone 2 (4 Workspace Modes) — Zone 3 (1 Primary CTA) */}
      <header className="h-14 px-4 flex items-center justify-between gap-4 lg:gap-8">
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <PanelLeft size={17} />
          </button>

          <button
            type="button"
            onClick={() => setWorkspaceMode('dashboard')}
            className="flex items-center gap-2.5 shrink-0 text-left hover:opacity-90 transition-opacity"
          >
            <AppLogo size={26} />
            <span className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              Tempo
            </span>
          </button>
        </div>

        <nav
          aria-label="Workspace modes"
          className="flex items-center gap-3.5 lg:gap-6 shrink-0"
        >
          {MODE_TABS.map((tab) => {
            const active = workspaceMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setWorkspaceMode(tab.id)}
                className={`relative py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  tab.featured
                    ? `font-display text-base lg:text-[17px] font-bold tracking-tight px-1.5 ${
                        active
                          ? 'text-white'
                          : 'text-slate-200 hover:text-white'
                      }`
                    : `text-sm font-medium ${
                        active
                          ? 'text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    className={`absolute inset-x-0 -bottom-[15px] h-[2px] rounded-full ${
                      tab.featured ? 'bg-blue-400' : 'bg-blue-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrimaryCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus size={15} />
            <span>
              {workspaceMode === 'calendar' || workspaceMode === 'dashboard'
                ? 'New Event'
                : workspaceMode === 'music'
                  ? 'New Album'
                  : workspaceMode === 'experiments'
                    ? 'New Pact'
                    : 'New Task'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings & Color Theme"
            className="p-2 rounded-lg text-slate-300 hover:text-white bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] transition-colors shrink-0"
          >
            <Settings size={15} />
          </button>
        </div>
      </header>

      {/* Calendar Sub-Toolbar (shown only in Calendar mode) */}
      {workspaceMode === 'calendar' && (
        <div className="h-11 px-4 border-t border-white/[0.06] bg-[#0D1320] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={goToToday}
                className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-200 bg-[#141C2B] hover:bg-[#1C273C] border border-white/[0.08] transition-colors whitespace-nowrap shrink-0"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(-1)}
                aria-label="Previous period"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => navigatePeriod(1)}
                aria-label="Next period"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            <h1 className="font-display text-sm font-semibold text-slate-100 truncate">
              {formatPeriodTitle(anchorDate, viewMode)}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowDueTasksOnCalendar(!showDueTasksOnCalendar)}
              aria-pressed={showDueTasksOnCalendar}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap shrink-0 ${
                showDueTasksOnCalendar
                  ? 'bg-blue-500/15 border-blue-400/40 text-blue-200'
                  : 'bg-[#141C2B] border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              <CheckSquare size={12} />
              <span>Due Tasks</span>
            </button>

            <div
              role="tablist"
              aria-label="Calendar view"
              className="flex items-center p-0.5 rounded-lg bg-[#141C2B] border border-white/[0.08] shrink-0"
            >
              {CALENDAR_VIEWS.map((tab) => {
                const active = viewMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setViewMode(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
        </div>
      )}
    </div>
  );
}
