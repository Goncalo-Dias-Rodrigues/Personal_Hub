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

export interface SheetGoalSplit {
  goalId: string;
  percentage: number; // 0..100
  amountEur?: number;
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
  goalSplits?: SheetGoalSplit[];
  recurringRuleId?: string;
  recurringMonth?: string; // YYYY-MM
  createdAt: string;
  updatedAt: string;
}

export type SheetGoalSplitStrategy = 'custom' | 'even_exclude_free';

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
  goalSplits?: SheetGoalSplit[];
  goalSplitStrategy?: SheetGoalSplitStrategy;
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
