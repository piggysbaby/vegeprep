import { create } from 'zustand';
import {
  DEFAULT_USER_PREFERENCES,
  FeedbackLogEntry,
  FridgeScanResult,
  GroceryCategory,
  GroceryItem,
  Recipe,
  RecipePreferenceStats,
  UserPreferences,
  WeeklyMealPlan,
} from '../types/models';
import { SEED_RECIPES } from '../data/seedRecipes';
import { assertStrictlyVegetarianRecipe } from '../domain/vegetarianGuard';
import {
  findSlotById,
  getNextEligibleLeftoverTarget,
  reconcileWeeklyPlanLeftovers,
} from '../domain/leftoverEngine';
import { buildGroceryList } from '../domain/groceryEngine';
import { generateWeeklyMealPlan, getMondayIsoDate } from '../domain/plannerEngine';
import { recomputePreferenceStats, upsertFeedbackLog } from '../domain/ratingEngine';
import { createVegeprepRepository } from '../repositories/localRepository';
import { PersistedAppState, SyncProvider } from '../repositories/types';
import { setRuntimeGeminiApiKey } from '../services/geminiService';

const repository = createVegeprepRepository();

function buildInitialState(): Omit<
  VegeprepStoreState,
  | 'isHydrated'
  | 'syncProvider'
  | 'lastFridgeScan'
  | 'geminiApiKey'
  | 'hasDismissedGuide'
  | 'groceryListCleared'
  | 'hydrate'
  | 'toggleDayClosed'
  | 'toggleSlotSkipped'
  | 'assignRecipeToSlot'
  | 'linkSlotAsLeftover'
  | 'scheduleNextDayLeftover'
  | 'detachLeftover'
  | 'submitMealFeedback'
  | 'regenerateWeeklyPlan'
  | 'toggleFavoriteRecipe'
  | 'toggleGroceryChecked'
  | 'toggleGroceryPantry'
  | 'addManualGroceryItem'
  | 'removeManualGroceryItem'
  | 'clearCheckedGroceries'
  | 'clearEntireGroceryList'
  | 'syncGroceriesFromPlan'
  | 'updatePreferences'
  | 'saveAiRecipe'
  | 'setLastFridgeScan'
  | 'setGeminiApiKey'
  | 'dismissGuide'
> {
  const recipes = [...SEED_RECIPES];
  const userPreferences: UserPreferences = { ...DEFAULT_USER_PREFERENCES };
  const feedbackLog: FeedbackLogEntry[] = [];
  const preferenceStats = recomputePreferenceStats(recipes, feedbackLog);
  const weeklyPlan = generateWeeklyMealPlan({
    recipes,
    preferences: userPreferences,
    stats: preferenceStats,
    weekStartDate: getMondayIsoDate(),
    seedOffset: 1,
  });
  const groceryItems = buildGroceryList(weeklyPlan, recipes, [], userPreferences.householdSize);

  return {
    recipes,
    favoriteRecipeIds: ['rec-harissa-chickpea-bowl', 'rec-palak-paneer', 'rec-mujadara-lentils'],
    weeklyPlan,
    groceryItems,
    feedbackLog,
    preferenceStats,
    userPreferences,
    planGenerationSeed: 1,
  };
}

export interface VegeprepStoreState {
  isHydrated: boolean;
  syncProvider: SyncProvider;
  recipes: Recipe[];
  favoriteRecipeIds: string[];
  weeklyPlan: WeeklyMealPlan;
  groceryItems: GroceryItem[];
  feedbackLog: FeedbackLogEntry[];
  preferenceStats: Record<string, RecipePreferenceStats>;
  userPreferences: UserPreferences;
  planGenerationSeed: number;
  lastFridgeScan: FridgeScanResult | null;
  geminiApiKey: string;
  hasDismissedGuide: boolean;
  groceryListCleared: boolean;

  hydrate: () => Promise<void>;
  toggleDayClosed: (date: string, reason?: string) => void;
  toggleSlotSkipped: (slotId: string) => void;
  assignRecipeToSlot: (slotId: string, recipeId: string, cascadeToLinkedLeftovers?: boolean) => void;
  linkSlotAsLeftover: (targetSlotId: string, parentCookSlotId: string) => void;
  scheduleNextDayLeftover: (cookSlotId: string) => string | null;
  detachLeftover: (slotId: string) => void;
  submitMealFeedback: (
    slotId: string,
    status: 'rated' | 'did_not_eat',
    rating?: 1 | 2 | 3 | 4 | 5,
    notes?: string
  ) => void;
  regenerateWeeklyPlan: (preserveClosedDays?: boolean) => void;
  toggleFavoriteRecipe: (recipeId: string) => void;
  toggleGroceryChecked: (itemId: string) => void;
  toggleGroceryPantry: (itemId: string) => void;
  addManualGroceryItem: (name: string, quantity: number, unit: string, category: GroceryCategory) => void;
  removeManualGroceryItem: (itemId: string) => void;
  clearCheckedGroceries: () => void;
  clearEntireGroceryList: () => void;
  syncGroceriesFromPlan: () => void;
  updatePreferences: (patch: Partial<UserPreferences>, regeneratePlan?: boolean) => void;
  saveAiRecipe: (recipe: Recipe) => Recipe;
  setLastFridgeScan: (scan: FridgeScanResult | null) => void;
  setGeminiApiKey: (key: string) => void;
  dismissGuide: () => void;
}

function persistSnapshot(state: VegeprepStoreState): void {
  const snapshot: PersistedAppState = {
    version: 1,
    recipes: state.recipes,
    favoriteRecipeIds: state.favoriteRecipeIds,
    weeklyPlan: state.weeklyPlan,
    groceryItems: state.groceryItems,
    feedbackLog: state.feedbackLog,
    preferenceStats: state.preferenceStats,
    userPreferences: state.userPreferences,
    planGenerationSeed: state.planGenerationSeed,
    geminiApiKey: state.geminiApiKey || undefined,
    hasDismissedGuide: state.hasDismissedGuide,
    groceryListCleared: state.groceryListCleared,
  };
  void repository.saveState(snapshot);
}

function updatePlanAndCascade(
  state: VegeprepStoreState,
  mutator: (draft: WeeklyMealPlan) => void
): Pick<VegeprepStoreState, 'weeklyPlan' | 'groceryItems'> {
  const cloned: WeeklyMealPlan = {
    ...state.weeklyPlan,
    days: state.weeklyPlan.days.map((d) => ({
      ...d,
      slots: d.slots.map((s) => ({
        ...s,
        feedback: s.feedback ? { ...s.feedback } : undefined,
      })),
    })),
  };

  mutator(cloned);

  const recipeMap = new Map<string, Recipe>(state.recipes.map((r) => [r.id, r]));
  const reconciled = reconcileWeeklyPlanLeftovers(cloned, recipeMap);
  const groceryItems = state.groceryListCleared
    ? state.groceryItems
    : buildGroceryList(
        reconciled,
        state.recipes,
        state.groceryItems,
        state.userPreferences.householdSize
      );

  return { weeklyPlan: reconciled, groceryItems };
}

const initial = buildInitialState();

export const useVegeprepStore = create<VegeprepStoreState>((set, get) => ({
  ...initial,
  isHydrated: false,
  syncProvider: repository.provider,
  lastFridgeScan: null,
  geminiApiKey: '',
  hasDismissedGuide: false,
  groceryListCleared: false,

  hydrate: async () => {
    const saved = await repository.loadState();
    if (!saved) {
      set({ isHydrated: true });
      persistSnapshot(get());
      return;
    }

    if (saved.geminiApiKey) {
      setRuntimeGeminiApiKey(saved.geminiApiKey);
    }

    // Merge saved custom/AI recipes with latest curated seed recipes (preserving strict vegetarian guard)
    const customRecipes = (saved.recipes ?? [])
      .filter((r) => r.source !== 'curated')
      .map((r) => {
        try {
          return assertStrictlyVegetarianRecipe(r);
        } catch {
          return null;
        }
      })
      .filter((r): r is Recipe => r !== null);

    const mergedRecipes = [...SEED_RECIPES, ...customRecipes];
    const recipeMap = new Map(mergedRecipes.map((r) => [r.id, r]));
    const prefs: UserPreferences = {
      ...DEFAULT_USER_PREFERENCES,
      ...(saved.userPreferences ?? {}),
    };
    const feedbackLog = saved.feedbackLog ?? [];
    const preferenceStats = recomputePreferenceStats(
      mergedRecipes,
      feedbackLog,
      saved.preferenceStats
    );
    const reconciledPlan = saved.weeklyPlan
      ? reconcileWeeklyPlanLeftovers(saved.weeklyPlan, recipeMap)
      : generateWeeklyMealPlan({
          recipes: mergedRecipes,
          preferences: prefs,
          stats: preferenceStats,
        });
    const isCleared = Boolean(saved.groceryListCleared);
    const groceryItems = isCleared
      ? (saved.groceryItems ?? []).filter((i) => i.isManualItem)
      : buildGroceryList(
          reconciledPlan,
          mergedRecipes,
          saved.groceryItems ?? [],
          prefs.householdSize
        );

    set({
      recipes: mergedRecipes,
      favoriteRecipeIds: saved.favoriteRecipeIds ?? initial.favoriteRecipeIds,
      weeklyPlan: reconciledPlan,
      groceryItems,
      feedbackLog,
      preferenceStats,
      userPreferences: prefs,
      planGenerationSeed: saved.planGenerationSeed ?? 1,
      geminiApiKey: saved.geminiApiKey ?? '',
      hasDismissedGuide: Boolean(saved.hasDismissedGuide),
      groceryListCleared: isCleared,
      isHydrated: true,
    });
  },

  toggleDayClosed: (date, reason) => {
    set((state) => {
      const cascaded = updatePlanAndCascade(state, (plan) => {
        const day = plan.days.find((d) => d.date === date);
        if (!day) return;
        const nextClosed = !day.isDayClosed;
        day.isDayClosed = nextClosed;
        day.closeReason = nextClosed ? reason?.trim() || 'Day closed' : undefined;
        for (const slot of day.slots) {
          slot.status = nextClosed ? 'skipped' : 'planned';
        }
      });
      const next = { ...state, ...cascaded };
      persistSnapshot(next);
      return cascaded;
    });
  },

  toggleSlotSkipped: (slotId) => {
    set((state) => {
      const cascaded = updatePlanAndCascade(state, (plan) => {
        const found = findSlotById(plan, slotId);
        if (!found) return;
        const { day, slot } = found;
        if (slot.status === 'planned') {
          slot.status = 'skipped';
          // If every slot in the day is now skipped, reflect closed day gently
          if (day.slots.every((s) => s.status === 'skipped')) {
            day.isDayClosed = true;
            day.closeReason = day.closeReason ?? 'All meals skipped';
          }
        } else {
          day.isDayClosed = false;
          day.closeReason = undefined;
          slot.status = 'planned';
        }
      });
      const next = { ...state, ...cascaded };
      persistSnapshot(next);
      return cascaded;
    });
  },

  assignRecipeToSlot: (slotId, recipeId, cascadeToLinkedLeftovers = true) => {
    set((state) => {
      const recipe = state.recipes.find((r) => r.id === recipeId);
      if (!recipe) return state;

      const cascaded = updatePlanAndCascade(state, (plan) => {
        const found = findSlotById(plan, slotId);
        if (!found) return;
        found.day.isDayClosed = false;
        found.day.closeReason = undefined;
        found.slot.status = 'planned';
        found.slot.recipeId = recipeId;
        found.slot.isLeftover = false;
        found.slot.parentSlotId = undefined;
        found.slot.feedback = undefined;

        if (cascadeToLinkedLeftovers) {
          for (const d of plan.days) {
            for (const s of d.slots) {
              if (s.parentSlotId === slotId && s.isLeftover) {
                if (recipe.leftoverFriendlyScore >= 3) {
                  s.recipeId = recipeId;
                } else {
                  s.isLeftover = false;
                  s.parentSlotId = undefined;
                }
              }
            }
          }
        }
      });

      const nextStats = {
        ...state.preferenceStats,
        [recipeId]: {
          ...(state.preferenceStats[recipeId] ?? {
            recipeId,
            ratings: [],
            averageRating: 0,
            timesCooked: 0,
            timesDidNotEat: 0,
            recommendationWeight: 1.0,
          }),
          lastScheduledDate: state.weeklyPlan.weekStartDate,
        },
      };

      const next = { ...state, ...cascaded, preferenceStats: nextStats };
      persistSnapshot(next);
      return { ...cascaded, preferenceStats: nextStats };
    });
  },

  linkSlotAsLeftover: (targetSlotId, parentCookSlotId) => {
    set((state) => {
      const cascaded = updatePlanAndCascade(state, (plan) => {
        const target = findSlotById(plan, targetSlotId);
        const parent = findSlotById(plan, parentCookSlotId);
        if (!target || !parent || !parent.slot.recipeId) return;

        target.day.isDayClosed = false;
        target.day.closeReason = undefined;
        target.slot.status = 'planned';
        target.slot.recipeId = parent.slot.recipeId;
        target.slot.isLeftover = true;
        target.slot.parentSlotId = parent.slot.id;
        target.slot.feedback = undefined;
      });
      const next = { ...state, ...cascaded };
      persistSnapshot(next);
      return cascaded;
    });
  },

  scheduleNextDayLeftover: (cookSlotId) => {
    const state = get();
    const recipeMap = new Map(state.recipes.map((r) => [r.id, r]));
    const target = getNextEligibleLeftoverTarget(state.weeklyPlan, cookSlotId, recipeMap);
    if (!target) return null;
    get().linkSlotAsLeftover(target.id, cookSlotId);
    return `${target.dayOfWeek} ${target.mealType}`;
  },

  detachLeftover: (slotId) => {
    set((state) => {
      const cascaded = updatePlanAndCascade(state, (plan) => {
        const found = findSlotById(plan, slotId);
        if (!found) return;
        found.slot.isLeftover = false;
        found.slot.parentSlotId = undefined;
      });
      const next = { ...state, ...cascaded };
      persistSnapshot(next);
      return cascaded;
    });
  },

  submitMealFeedback: (slotId, status, rating, notes) => {
    set((state) => {
      const found = findSlotById(state.weeklyPlan, slotId);
      if (!found || !found.slot.recipeId) return state;

      const recipe = state.recipes.find((r) => r.id === found.slot.recipeId);
      const loggedAt = new Date().toISOString();

      const nextPlan: WeeklyMealPlan = {
        ...state.weeklyPlan,
        days: state.weeklyPlan.days.map((d) => ({
          ...d,
          slots: d.slots.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  feedback: {
                    status,
                    rating: status === 'rated' ? rating : undefined,
                    notes: notes?.trim() || undefined,
                    loggedAt,
                  },
                }
              : s
          ),
        })),
      };

      const nextLog = upsertFeedbackLog(
        state.feedbackLog,
        found.slot,
        recipe?.title ?? 'Vegetarian Meal',
        status,
        rating,
        notes,
        loggedAt
      );
      const nextStats = recomputePreferenceStats(
        state.recipes,
        nextLog,
        state.preferenceStats
      );

      const next = {
        ...state,
        weeklyPlan: nextPlan,
        feedbackLog: nextLog,
        preferenceStats: nextStats,
      };
      persistSnapshot(next);
      return {
        weeklyPlan: nextPlan,
        feedbackLog: nextLog,
        preferenceStats: nextStats,
      };
    });
  },

  regenerateWeeklyPlan: (preserveClosedDays = true) => {
    set((state) => {
      const nextSeed = state.planGenerationSeed + 1;
      const weeklyPlan = generateWeeklyMealPlan({
        recipes: state.recipes,
        preferences: state.userPreferences,
        stats: state.preferenceStats,
        weekStartDate: state.weeklyPlan.weekStartDate,
        previousPlan: state.weeklyPlan,
        preserveClosedDays,
        seedOffset: nextSeed,
      });
      const groceryItems = buildGroceryList(
        weeklyPlan,
        state.recipes,
        state.groceryItems,
        state.userPreferences.householdSize
      );
      const next = {
        ...state,
        weeklyPlan,
        groceryItems,
        planGenerationSeed: nextSeed,
      };
      persistSnapshot(next);
      return { weeklyPlan, groceryItems, planGenerationSeed: nextSeed };
    });
  },

  toggleFavoriteRecipe: (recipeId) => {
    set((state) => {
      const exists = state.favoriteRecipeIds.includes(recipeId);
      const favoriteRecipeIds = exists
        ? state.favoriteRecipeIds.filter((id) => id !== recipeId)
        : [...state.favoriteRecipeIds, recipeId];
      const next = { ...state, favoriteRecipeIds };
      persistSnapshot(next);
      return { favoriteRecipeIds };
    });
  },

  toggleGroceryChecked: (itemId) => {
    set((state) => {
      const groceryItems = state.groceryItems.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      );
      const next = { ...state, groceryItems };
      persistSnapshot(next);
      return { groceryItems };
    });
  },

  toggleGroceryPantry: (itemId) => {
    set((state) => {
      const groceryItems = state.groceryItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              alreadyHaveInPantry: !item.alreadyHaveInPantry,
              checked: !item.alreadyHaveInPantry ? true : item.checked,
            }
          : item
      );
      const next = { ...state, groceryItems };
      persistSnapshot(next);
      return { groceryItems };
    });
  },

  addManualGroceryItem: (name, quantity, unit, category) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    set((state) => {
      const manual: GroceryItem = {
        id: `manual::${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        normalizedName: trimmed.toLowerCase(),
        displayName: trimmed,
        totalQuantity: Math.max(0.25, quantity || 1),
        unit: unit.trim() || 'whole',
        category,
        checked: false,
        alreadyHaveInPantry: false,
        isManualItem: true,
        sourceRecipes: [],
      };
      const groceryItems = state.groceryListCleared
        ? [...state.groceryItems, manual]
        : buildGroceryList(
            state.weeklyPlan,
            state.recipes,
            [...state.groceryItems, manual],
            state.userPreferences.householdSize
          );
      const next = { ...state, groceryItems };
      persistSnapshot(next);
      return { groceryItems };
    });
  },

  removeManualGroceryItem: (itemId) => {
    set((state) => {
      const groceryItems = state.groceryItems.filter((i) => !(i.id === itemId && i.isManualItem));
      const next = { ...state, groceryItems };
      persistSnapshot(next);
      return { groceryItems };
    });
  },

  clearCheckedGroceries: () => {
    set((state) => {
      const groceryItems = state.groceryItems
        .filter((item) => !(item.isManualItem && item.checked))
        .map((item) => (item.checked ? { ...item, checked: false } : item));
      const next = { ...state, groceryItems };
      persistSnapshot(next);
      return { groceryItems };
    });
  },

  clearEntireGroceryList: () => {
    set((state) => {
      const next = { ...state, groceryItems: [], groceryListCleared: true };
      persistSnapshot(next);
      return { groceryItems: [], groceryListCleared: true };
    });
  },

  syncGroceriesFromPlan: () => {
    set((state) => {
      const manualItems = state.groceryItems.filter((i) => i.isManualItem);
      const groceryItems = buildGroceryList(
        state.weeklyPlan,
        state.recipes,
        manualItems,
        state.userPreferences.householdSize
      );
      const next = { ...state, groceryItems, groceryListCleared: false };
      persistSnapshot(next);
      return { groceryItems, groceryListCleared: false };
    });
  },

  updatePreferences: (patch, regeneratePlan = false) => {
    set((state) => {
      const userPreferences: UserPreferences = {
        ...state.userPreferences,
        ...patch,
      };
      let weeklyPlan = state.weeklyPlan;
      let planGenerationSeed = state.planGenerationSeed;

      if (regeneratePlan) {
        planGenerationSeed += 1;
        weeklyPlan = generateWeeklyMealPlan({
          recipes: state.recipes,
          preferences: userPreferences,
          stats: state.preferenceStats,
          weekStartDate: state.weeklyPlan.weekStartDate,
          previousPlan: state.weeklyPlan,
          preserveClosedDays: true,
          seedOffset: planGenerationSeed,
        });
      } else {
        weeklyPlan = {
          ...weeklyPlan,
          targetLeftoverMealsPerWeek: userPreferences.targetLeftoverMealsPerWeek,
        };
      }

      const groceryItems = buildGroceryList(
        weeklyPlan,
        state.recipes,
        state.groceryItems,
        userPreferences.householdSize
      );

      const next = {
        ...state,
        userPreferences,
        weeklyPlan,
        groceryItems,
        planGenerationSeed,
      };
      persistSnapshot(next);
      return { userPreferences, weeklyPlan, groceryItems, planGenerationSeed };
    });
  },

  saveAiRecipe: (recipe) => {
    const validated = assertStrictlyVegetarianRecipe(recipe);
    set((state) => {
      const exists = state.recipes.some((r) => r.id === validated.id);
      const recipes = exists
        ? state.recipes.map((r) => (r.id === validated.id ? validated : r))
        : [validated, ...state.recipes];
      const preferenceStats = recomputePreferenceStats(
        recipes,
        state.feedbackLog,
        state.preferenceStats
      );
      const next = { ...state, recipes, preferenceStats };
      persistSnapshot(next);
      return { recipes, preferenceStats };
    });
    return validated;
  },

  setLastFridgeScan: (scan) => set({ lastFridgeScan: scan }),

  setGeminiApiKey: (key) => {
    const trimmed = key.trim();
    setRuntimeGeminiApiKey(trimmed);
    set((state) => {
      const next = { ...state, geminiApiKey: trimmed };
      persistSnapshot(next);
      return { geminiApiKey: trimmed };
    });
  },

  dismissGuide: () => {
    set((state) => {
      const next = { ...state, hasDismissedGuide: true };
      persistSnapshot(next);
      return { hasDismissedGuide: true };
    });
  },
}));
