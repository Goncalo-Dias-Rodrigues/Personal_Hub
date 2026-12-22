export type CategoryColorKey =
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'cyan';

export type AppMode = 'work' | 'hobby';

export type TaskModeTag = AppMode;

export type AppWorkspaceMode =
  | 'dashboard'
  | 'calendar'
  | 'tasks'
  | 'board'
  | 'sprints'
  | 'music'
  | 'writing'
  | 'experiments'
  | 'sheets';

export type AppThemeId =
  | 'midnight-blue'
  | 'lavender-dusk'
  | 'sage-forest'
  | 'rose-plum'
  | 'peach-sand'
  | 'mist-teal';

export type ExperimentsVisualMode = 'city' | 'graph' | 'both' | 'none';
