import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  History,
  Minus,
  PanelLeft,
  Plus,
  Settings,
  Square,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useCalendar } from '../context/CalendarContext.tsx';
import type {
  AppMode,
  AppWorkspaceMode,
  CalendarViewMode,
} from '../shared/types/index.ts';
import { formatPeriodTitle } from '../shared/utils/dateUtils.ts';
import { isDecemberMonth, type RewindKind } from '../modules/dashboard/rewindStats.ts';
import {
  WORKSPACE_TAB_LABELS,
  normalizeModeTabOrder,
} from '../shared/utils/taskMode.ts';
import { AppLogo } from '../shared/components/AppLogo.tsx';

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
  onOpenRewind: (kind: RewindKind) => void;
  onOpenSettings: () => void;
}

interface ModeTabDef {
  id: AppWorkspaceMode;
  label: string;
  featured?: boolean;
}

function getTabsForMode(
  mode: AppMode,
  workTabOrder?: readonly string[] | null,
  hobbyTabOrder?: readonly string[] | null
): ModeTabDef[] {
  const orderedIds = normalizeModeTabOrder(
    mode,
    mode === 'hobby' ? hobbyTabOrder : workTabOrder
  );
  return orderedIds.map((id) => ({
    id,
    label: WORKSPACE_TAB_LABELS[id],
    featured: id === 'dashboard',
  }));
}

const CALENDAR_VIEWS: { id: CalendarViewMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

export function HeaderBar({
  sidebarOpen,
  onToggleSidebar,
  onPrimaryCreate,
  onOpenRewind,
  onOpenSettings,
}: HeaderBarProps) {
  const {
    appMode,
    setAppMode,
    workspaceMode,
    setWorkspaceMode,
    viewMode,
    setViewMode,
    anchorDate,
    goToToday,
    navigatePeriod,
    showDueTasksOnCalendar,
    setShowDueTasksOnCalendar,
    settings,
  } = useCalendar();

  const showDecemberRewind = isDecemberMonth();
  const desktop = getDesktopBridge();
  const isElectronWindow = Boolean(desktop?.isDesktop);
  const [isMaximized, setIsMaximized] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const [readyUpdateVersion, setReadyUpdateVersion] = useState<string | null>(null);
  const [compactActions, setCompactActions] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const leftZoneRef = useRef<HTMLDivElement | null>(null);
  const expandedActionsMeasureRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Partial<Record<AppWorkspaceMode, HTMLButtonElement | null>>>({});
  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    animate: boolean;
  } | null>(null);

  const prevModeRef = useRef<AppMode>(appMode);
  const [cubeAnim, setCubeAnim] = useState<{
    seq: number;
    exitingMode: AppMode;
    exitingTab: AppWorkspaceMode;
  } | null>(null);
  const prevTabRef = useRef<AppWorkspaceMode>(workspaceMode);

  const activeTabs = useMemo(
    () => getTabsForMode(appMode, settings.workTabOrder, settings.hobbyTabOrder),
    [appMode, settings.workTabOrder, settings.hobbyTabOrder]
  );

  const primaryCreateLabel = useMemo(() => {
    if (workspaceMode === 'calendar' || workspaceMode === 'dashboard') {
      return 'New Event';
    }
    if (workspaceMode === 'music') return 'New Album';
    if (workspaceMode === 'writing') return 'New Story';
    if (workspaceMode === 'experiments') return 'New Pact';
    if (workspaceMode === 'sheets') return 'New Movement';
    return appMode === 'hobby' ? 'New Hobby Task' : 'New Task';
  }, [workspaceMode, appMode]);

  const rewindLabel = workspaceMode === 'music' ? 'Music Rewind' : 'Rewind';

  useEffect(() => {
    if (prevModeRef.current !== appMode) {
      const exitingMode = prevModeRef.current;
      const exitingTab = prevTabRef.current;
      prevModeRef.current = appMode;
      setCubeAnim((curr) => ({
        seq: (curr?.seq ?? 0) + 1,
        exitingMode,
        exitingTab,
      }));
      const timer = window.setTimeout(() => {
        setCubeAnim(null);
      }, 340);
      return () => window.clearTimeout(timer);
    }
    prevTabRef.current = workspaceMode;
  }, [appMode, workspaceMode]);

  useEffect(() => {
    prevTabRef.current = workspaceMode;
  }, [workspaceMode]);

  const syncIndicator = useCallback(
    (animate: boolean) => {
      const btn = tabRefs.current[workspaceMode];
      if (!btn) return;
      setIndicatorStyle({
        left: btn.offsetLeft,
        top: btn.offsetTop,
        width: btn.offsetWidth,
        height: btn.offsetHeight,
        animate,
      });
    },
    [workspaceMode]
  );

  useLayoutEffect(() => {
    syncIndicator(indicatorStyle !== null && cubeAnim === null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceMode, appMode, activeTabs]);

  const evaluateActionCompaction = useCallback(() => {
    const headerEl = headerRef.current;
    const leftEl = leftZoneRef.current;
    const navEl = navRef.current;
    const measureEl = expandedActionsMeasureRef.current;
    if (!headerEl || !leftEl || !navEl || !measureEl) return;

    const style = window.getComputedStyle(headerEl);
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padRight = parseFloat(style.paddingRight) || 0;
    const columnGap = parseFloat(style.columnGap) || 20;

    const availableWidth = headerEl.clientWidth - padLeft - padRight;
    const leftWidth = leftEl.offsetWidth;
    const navWidth = Math.max(navEl.offsetWidth, navEl.scrollWidth) + 4;
    const expandedActionsWidth = measureEl.offsetWidth;

    const tabBarReachesButtons =
      leftWidth + columnGap + navWidth + columnGap + expandedActionsWidth >=
      availableWidth;

    setCompactActions((prev) =>
      prev === tabBarReachesButtons ? prev : tabBarReachesButtons
    );
  }, []);

  const isCubeAnimating = cubeAnim !== null;

  useLayoutEffect(() => {
    evaluateActionCompaction();
  }, [
    evaluateActionCompaction,
    activeTabs,
    showDecemberRewind,
    primaryCreateLabel,
    rewindLabel,
    isCubeAnimating,
  ]);

  useEffect(() => {
    const headerEl = headerRef.current;
    const navEl = navRef.current;
    if (!headerEl) return;

    let cancelled = false;
    const run = () => {
      if (!cancelled) evaluateActionCompaction();
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        syncIndicator(false);
        run();
      });
      ro.observe(headerEl);
      if (navEl) ro.observe(navEl);
      if (leftZoneRef.current) ro.observe(leftZoneRef.current);
      if (expandedActionsMeasureRef.current) {
        ro.observe(expandedActionsMeasureRef.current);
      }
    } else {
      window.addEventListener('resize', run);
    }

    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(run);
    }

    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', run);
    };
  }, [syncIndicator, evaluateActionCompaction, appMode, isCubeAnimating]);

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
    <div className="shrink-0 bg-[#0B101B] border-b border-white/[0.08] select-none transition-colors duration-200">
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

      {/* Top Bar Contract: Left-anchored stationary tabs cleanly separated from the Tempo brand switcher */}
      <header
        ref={headerRef}
        className="relative h-14 px-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-5 lg:gap-7"
      >
        <div
          ref={leftZoneRef}
          className="flex items-center gap-2 sm:gap-2.5 shrink-0"
        >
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
            onClick={() => setAppMode(appMode === 'work' ? 'hobby' : 'work')}
            aria-label={
              appMode === 'work'
                ? 'Tempo — Working Mode active. Click to switch to Hobby Mode.'
                : 'Tempo — Hobby Mode active. Click to switch to Working Mode.'
            }
            title={
              appMode === 'work'
                ? 'Switch to Hobby Mode'
                : 'Switch to Working Mode'
            }
            className="group flex items-center gap-2.5 py-1 pr-1.5 rounded-lg text-left transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 shrink-0"
          >
            <span className="shrink-0">
              <AppLogo size={28} />
            </span>
            <span className="flex flex-col items-start justify-center leading-none">
              <span className="font-display text-[16px] font-bold tracking-tight text-slate-50 leading-none whitespace-nowrap">
                Tempo
              </span>
              <span
                key={appMode}
                className="tempo-brand-sub-flip mt-1 inline-flex items-center gap-1 text-[11px] leading-none whitespace-nowrap"
              >
                <span
                  className={
                    appMode === 'work'
                      ? 'font-semibold text-blue-300'
                      : 'font-normal text-slate-500 group-hover:text-slate-400 transition-colors'
                  }
                >
                  Work
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span
                  className={
                    appMode === 'hobby'
                      ? 'font-semibold text-blue-300'
                      : 'font-normal text-slate-500 group-hover:text-slate-400 transition-colors'
                  }
                >
                  Hobby
                </span>
              </span>
            </span>
          </button>
        </div>

        {/* Stationary Left-Anchored Tabs inside Scrollbar-Free 3D Cube Perspective Stage */}
        <div
          className={`min-w-0 max-w-full justify-self-start py-1 -my-1 px-0.5 tempo-cube-stage ${
            cubeAnim ? 'overflow-hidden' : 'overflow-x-auto overflow-y-hidden'
          }`}
        >
          <div className="relative flex items-center justify-start">
            {cubeAnim && (
              <nav
                key={`exit-${cubeAnim.seq}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-start tempo-cube-exit-down"
              >
                <div className="flex items-center gap-1 lg:gap-1.5 p-1 rounded-xl bg-[#090D16] border border-white/[0.06] shrink-0">
                  {getTabsForMode(
                    cubeAnim.exitingMode,
                    settings.workTabOrder,
                    settings.hobbyTabOrder
                  ).map((tab) => {
                    const wasActive = cubeAnim.exitingTab === tab.id;
                    return (
                      <span
                        key={tab.id}
                        className={`rounded-lg whitespace-nowrap shrink-0 border ${
                          tab.featured
                            ? 'font-display text-base lg:text-[17px] font-bold tracking-tight px-3.5 py-1.5'
                            : 'text-sm font-medium px-2.5 lg:px-3 py-1.5'
                        } ${
                          wasActive
                            ? 'bg-blue-600/30 border-blue-500 text-white'
                            : 'text-slate-400 border-transparent'
                        }`}
                      >
                        {tab.label}
                      </span>
                    );
                  })}
                </div>
              </nav>
            )}

            <nav
              key={cubeAnim ? `enter-${cubeAnim.seq}` : `steady-${appMode}`}
              ref={navRef}
              aria-label="Workspace modes"
              onAnimationEnd={() => syncIndicator(false)}
              className={`relative isolate flex items-center gap-1 lg:gap-1.5 p-1 rounded-xl bg-[#090D16] border border-white/[0.06] shrink-0 ${
                cubeAnim ? 'tempo-cube-enter-above' : ''
              }`}
            >
              {indicatorStyle && (
                <span
                  aria-hidden="true"
                  style={{
                    left: indicatorStyle.left,
                    top: indicatorStyle.top,
                    width: indicatorStyle.width,
                    height: indicatorStyle.height,
                  }}
                  className={`pointer-events-none absolute z-10 rounded-lg bg-blue-600/30 border border-blue-500 shadow-sm ${
                    indicatorStyle.animate
                      ? 'transition-[left,top,width,height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
                      : ''
                  }`}
                />
              )}

              {activeTabs.map((tab) => {
                const active = workspaceMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setWorkspaceMode(tab.id)}
                    className={`relative rounded-lg transition-colors whitespace-nowrap shrink-0 border ${
                      tab.featured
                        ? `font-display text-base lg:text-[17px] font-bold tracking-tight px-3.5 py-1.5 ${
                            active
                              ? 'text-white border-transparent'
                              : 'text-slate-200 border-white/[0.08] bg-[#141C2B] hover:bg-[#1C273C] hover:border-white/[0.14] hover:text-white'
                          }`
                        : `text-sm font-medium px-2.5 lg:px-3 py-1.5 ${
                            active
                              ? 'text-white font-semibold border-transparent'
                              : 'text-slate-400 border-transparent hover:text-slate-100 hover:bg-[#141C2B] hover:border-white/[0.08]'
                          }`
                    }`}
                  >
                    <span className="relative z-20">{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        <div className="flex items-center gap-2 min-w-0 justify-self-end max-w-full">
          {showDecemberRewind && (
            <button
              type="button"
              onClick={() =>
                onOpenRewind(workspaceMode === 'music' ? 'music' : 'general')
              }
              aria-label={
                workspaceMode === 'music'
                  ? 'Open Music Rewind (December)'
                  : 'Open Tempo Rewind (December)'
              }
              title={
                workspaceMode === 'music'
                  ? 'Open Music Rewind (December)'
                  : 'Open Tempo Rewind (December)'
              }
              className={`inline-flex items-center justify-center rounded-lg text-xs font-medium text-blue-200 bg-[#141C2B] hover:bg-[#1C273C] border border-blue-500/35 transition-colors whitespace-nowrap shrink-0 ${
                compactActions ? 'p-2' : 'gap-1.5 px-3 py-2'
              }`}
            >
              <History size={compactActions ? 15 : 14} className="shrink-0" />
              {!compactActions && <span>{rewindLabel}</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onPrimaryCreate}
            aria-label={primaryCreateLabel}
            title={primaryCreateLabel}
            className={`inline-flex items-center justify-center rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 border border-transparent transition-colors whitespace-nowrap shrink-0 ${
              compactActions ? 'p-2' : 'gap-1.5 px-3 sm:px-4 py-2 min-w-0'
            }`}
          >
            <Plus size={15} className="shrink-0" />
            {!compactActions && (
              <span className="truncate">{primaryCreateLabel}</span>
            )}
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

        {/* Hidden non-interactive mirror of expanded action buttons to measure exact threshold without flicker */}
        <div
          ref={expandedActionsMeasureRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute left-0 top-0 flex items-center gap-2 whitespace-nowrap select-none"
        >
          {showDecemberRewind && (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-blue-500/35">
              <History size={14} className="shrink-0" />
              <span>{rewindLabel}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold border border-transparent">
            <Plus size={15} className="shrink-0" />
            <span>{primaryCreateLabel}</span>
          </span>
          <span className="p-2 rounded-lg border border-white/[0.08]">
            <Settings size={15} />
          </span>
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
