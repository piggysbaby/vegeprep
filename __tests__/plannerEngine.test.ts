import { describe, expect, it } from 'vitest';
import {
  generateWeeklyMealPlan,
  isRecipeAllowedByPreferences,
} from '../src/domain/plannerEngine';
import { countActiveLeftoverMeals } from '../src/domain/leftoverEngine';
import { recomputePreferenceStats } from '../src/domain/ratingEngine';
import { SEED_RECIPES } from '../src/data/seedRecipes';
import { DEFAULT_USER_PREFERENCES, UserPreferences } from '../src/types/models';

describe('Anti-Repetition Weekly Planner Engine', () => {
  it('generates a high-variety 7-day plan with no duplicate dinners and linked leftovers', () => {
    const stats = recomputePreferenceStats(SEED_RECIPES, []);
    const plan = generateWeeklyMealPlan({
      recipes: SEED_RECIPES,
      preferences: { ...DEFAULT_USER_PREFERENCES, targetLeftoverMealsPerWeek: 4 },
      stats,
      weekStartDate: '2026-12-21',
    });

    expect(plan.days).toHaveLength(7);

    // Every dinner across the 7 open days should be a unique recipe (zero repetition)
    const dinnerIds = plan.days
      .map((d) => d.slots.find((s) => s.mealType === 'dinner')?.recipeId)
      .filter((id): id is string => Boolean(id));
    expect(new Set(dinnerIds).size).toBe(7);

    // Should schedule target leftover meals automatically
    expect(countActiveLeftoverMeals(plan)).toBe(4);

    // Should span at least 5 distinct global cuisines across the week
    const recipeMap = new Map(SEED_RECIPES.map((r) => [r.id, r]));
    const cuisines = new Set(
      plan.days
        .flatMap((d) => d.slots)
        .map((s) => (s.recipeId ? recipeMap.get(s.recipeId)?.cuisine : undefined))
        .filter(Boolean)
    );
    expect(cuisines.size).toBeGreaterThanOrEqual(5);
  });

  it('strictly respects vegan, gluten-free, and peanut allergen exclusions', () => {
    const prefs: UserPreferences = {
      ...DEFAULT_USER_PREFERENCES,
      dietaryMode: 'vegan',
      dairyFree: true,
      eggFree: true,
      glutenFree: true,
      excludedAllergens: ['peanuts'],
    };

    const allowed = SEED_RECIPES.filter((r) => isRecipeAllowedByPreferences(r, prefs));
    expect(allowed.length).toBeGreaterThan(0);

    for (const r of allowed) {
      expect(r.tags).toContain('vegan');
      expect(r.tags).toContain('gluten-free');
      const allIngs = r.ingredients.map((i) => i.name).join(' ');
      expect(allIngs).not.toMatch(/peanut/i);
    }
  });

  it('preserves closed days when regenerating the week', () => {
    const stats = recomputePreferenceStats(SEED_RECIPES, []);
    const firstPlan = generateWeeklyMealPlan({
      recipes: SEED_RECIPES,
      preferences: DEFAULT_USER_PREFERENCES,
      stats,
      weekStartDate: '2026-12-21',
    });
    firstPlan.days[4].isDayClosed = true;
    firstPlan.days[4].closeReason = 'Dinner with friends';

    const regenerated = generateWeeklyMealPlan({
      recipes: SEED_RECIPES,
      preferences: DEFAULT_USER_PREFERENCES,
      stats,
      weekStartDate: '2026-12-21',
      previousPlan: firstPlan,
      preserveClosedDays: true,
      seedOffset: 2,
    });

    expect(regenerated.days[4].isDayClosed).toBe(true);
    expect(regenerated.days[4].closeReason).toBe('Dinner with friends');
    expect(regenerated.days[4].slots.every((s) => s.status === 'skipped')).toBe(true);
  });
});
