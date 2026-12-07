export type CategoryColorKey =
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'cyan';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekdays' | 'weekly';

export type CalendarViewMode = 'day' | 'week' | 'month';

export type AppWorkspaceMode = 'calendar' | 'tasks' | 'board' | 'sprints' | 'music';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type SprintStatus = 'planned' | 'active' | 'completed';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  endDate?: string;
  count?: number;
  excludedDates?: string[];
}

export interface CalendarCategory {
  id: string;
  name: string;
  colorKey: CategoryColorKey;
  visible: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  date: string; // YYYY-MM-DD
  startMinutes: number; // 0..1439
  endMinutes: number; // 1..1440
  isAllDay: boolean;
  categoryId: string;
  recurrence: RecurrenceRule;
  linkedTaskId?: string;
  seriesMasterId?: string;
  originalDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpandedCalendarEvent extends CalendarEvent {
  occurrenceDate: string; // YYYY-MM-DD of this rendered occurrence
  instanceKey: string; // unique key for React rendering: `${id}::${occurrenceDate}`
  isRecurringInstance: boolean;
}

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  columnId: string;
  order: number;
  priority: TaskPriority;
  dueDate?: string; // YYYY-MM-DD
  estimatedMinutes?: number;
  storyPoints?: number;
  categoryId: string;
  labels: string[];
  sprintId?: string;
  subtasks: SubtaskItem[];
  createdAt: string;
  updatedAt: string;
}

export interface KanbanColumn {
  id: string;
  name: string;
  colorKey: CategoryColorKey;
  order: number;
  isDoneColumn: boolean;
}

export interface Sprint {
  id: string;
  name: string;
  goal: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: SprintStatus;
  createdAt: string;
}

export type MusicArtistStatus = 'ouvi' | 'para-ouvir' | 'unlisted';

export interface MusicLikedSong {
  title: string;
  wikilink: boolean;
  starred?: boolean;
}

export interface MusicAlbum {
  id: string;
  title: string;
  fileName: string;
  date: string; // DD/MM/YYYY
  artistName: string;
  rating?: number; // 0..10
  likedSongs: MusicLikedSong[];
  inIndex: boolean;
  hasFile: boolean;
  rawContent: string;
  updatedAt?: string;
}

export interface MusicArtist {
  id: string;
  name: string;
  fileName: string;
  status: MusicArtistStatus;
  albums: string[];
  inIndex: boolean;
  hasFile: boolean;
  rawContent: string;
  updatedAt?: string;
}

export interface MusicLibraryState {
  vaultPath: string;
  defaultVaultPath: string;
  exists: boolean;
  hasArtistasIndex: boolean;
  hasAlbunsIndex: boolean;
  hasArtistasDir: boolean;
  hasAlbunsDir: boolean;
  error?: string;
  artists: MusicArtist[];
  albums: MusicAlbum[];
}

export interface CalendarStore {
  version: 1 | 2;
  events: CalendarEvent[];
  categories: CalendarCategory[];
  tasks: TaskItem[];
  kanbanColumns: KanbanColumn[];
  sprints: Sprint[];
  musicVaultPath?: string;
  updatedAt: string;
}

export interface StorageInfo {
  dataFilePath: string;
  isDesktopApp: boolean;
  platform: string;
}
