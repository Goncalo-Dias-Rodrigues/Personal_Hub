export type KairosEnergyMode = 'deep' | 'gentle' | 'social';

export type PactFrequency =
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export type PactFrequencyRule = 'at-least' | 'at-most';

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
  frequencyRule?: PactFrequencyRule;
  frequencyCount?: number;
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
