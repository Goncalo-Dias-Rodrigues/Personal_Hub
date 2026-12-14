export type CategoryColorKey =
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet'
  | 'cyan';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekdays' | 'weekly';

export type CalendarViewMode = 'day' | 'week' | 'month';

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
  linkedPactId?: string;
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
  mode: TaskModeTag; // Dedicated Super Tag ('work' | 'hobby'), independent of categories
  columnId: string;
  order: number;
  priority: TaskPriority;
  dueDate?: string; // YYYY-MM-DD
  estimatedMinutes?: number;
  storyPoints?: number;
  categoryId: string;
  labels: string[];
  sprintId?: string;
  linkedPactId?: string;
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

export type MusicArtistStatus = 'listened' | 'to-listen' | 'unlisted';

export interface MusicLikedSong {
  title: string;
  wikilink: boolean;
  starred?: boolean;
}

export interface MusicAlbum {
  id: string;
  title: string;
  fileName: string;
  date: string; // Release date (DD/MM/YYYY, MM/YYYY, or YYYY)
  artistName: string;
  rating?: number; // 0..10
  likedSongs: MusicLikedSong[];
  inIndex: boolean;
  hasFile: boolean;
  rawContent: string;
  updatedAt?: string;
  coverUrl?: string;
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
  hasArtistsIndex: boolean;
  hasAlbumsIndex: boolean;
  hasArtistsDir: boolean;
  hasAlbumsDir: boolean;
  error?: string;
  artists: MusicArtist[];
  albums: MusicAlbum[];
}

export type KairosEnergyMode = 'deep' | 'gentle' | 'social';
export type PactFrequency = 'daily' | 'weekdays' | 'weekly';
export type PactStatus = 'active' | 'paused' | 'completed' | 'pivoted';
export type GrowthLoopDecision = 'persist' | 'pause' | 'pivot';
export type PactCheckInStatus = 'done' | 'skipped-data';
export type FieldNoteType = 'curiosity' | 'energy' | 'mood' | 'insight';
export type EnergyImpact = 'fueled' | 'neutral' | 'drained';
export type CognitiveScriptType = 'sequel' | 'crowd-pleaser' | 'epic';
export type ResistanceLens = 'head' | 'heart' | 'hand';

export interface PactCheckIn {
  date: string; // YYYY-MM-DD
  status: PactCheckInStatus;
  note?: string;
  energy?: EnergyImpact;
  createdAt: string;
}

export interface ExperimentPact {
  id: string;
  statement: string; // "I will [action] for [duration]"
  action: string;
  durationLabel: string;
  targetDays: number;
  frequency: PactFrequency;
  kairosMode: KairosEnergyMode;
  hypothesis: string;
  purposefulWhy: string;
  categoryId: string;
  status: PactStatus;
  startDate: string; // YYYY-MM-DD
  endDate?: string;
  linkedScriptId?: string;
  growthDecision?: GrowthLoopDecision;
  reflectionSummary?: string;
  checkIns: PactCheckIn[];
  createdAt: string;
  updatedAt: string;
}

export interface FieldNote {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  text: string;
  noteType: FieldNoteType;
  energyImpact: EnergyImpact;
  linkedPactId?: string;
  createdAt: string;
}

export interface CognitiveScript {
  id: string;
  scriptType: CognitiveScriptType;
  oldBelief: string;
  curiosityReframe: string;
  convertedPactId?: string;
  unlearned: boolean;
  createdAt: string;
}

export interface ResistanceCheckIn {
  id: string;
  date: string; // YYYY-MM-DD
  lens: ResistanceLens;
  signal: string;
  adjustment: string;
  pactId?: string;
  taskId?: string;
  createdAt: string;
}

export interface PlusMinusNextEntry {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  pactId?: string;
  plus: string[];
  minus: string[];
  next: string[];
  learnInPublicSummary: string;
  createdAt: string;
}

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

export type AppThemeId =
  | 'midnight-blue'
  | 'lavender-dusk'
  | 'sage-forest'
  | 'rose-plum'
  | 'peach-sand'
  | 'mist-teal';

export type ExperimentsVisualMode = 'city' | 'graph' | 'both' | 'none';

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

export type WritingSceneStatus = 'outline' | 'draft' | 'revising' | 'final';
export type WritingCardCategory = 'character' | 'setting' | 'worldbuilding' | 'plot';
export type WritingFontFamily = 'serif' | 'sans' | 'mono';

export interface WritingProject {
  id: string;
  title: string;
  genre: string;
  logline: string;
  targetWordCount: number;
  dailyWordGoal: number;
  exportFolderPath?: string;
  activeSceneId?: string;
  preferredFont: WritingFontFamily;
  preferredFontSize: number;
  createdAt: string;
  updatedAt: string;
}

export interface WritingChapter {
  id: string;
  projectId: string;
  title: string;
  order: number;
  summary: string;
  collapsed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WritingScene {
  id: string;
  projectId: string;
  chapterId: string;
  title: string;
  order: number;
  status: WritingSceneStatus;
  contentHtml: string;
  wordCount: number;
  characterCount: number;
  outlineNotes: string;
  storyNotes: string;
  linkedCardIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StoryBibleCard {
  id: string;
  projectId: string;
  category: WritingCardCategory;
  name: string;
  roleOrTagline: string;
  summary: string;
  details: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WritingSnapshot {
  id: string;
  projectId: string;
  sceneId: string;
  sceneTitle: string;
  label: string;
  contentHtml: string;
  wordCount: number;
  createdAt: string;
}

export interface WritingStore {
  version: 1;
  projects: WritingProject[];
  chapters: WritingChapter[];
  scenes: WritingScene[];
  cards: StoryBibleCard[];
  snapshots: WritingSnapshot[];
  dailyWordLogs: Record<string, number>;
  activeProjectId?: string;
  updatedAt: string;
}

export type SheetMovementType = 'income' | 'expense' | 'transfer' | 'reserve';

export interface SheetConfiguration {
  startMonth: string; // YYYY-MM
  currency: 'EUR';
  extraFutureMonths: number;
  lowBalanceThresholdEur: number;
}

export interface SheetAccountLocation {
  id: string;
  name: string;
  initialBalanceEur: number;
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface SheetSavingsGoal {
  id: string;
  name: string;
  initialBalanceEur: number;
  targetEur: number | null;
  isDefaultFree: boolean;
  archived: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface SheetMovement {
  id: string;
  date: string; // YYYY-MM-DD
  type: SheetMovementType;
  description: string;
  amountEur: number;
  locationId: string;
  toLocationId?: string;
  goalId: string;
  toGoalId?: string;
  recurringRuleId?: string;
  recurringMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface SheetRecurringRule {
  id: string;
  active: boolean;
  dayOfMonth: number; // 1..28
  type: SheetMovementType;
  description: string;
  amountEur: number;
  locationId: string;
  toLocationId?: string;
  goalId: string;
  toGoalId?: string;
  startMonth: string; // YYYY-MM
  endMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export interface SheetsStore {
  version: 1;
  configuration: SheetConfiguration;
  locations: SheetAccountLocation[];
  goals: SheetSavingsGoal[];
  movements: SheetMovement[];
  recurringRules: SheetRecurringRule[];
  dismissedRecurringKeys: string[]; // `${ruleId}::${YYYY-MM}`
  updatedAt: string;
}
