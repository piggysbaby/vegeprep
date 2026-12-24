import {
  FeedbackLogEntry,
  GroceryItem,
  Recipe,
  RecipePreferenceStats,
  UserPreferences,
  WeeklyMealPlan,
} from '../types/models';

export interface PersistedAppState {
  version: number;
  recipes: Recipe[];
  favoriteRecipeIds: string[];
  weeklyPlan: WeeklyMealPlan;
  groceryItems: GroceryItem[];
  feedbackLog: FeedbackLogEntry[];
  preferenceStats: Record<string, RecipePreferenceStats>;
  userPreferences: UserPreferences;
  planGenerationSeed: number;
  geminiApiKey?: string;
  hasDismissedGuide?: boolean;
  groceryListCleared?: boolean;
}

export type SyncProvider = 'local' | 'firebase' | 'supabase';

export interface IVegeprepRepository {
  readonly provider: SyncProvider;
  loadState(): Promise<PersistedAppState | null>;
  saveState(state: PersistedAppState): Promise<void>;
  clearState(): Promise<void>;
}
