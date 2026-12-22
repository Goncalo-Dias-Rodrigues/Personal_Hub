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
