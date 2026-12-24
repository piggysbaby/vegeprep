import { describe, expect, it } from 'vitest';
import { buildGroceryList } from '../src/domain/groceryEngine';
import { reconcileWeeklyPlanLeftovers } from '../src/domain/leftoverEngine';
import { SEED_RECIPES } from '../src/data/seedRecipes';
import { GroceryItem, WeeklyMealPlan } from '../src/types/models';

const recipeMap = new Map(SEED_RECIPES.map((r) => [r.id, r]));

describe('Smart Auto-Generated Grocery Engine', () => {
  it('never double-counts leftover slots and scales accurately with batchServingsToCook & householdSize', () => {
    const plan: WeeklyMealPlan = reconcileWeeklyPlanLeftovers(
      {
        id: 'p1',
        weekStartDate: '2026-12-21',
        targetLeftoverMealsPerWeek: 1,
        days: [
          {
            date: '2026-12-21',
            dayOfWeek: 'Mon',
            isDayClosed: false,
            slots: [
              {
                id: 'mon-d',
                date: '2026-12-21',
                dayOfWeek: 'Mon',
                mealType: 'dinner',
                status: 'planned',
                recipeId: 'rec-palak-paneer', // baseServings = 2, paneer = 225g
                isLeftover: false,
                batchServingsToCook: 2,
              },
            ],
          },
          {
            date: '2026-12-22',
            dayOfWeek: 'Tue',
            isDayClosed: false,
            slots: [
              {
                id: 'tue-l',
                date: '2026-12-22',
                dayOfWeek: 'Tue',
                mealType: 'lunch',
                status: 'planned',
                recipeId: 'rec-palak-paneer',
                isLeftover: true,
                parentSlotId: 'mon-d',
                batchServingsToCook: 0,
              },
            ],
          },
        ],
      },
      recipeMap
    );

    // Household 1: batchServingsToCook=2 / baseServings=2 => scale 1.0 => 225g paneer
    const groceriesH1 = buildGroceryList(plan, SEED_RECIPES, [], 1);
    const paneerH1 = groceriesH1.find((g) => g.normalizedName === 'paneer');
    expect(paneerH1?.totalQuantity).toBe(225);
    expect(paneerH1?.unit).toBe('g');
    expect(paneerH1?.sourceRecipes).toHaveLength(1);

    // Household 2: scale 2.0 => 450g paneer
    const groceriesH2 = buildGroceryList(plan, SEED_RECIPES, [], 2);
    const paneerH2 = groceriesH2.find((g) => g.normalizedName === 'paneer');
    expect(paneerH2?.totalQuantity).toBe(450);
  });

  it('merges overlapping ingredients across recipes and preserves checked state and manual items', () => {
    const plan: WeeklyMealPlan = reconcileWeeklyPlanLeftovers(
      {
        id: 'p2',
        weekStartDate: '2026-12-21',
        targetLeftoverMealsPerWeek: 0,
        days: [
          {
            date: '2026-12-21',
            dayOfWeek: 'Mon',
            isDayClosed: false,
            slots: [
              {
                id: 'mon-d',
                date: '2026-12-21',
                dayOfWeek: 'Mon',
                mealType: 'dinner',
                status: 'planned',
                recipeId: 'rec-harissa-chickpea-bowl', // chickpeas 1 can (base 2) -> 0.5 can
                isLeftover: false,
                batchServingsToCook: 1,
              },
            ],
          },
          {
            date: '2026-12-22',
            dayOfWeek: 'Tue',
            isDayClosed: false,
            slots: [
              {
                id: 'tue-d',
                date: '2026-12-22',
                dayOfWeek: 'Tue',
                mealType: 'dinner',
                status: 'planned',
                recipeId: 'rec-chana-masala', // chickpeas 1.5 can (base 2) -> 0.75 can
                isLeftover: false,
                batchServingsToCook: 1,
              },
            ],
          },
        ],
      },
      recipeMap
    );

    const firstPass = buildGroceryList(plan, SEED_RECIPES, [], 1);
    const chickpeas = firstPass.find((g) => g.normalizedName === 'chickpeas');
    expect(chickpeas?.totalQuantity).toBe(1.25); // 0.5 + 0.75
    expect(chickpeas?.sourceRecipes).toHaveLength(2);

    // Check off chickpeas & add manual item, then skip Tuesday
    const manualItem: GroceryItem = {
      id: 'manual::oat-milk',
      normalizedName: 'oat milk',
      displayName: 'Oat Milk',
      totalQuantity: 1,
      unit: 'whole',
      category: 'Dairy & Eggs',
      checked: false,
      alreadyHaveInPantry: false,
      isManualItem: true,
      sourceRecipes: [],
    };
    const mutatedExisting = [
      ...firstPass.map((i) =>
        i.normalizedName === 'chickpeas' ? { ...i, checked: true } : i
      ),
      manualItem,
    ];

    plan.days[1].isDayClosed = true;
    const reconciledAfterSkip = reconcileWeeklyPlanLeftovers(plan, recipeMap);
    const secondPass = buildGroceryList(reconciledAfterSkip, SEED_RECIPES, mutatedExisting, 1);

    const updatedChickpeas = secondPass.find((g) => g.normalizedName === 'chickpeas');
    expect(updatedChickpeas?.totalQuantity).toBe(0.5);
    expect(updatedChickpeas?.checked).toBe(true); // Preserved!
    expect(secondPass.some((i) => i.id === 'manual::oat-milk')).toBe(true); // Manual preserved!
  });
});
