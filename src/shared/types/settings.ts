import type { CalendarCategory, CalendarEvent } from './calendar.ts';
import type {
  AppMode,
  AppThemeId,
  AppWorkspaceMode,
  ExperimentsVisualMode,
} from './common.ts';
import type {
  CognitiveScript,
  ExperimentPact,
  FieldNote,
  PlusMinusNextEntry,
  ResistanceCheckIn,
} from './experiments.ts';
import type { KanbanColumn, Sprint, TaskItem } from './tasks.ts';

export interface CalendarStore {
  version: 1 | 2;
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  kanbanColumns: KanbanColumn[];
  sprints: Sprint[];
  musicVaultPath?: string;
  musicAlbumCovers?: Record<string, string>;
  pacts?: ExperimentPact[];
  fieldNotes?: FieldNote[];
  cognitiveScripts?: CognitiveScript[];
  resistanceLogs?: ResistanceCheckIn[];
  plusMinusNext?: PlusMinusNextEntry[];
  experimentsExportPath?: string;
  updatedAt: string;
}

export interface AppSettings {
  themeId: AppThemeId;
  hobbyThemeId: AppThemeId;
  appMode: AppMode;
  sidebarDefaultOpen: boolean;
  use24h: boolean;
  showEarlyHours: boolean;
  experimentsVisualMode: ExperimentsVisualMode;
  autoBackupOnClose: boolean;
  backupFolderPath?: string;
  workTabOrder?: AppWorkspaceMode[];
  hobbyTabOrder?: AppWorkspaceMode[];
  updatedAt: string;
}

export type BackupTrigger = 'manual' | 'on-close';

export interface BackupManifest {
  id: string;
  createdAt: string;
  trigger: BackupTrigger;
  backupDir: string;
  eventsCount: number;
  tasksCount: number;
  sprintsCount: number;
  pactsCount: number;
  musicMarkdownCount: number;
  photoLinksCount: number;
  photoFilesCount: number;
  writingProjectsCount?: number;
  writingWordsCount?: number;
  sheetsMovementsCount?: number;
  totalBytes: number;
}

export interface BackupsState {
  defaultBackupDir: string;
  activeBackupDir: string;
  autoBackupOnClose: boolean;
  backups: BackupManifest[];
}

export interface StorageInfo {
  dataFilePath: string;
  settingsFilePath?: string;
  backupDirPath?: string;
  isDesktopApp: boolean;
  platform: string;
}
