import type { CategoryColorKey, TaskModeTag } from './common.ts';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type SprintStatus = 'planned' | 'active' | 'completed';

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
  autoInProgressForDate?: string; // YYYY-MM-DD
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
