import {
  DAYS_OF_WEEK,
  DayPlan,
  MealSlot,
  MealType,
  Recipe,
  RecipePreferenceStats,
  UserPreferences,
  WeeklyMealPlan,
} from '../types/models';
import { diffDaysIso, reconcileWeeklyPlanLeftovers } from './leftoverEngine';
import { validateStrictlyVegetarianRecipe } from './vegetarianGuard';

const ALLERGEN_KEYWORDS: Record<string, RegExp> = {
  peanuts: /\b(peanut|peanuts|peanut butter)\b/i,
  'tree nuts': /\b(almond|almonds|walnut|walnuts|cashew|cashews|pistachio|pistachios|pecan|pecans|hazelnut|pine nut|pine nuts|macadamia)\b/i,
  soy: /\b(tofu|tempeh|edamame|soy sauce|tamari|miso|soymilk|soy milk)\b/i,
  sesame: /\b(sesame|tahini)\b/i,
  dairy: /\b(milk|cream|butter|cheese|feta|paneer|parmesan|cotija|halloumi|yogurt|ghee|burrata|mozzarella|ricotta|cheddar)\b/i,
  eggs: /\b(egg|eggs)\b/i,
  gluten: /\b(wheat|flour|pasta|rigatoni|naan|pita|sourdough|bread|ramen noodles|tortilla|soy sauce|couscous|farro|barley)\b/i,
};

export function getMondayIsoDate(reference = new Date()): string {
  const d = new Date(Date.UTC(reference.getFullYear(), reference.getMonth(), reference.getDate()));
  const day = d.getUTCDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Checks whether a recipe satisfies the non-negotiable vegetarian rule plus user preferences.
 */
export function isRecipeAllowedByPreferences(recipe: Recipe, prefs: UserPreferences): boolean {
  if (!validateStrictlyVegetarianRecipe(recipe).isValid) return false;

  if (prefs.dietaryMode === 'vegan' && !recipe.tags.includes('vegan')) {
    return false;
  }
  if (prefs.dairyFree && !recipe.tags.includes('dairy-free') && !recipe.tags.includes('vegan')) {
    return false;
  }
  if (prefs.glutenFree && !recipe.tags.includes('gluten-free')) {
    return false;
  }

  const combinedIngredients = recipe.ingredients
    .map((i) => `${i.name} ${i.displayName}`)
    .join(' ');

  if (prefs.eggFree && ALLERGEN_KEYWORDS.eggs.test(combinedIngredients)) {
    return false;
  }

  for (const allergen of prefs.excludedAllergens) {
    const key = allergen.toLowerCase();
    const pattern = ALLERGEN_KEYWORDS[key];
    if (pattern && pattern.test(combinedIngredients)) {
      return false;
    }
    if (!pattern && combinedIngredients.toLowerCase().includes(key)) {
      return false;
    }
  }

  return true;
}

export interface GeneratePlanOptions {
  recipes: Recipe[];
  preferences: UserPreferences;
  stats: Record<string, RecipePreferenceStats>;
  weekStartDate?: string;
  previousPlan?: WeeklyMealPlan;
  preserveClosedDays?: boolean;
  seedOffset?: number;
}

/**
 * Generates a high-variety, anti-repetition 7-day vegetarian meal plan with automatic
 * batch-cooking and leftover scheduling up to preferences.targetLeftoverMealsPerWeek.
 */
export function generateWeeklyMealPlan(options: GeneratePlanOptions): WeeklyMealPlan {
  const {
    recipes,
    preferences,
    stats,
    weekStartDate = getMondayIsoDate(),
    previousPlan,
    preserveClosedDays = true,
    seedOffset = 0,
  } = options;

  const eligibleAll = recipes.filter((r) => isRecipeAllowedByPreferences(r, preferences));
  // Fallback to all strictly vegetarian recipes if user filters leave zero matches for a slot type
  const fallbackVegetarian = recipes.filter((r) => validateStrictlyVegetarianRecipe(r).isValid);
  const poolSource = eligibleAll.length > 0 ? eligibleAll : fallbackVegetarian;
  const recipeMap = new Map<string, Recipe>(recipes.map((r) => [r.id, r]));

  const activeMealTypes: MealType[] = [];
  if (preferences.includeBreakfast) activeMealTypes.push('breakfast');
  activeMealTypes.push('lunch', 'dinner');
  if (preferences.includeSnacks) activeMealTypes.push('snack');

  const closedByDay = new Map<string, { isClosed: boolean; reason?: string }>();
  if (preserveClosedDays && previousPlan) {
    for (const day of previousPlan.days) {
      closedByDay.set(day.dayOfWeek, { isClosed: day.isDayClosed, reason: day.closeReason });
    }
  }

  // Track used cook recipes and cuisines to enforce anti-repetition & global variety
  const usedCookRecipeIds = new Set<string>();
  const lastCuisineByMealType = new Map<MealType, string>();
  const cuisineUsageCount = new Map<string, number>();

  const scoreCandidate = (
    recipe: Recipe,
    mealType: MealType,
    dayIndex: number,
    preferBatchFriendly: boolean
  ): number => {
    const stat = stats[recipe.id];
    let score = (stat?.recommendationWeight ?? 1.0) * 100;

    // Hard anti-repetition within the same week
    if (usedCookRecipeIds.has(recipe.id)) {
      score -= 180;
    }

    // Cooldown penalty if recently cooked in prior weeks
    if (stat?.lastScheduledDate) {
      const daysSince = Math.abs(diffDaysIso(stat.lastScheduledDate, weekStartDate));
      if (daysSince <= 7) score -= 55;
      else if (daysSince <= 14) score -= 25;
    }

    // Cuisine diversity: never repeat same cuisine on consecutive days for same meal type
    if (lastCuisineByMealType.get(mealType) === recipe.cuisine) {
      score -= 85;
    }

    // Spread cuisines evenly across the whole week
    const cuisineCount = cuisineUsageCount.get(recipe.cuisine) ?? 0;
    score -= cuisineCount * 22;

    // Boost leftover-friendly recipes on dinners when batch cooking is needed
    if (preferBatchFriendly) {
      score += recipe.leftoverFriendlyScore * 14;
    }

    // Deterministic rotation tie-breaker using seedOffset so "Shuffle Week" generates genuinely fresh plans
    const hash = hashString(`${recipe.id}:${dayIndex}:${mealType}:${seedOffset}`);
    score += (hash % 37);

    return score;
  };

  const pickRecipe = (
    mealType: MealType,
    dayIndex: number,
    preferBatchFriendly: boolean
  ): Recipe | undefined => {
    const matching = poolSource.filter((r) => r.mealTypes.includes(mealType));
    const candidates = matching.length > 0 ? matching : poolSource;
    if (candidates.length === 0) return undefined;

    const ranked = [...candidates].sort(
      (a, b) =>
        scoreCandidate(b, mealType, dayIndex, preferBatchFriendly) -
        scoreCandidate(a, mealType, dayIndex, preferBatchFriendly)
    );
    const chosen = ranked[0];
    usedCookRecipeIds.add(chosen.id);
    lastCuisineByMealType.set(mealType, chosen.cuisine);
    cuisineUsageCount.set(chosen.cuisine, (cuisineUsageCount.get(chosen.cuisine) ?? 0) + 1);
    return chosen;
  };

  // Build base 7-day skeleton
  const days: DayPlan[] = DAYS_OF_WEEK.map((dayOfWeek, dayIndex) => {
    const date = addDaysIso(weekStartDate, dayIndex);
    const closedInfo = closedByDay.get(dayOfWeek);
    const isDayClosed = closedInfo?.isClosed ?? false;

    const slots: MealSlot[] = activeMealTypes.map((mealType) => ({
      id: `${weekStartDate}-${dayOfWeek.toLowerCase()}-${mealType}`,
      date,
      dayOfWeek,
      mealType,
      status: isDayClosed ? 'skipped' : 'planned',
      recipeId: undefined,
      isLeftover: false,
      parentSlotId: undefined,
      batchServingsToCook: 0,
    }));

    return {
      date,
      dayOfWeek,
      isDayClosed,
      closeReason: closedInfo?.reason,
      slots,
    };
  });

  // Pass 1: Assign primary breakfasts, dinners, snacks, and select lunches
  // Decide which days' lunches will be smart leftovers of the previous open day's dinner
  const targetLeftovers = Math.max(0, Math.min(8, preferences.targetLeftoverMealsPerWeek));
  let leftoversScheduled = 0;

  // Assign breakfasts & snacks first
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (day.isDayClosed) continue;

    for (const slot of day.slots) {
      if (slot.mealType === 'breakfast' || slot.mealType === 'snack') {
        const chosen = pickRecipe(slot.mealType, i, false);
        if (chosen) {
          slot.recipeId = chosen.id;
        }
      }
    }
  }

  // Assign dinners across all open days (prioritizing leftover-friendly dishes when leftovers are desired)
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (day.isDayClosed) continue;
    const dinnerSlot = day.slots.find((s) => s.mealType === 'dinner');
    if (dinnerSlot) {
      const chosen = pickRecipe('dinner', i, targetLeftovers > 0);
      if (chosen) {
        dinnerSlot.recipeId = chosen.id;
      }
    }
  }

  // Pass 2: Assign lunches — link up to targetLeftovers from the prior open dinner (within maxLeftoverDays)
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    if (day.isDayClosed) continue;
    const lunchSlot = day.slots.find((s) => s.mealType === 'lunch');
    if (!lunchSlot) continue;

    let linkedParent: MealSlot | undefined;
    if (leftoversScheduled < targetLeftovers && i > 0) {
      // Look back up to 2 days for a leftover-friendly dinner that hasn't exceeded maxLeftoverDays
      for (let back = 1; back <= 2 && i - back >= 0; back++) {
        const prevDay = days[i - back];
        if (prevDay.isDayClosed) continue;
        const prevDinner = prevDay.slots.find(
          (s) => s.mealType === 'dinner' && s.status === 'planned' && !s.isLeftover && s.recipeId
        );
        if (!prevDinner?.recipeId) continue;
        const prevRecipe = recipeMap.get(prevDinner.recipeId);
        if (prevRecipe && prevRecipe.leftoverFriendlyScore >= 4 && back <= prevRecipe.maxLeftoverDays) {
          // Avoid chaining more than 2 leftovers onto a single dinner by default
          const alreadyLinked = days
            .flatMap((d) => d.slots)
            .filter((s) => s.parentSlotId === prevDinner.id).length;
          if (alreadyLinked < 2) {
            linkedParent = prevDinner;
            break;
          }
        }
      }
    }

    if (linkedParent?.recipeId) {
      lunchSlot.recipeId = linkedParent.recipeId;
      lunchSlot.isLeftover = true;
      lunchSlot.parentSlotId = linkedParent.id;
      leftoversScheduled++;
    } else {
      const chosen = pickRecipe('lunch', i, false);
      if (chosen) {
        lunchSlot.recipeId = chosen.id;
      }
    }
  }

  // If targetLeftovers is still unmet (e.g. > 5), convert eligible later dinners to leftovers of earlier batch-friendly dinners
  if (leftoversScheduled < targetLeftovers) {
    for (let i = 2; i < days.length && leftoversScheduled < targetLeftovers; i++) {
      const day = days[i];
      if (day.isDayClosed) continue;
      const dinnerSlot = day.slots.find((s) => s.mealType === 'dinner' && !s.isLeftover);
      if (!dinnerSlot) continue;

      // Check if an earlier dinner 2 days ago can feed this dinner
      const prevDay = days[i - 2];
      if (prevDay.isDayClosed) continue;
      const prevDinner = prevDay.slots.find(
        (s) => s.mealType === 'dinner' && s.status === 'planned' && !s.isLeftover && s.recipeId
      );
      if (!prevDinner?.recipeId) continue;
      const prevRecipe = recipeMap.get(prevDinner.recipeId);
      if (prevRecipe && prevRecipe.leftoverFriendlyScore >= 4 && 2 <= prevRecipe.maxLeftoverDays) {
        dinnerSlot.recipeId = prevDinner.recipeId;
        dinnerSlot.isLeftover = true;
        dinnerSlot.parentSlotId = prevDinner.id;
        leftoversScheduled++;
      }
    }
  }

  const rawPlan: WeeklyMealPlan = {
    id: `plan-${weekStartDate}`,
    weekStartDate,
    targetLeftoverMealsPerWeek: targetLeftovers,
    days,
  };

  return reconcileWeeklyPlanLeftovers(rawPlan, recipeMap);
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
