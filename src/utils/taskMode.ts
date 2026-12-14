import type { AppMode, AppWorkspaceMode, TaskItem } from '../types/calendar';

export const WORK_MODE_TABS: readonly AppWorkspaceMode[] = [
  'dashboard',
  'calendar',
  'tasks',
  'board',
  'sprints',
  'experiments',
  'sheets',
];

export const HOBBY_MODE_TABS: readonly AppWorkspaceMode[] = [
  'dashboard',
  'calendar',
  'tasks',
  'music',
  'writing',
];

export const WORKSPACE_TAB_LABELS: Record<AppWorkspaceMode, string> = {
  dashboard: 'Dashboard',
  calendar: 'Calendar',
  tasks: 'Tasks',
  board: 'Board',
  sprints: 'Sprints',
  experiments: 'Experiments',
  sheets: 'Sheets',
  music: 'Music',
  writing: 'Writing',
};

export function normalizeModeTabOrder(
  mode: AppMode,
  rawOrder?: readonly string[] | null
): AppWorkspaceMode[] {
  const defaults = mode === 'hobby' ? HOBBY_MODE_TABS : WORK_MODE_TABS;
  const allowed = new Set<AppWorkspaceMode>(defaults);
  const seen = new Set<AppWorkspaceMode>(['dashboard']);
  const result: AppWorkspaceMode[] = ['dashboard'];

  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      if (typeof item !== 'string') continue;
      const tab = item as AppWorkspaceMode;
      if (tab === 'dashboard' || !allowed.has(tab) || seen.has(tab)) continue;
      seen.add(tab);
      result.push(tab);
    }
  }

  for (const tab of defaults) {
    if (!seen.has(tab)) {
      seen.add(tab);
      result.push(tab);
    }
  }

  return result;
}

export function isWorkspaceTabAllowedInMode(
  tab: AppWorkspaceMode,
  appMode: AppMode
): boolean {
  return appMode === 'hobby'
    ? HOBBY_MODE_TABS.includes(tab)
    : WORK_MODE_TABS.includes(tab);
}

export function getTaskModeTag(task: Pick<TaskItem, 'mode'>): AppMode {
  return task.mode === 'hobby' ? 'hobby' : 'work';
}

export function isTaskInAppMode(
  task: Pick<TaskItem, 'mode'>,
  appMode: AppMode
): boolean {
  return getTaskModeTag(task) === appMode;
}
