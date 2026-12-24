import { describe, expect, it } from 'vitest';
import {
  findSlotById,
  getEligibleParentCookSlots,
  reconcileWeeklyPlanLeftovers,
} from '../src/domain/leftoverEngine';
import { SEED_RECIPES } from '../src/data/seedRecipes';
import { WeeklyMealPlan } from '../src/types/models';

const recipeMap = new Map(SEED_RECIPES.map((r) => [r.id, r]));

function buildSamplePlan(): WeeklyMealPlan {
  return {
    id: 'plan-test',
    weekStartDate: '2026-12-21',
    targetLeftoverMealsPerWeek: 2,
    days: [
      {
        date: '2026-12-21',
        dayOfWeek: 'Mon',
        isDayClosed: false,
        slots: [
          {
            id: 'mon-dinner',
            date: '2026-12-21',
            dayOfWeek: 'Mon',
            mealType: 'dinner',
            status: 'planned',
            recipeId: 'rec-palak-paneer',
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
            id: 'tue-lunch',
            date: '2026-12-22',
            dayOfWeek: 'Tue',
            mealType: 'lunch',
            status: 'planned',
            recipeId: 'rec-palak-paneer',
            isLeftover: true,
            parentSlotId: 'mon-dinner',
            batchServingsToCook: 0,
          },
        ],
      },
      {
        date: '2026-12-23',
        dayOfWeek: 'Wed',
        isDayClosed: false,
        slots: [
          {
            id: 'wed-lunch',
            date: '2026-12-23',
            dayOfWeek: 'Wed',
            mealType: 'lunch',
            status: 'planned',
            recipeId: 'rec-palak-paneer',
            isLeftover: true,
            parentSlotId: 'mon-dinner',
            batchServingsToCook: 0,
          },
        ],
      },
    ],
  };
}

describe('Leftover & Batch-Cooking Reconciliation Engine', () => {
  it('computes cook batchServingsToCook = 1 + active linked leftovers and 0 on leftover slots', () => {
    const plan = reconcileWeeklyPlanLeftovers(buildSamplePlan(), recipeMap);
    expect(findSlotById(plan, 'mon-dinner')?.slot.batchServingsToCook).toBe(3);
    expect(findSlotById(plan, 'tue-lunch')?.slot.batchServingsToCook).toBe(0);
    expect(findSlotById(plan, 'wed-lunch')?.slot.batchServingsToCook).toBe(0);
  });

  it('decrements parent batchServingsToCook immediately when a leftover slot is skipped', () => {
    const draft = buildSamplePlan();
    draft.days[1].slots[0].status = 'skipped'; // Skip Tue lunch leftover
    const plan = reconcileWeeklyPlanLeftovers(draft, recipeMap);

    expect(findSlotById(plan, 'mon-dinner')?.slot.batchServingsToCook).toBe(2);
    expect(findSlotById(plan, 'tue-lunch')?.slot.batchServingsToCook).toBe(0);
    expect(findSlotById(plan, 'wed-lunch')?.slot.isLeftover).toBe(true);
  });

  it('promotes earliest active leftover to new cook slot when original cook day is closed/skipped', () => {
    const draft = buildSamplePlan();
    draft.days[0].isDayClosed = true; // Close Monday!
    const plan = reconcileWeeklyPlanLeftovers(draft, recipeMap);

    const mon = findSlotById(plan, 'mon-dinner')!.slot;
    const tue = findSlotById(plan, 'tue-lunch')!.slot;
    const wed = findSlotById(plan, 'wed-lunch')!.slot;

    expect(mon.status).toBe('skipped');
    expect(mon.batchServingsToCook).toBe(0);

    // Tue lunch automatically promoted to cook slot feeding Tue + Wed
    expect(tue.isLeftover).toBe(false);
    expect(tue.parentSlotId).toBeUndefined();
    expect(tue.batchServingsToCook).toBe(2);

    // Wed lunch cleanly re-parented to Tue lunch
    expect(wed.isLeftover).toBe(true);
    expect(wed.parentSlotId).toBe('tue-lunch');
    expect(wed.batchServingsToCook).toBe(0);
  });

  it('returns only earlier cook slots within maxLeftoverDays as eligible parents', () => {
    const plan = reconcileWeeklyPlanLeftovers(buildSamplePlan(), recipeMap);
    const eligibleForTue = getEligibleParentCookSlots(plan, 'tue-lunch', recipeMap);
    expect(eligibleForTue.map((c) => c.slot.id)).toEqual(['mon-dinner']);

    const eligibleForMon = getEligibleParentCookSlots(plan, 'mon-dinner', recipeMap);
    expect(eligibleForMon).toHaveLength(0);
  });
});
