import type { AppMode, AppWorkspaceMode, TaskItem } from '../types/calendar';

export const WORK_MODE_TABS: readonly AppWorkspaceMode[] = [
  'dashboard',
  'calendar',
  'tasks',
  'board',
  'sprints',
  'experiments',
];

export const HOBBY_MODE_TABS: readonly AppWorkspaceMode[] = [
  'dashboard',
  'calendar',
  'tasks',
  'music',
  'writing',
];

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
