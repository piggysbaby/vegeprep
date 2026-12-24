import { DayPlan, MealSlot, MealType, Recipe, WeeklyMealPlan } from '../types/models';

const MEAL_ORDER: Record<MealType, number> = {
  breakfast: 0,
  lunch: 1,
  snack: 2,
  dinner: 3,
};

export function diffDaysIso(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.split('-').map(Number);
  const [ey, em, ed] = endIso.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
}

function compareSlotChronology(a: MealSlot, b: MealSlot): number {
  const dayDiff = diffDaysIso(b.date, a.date);
  if (dayDiff !== 0) return dayDiff;
  return MEAL_ORDER[a.mealType] - MEAL_ORDER[b.mealType];
}

function clonePlan(plan: WeeklyMealPlan): WeeklyMealPlan {
  return {
    ...plan,
    days: plan.days.map((day) => ({
      ...day,
      slots: day.slots.map((slot) => ({
        ...slot,
        feedback: slot.feedback ? { ...slot.feedback } : undefined,
      })),
    })),
  };
}

/**
 * Reconciles every batch-cooking & leftover link invariant across a weekly meal plan:
 * 1. Closed days force all slots to status='skipped'.
 * 2. If a cook slot is skipped (or its recipe changed) while active leftover slots point to it,
 *    the earliest chronologically active leftover slot is promoted to the new cook slot,
 *    and remaining active leftovers are re-parented to it.
 * 3. Any active leftover slot whose parent is missing, invalid, or exceeds maxLeftoverDays
 *    is promoted to a standalone cook slot so groceries are never under-counted.
 * 4. Every active cook slot has batchServingsToCook = 1 + active linked leftovers.
 * 5. Every leftover or skipped slot has batchServingsToCook = 0.
 */
export function reconcileWeeklyPlanLeftovers(
  inputPlan: WeeklyMealPlan,
  recipeMap: Map<string, Recipe>
): WeeklyMealPlan {
  const plan = clonePlan(inputPlan);

  // Enforce closed day status on slots
  for (const day of plan.days) {
    if (day.isDayClosed) {
      for (const slot of day.slots) {
        slot.status = 'skipped';
      }
    }
  }

  const allSlots: MealSlot[] = plan.days.flatMap((d) => d.slots);
  const slotById = new Map<string, MealSlot>();
  for (const s of allSlots) {
    slotById.set(s.id, s);
  }

  // Group active leftovers by their current parentSlotId to handle skipped/changed parents cleanly
  const activeLeftoversByParent = new Map<string, MealSlot[]>();
  for (const slot of allSlots) {
    if (slot.status === 'planned' && slot.isLeftover && slot.parentSlotId) {
      const list = activeLeftoversByParent.get(slot.parentSlotId) ?? [];
      list.push(slot);
      activeLeftoversByParent.set(slot.parentSlotId, list);
    }
  }

  // Check each parent referenced by active leftovers
  for (const [parentId, children] of activeLeftoversByParent.entries()) {
    const parent = slotById.get(parentId);
    children.sort(compareSlotChronology);

    const parentValid =
      parent &&
      parent.status === 'planned' &&
      !parent.isLeftover &&
      Boolean(parent.recipeId) &&
      children.every((child) => {
        if (!child.recipeId || child.recipeId !== parent.recipeId) return false;
        const recipe = recipeMap.get(parent.recipeId);
        const maxDays = recipe?.maxLeftoverDays ?? 3;
        const delta = diffDaysIso(parent.date, child.date);
        if (delta < 0 || delta > maxDays) return false;
        if (delta === 0 && MEAL_ORDER[child.mealType] <= MEAL_ORDER[parent.mealType]) return false;
        return true;
      });

    if (!parentValid) {
      // Check per-child validity if parent is still active; otherwise promote earliest child
      if (parent && parent.status === 'planned' && !parent.isLeftover && parent.recipeId) {
        for (const child of children) {
          const recipe = parent.recipeId ? recipeMap.get(parent.recipeId) : undefined;
          const maxDays = recipe?.maxLeftoverDays ?? 3;
          const delta = diffDaysIso(parent.date, child.date);
          const childStillValid =
            child.recipeId === parent.recipeId &&
            delta >= 0 &&
            delta <= maxDays &&
            (delta > 0 || MEAL_ORDER[child.mealType] > MEAL_ORDER[parent.mealType]);
          if (!childStillValid) {
            child.isLeftover = false;
            child.parentSlotId = undefined;
          }
        }
      } else {
        // Parent was skipped or removed -> promote earliest active leftover with a recipe
        const validChildren = children.filter((c) => Boolean(c.recipeId));
        if (validChildren.length > 0) {
          const newParent = validChildren[0];
          newParent.isLeftover = false;
          newParent.parentSlotId = undefined;
          const recipe = newParent.recipeId ? recipeMap.get(newParent.recipeId) : undefined;
          const maxDays = recipe?.maxLeftoverDays ?? 3;

          for (let i = 1; i < validChildren.length; i++) {
            const sibling = validChildren[i];
            const delta = diffDaysIso(newParent.date, sibling.date);
            if (sibling.recipeId === newParent.recipeId && delta >= 0 && delta <= maxDays) {
              sibling.isLeftover = true;
              sibling.parentSlotId = newParent.id;
            } else {
              sibling.isLeftover = false;
              sibling.parentSlotId = undefined;
            }
          }
        }
      }
    }
  }

  // Handle any active leftover slot that somehow lacked parentSlotId or pointed to itself
  for (const slot of allSlots) {
    if (slot.status === 'planned' && slot.isLeftover) {
      const parent = slot.parentSlotId ? slotById.get(slot.parentSlotId) : undefined;
      if (
        !parent ||
        parent.id === slot.id ||
        parent.status !== 'planned' ||
        parent.isLeftover ||
        !parent.recipeId ||
        parent.recipeId !== slot.recipeId
      ) {
        slot.isLeftover = false;
        slot.parentSlotId = undefined;
      }
    }
  }

  // Recompute batchServingsToCook across all slots
  const childCounts = new Map<string, number>();
  for (const slot of allSlots) {
    if (slot.status === 'planned' && slot.isLeftover && slot.parentSlotId) {
      childCounts.set(slot.parentSlotId, (childCounts.get(slot.parentSlotId) ?? 0) + 1);
    }
  }

  for (const slot of allSlots) {
    if (slot.status === 'skipped' || !slot.recipeId) {
      slot.batchServingsToCook = 0;
    } else if (slot.isLeftover) {
      slot.batchServingsToCook = 0;
    } else {
      slot.batchServingsToCook = 1 + (childCounts.get(slot.id) ?? 0);
    }
  }

  return plan;
}

export function getLinkedLeftoversForCookSlot(
  plan: WeeklyMealPlan,
  cookSlotId: string
): MealSlot[] {
  const result: MealSlot[] = [];
  for (const day of plan.days) {
    for (const slot of day.slots) {
      if (slot.status === 'planned' && slot.isLeftover && slot.parentSlotId === cookSlotId) {
        result.push(slot);
      }
    }
  }
  return result.sort(compareSlotChronology);
}

export function findSlotById(plan: WeeklyMealPlan, slotId: string): { day: DayPlan; slot: MealSlot } | null {
  for (const day of plan.days) {
    const slot = day.slots.find((s) => s.id === slotId);
    if (slot) return { day, slot };
  }
  return null;
}

/**
 * Returns active earlier cook slots whose recipe reheats well (leftoverFriendlyScore >= 3)
 * and falls within maxLeftoverDays of targetSlotId.
 */
export function getEligibleParentCookSlots(
  plan: WeeklyMealPlan,
  targetSlotId: string,
  recipeMap: Map<string, Recipe>
): Array<{ slot: MealSlot; recipe: Recipe; dayDelta: number }> {
  const target = findSlotById(plan, targetSlotId);
  if (!target) return [];

  const candidates: Array<{ slot: MealSlot; recipe: Recipe; dayDelta: number }> = [];
  for (const day of plan.days) {
    for (const slot of day.slots) {
      if (slot.id === targetSlotId) continue;
      if (slot.status !== 'planned' || slot.isLeftover || !slot.recipeId) continue;
      const recipe = recipeMap.get(slot.recipeId);
      if (!recipe || recipe.leftoverFriendlyScore < 3) continue;

      const delta = diffDaysIso(slot.date, target.slot.date);
      if (delta < 0 || delta > recipe.maxLeftoverDays) continue;
      if (delta === 0 && MEAL_ORDER[target.slot.mealType] <= MEAL_ORDER[slot.mealType]) continue;

      candidates.push({ slot, recipe, dayDelta: delta });
    }
  }

  return candidates.sort((a, b) => a.dayDelta - b.dayDelta);
}

/**
 * Finds the best next open lunch/dinner slot (typically next day's lunch)
 * to turn into a leftover of the given cook slot with 1 tap.
 */
export function getNextEligibleLeftoverTarget(
  plan: WeeklyMealPlan,
  cookSlotId: string,
  recipeMap: Map<string, Recipe>
): MealSlot | null {
  const cook = findSlotById(plan, cookSlotId);
  if (!cook || cook.slot.status !== 'planned' || cook.slot.isLeftover || !cook.slot.recipeId) {
    return null;
  }
  const recipe = recipeMap.get(cook.slot.recipeId);
  if (!recipe || recipe.leftoverFriendlyScore < 3) return null;

  const preferredMealTypes: MealType[] =
    cook.slot.mealType === 'dinner'
      ? ['lunch', 'dinner']
      : cook.slot.mealType === 'breakfast'
        ? ['breakfast']
        : ['lunch', 'dinner'];

  for (const day of plan.days) {
    if (day.isDayClosed) continue;
    const delta = diffDaysIso(cook.slot.date, day.date);
    if (delta < 1 || delta > recipe.maxLeftoverDays) continue;
    for (const mt of preferredMealTypes) {
      const candidate = day.slots.find(
        (s) => s.mealType === mt && s.status === 'planned' && s.parentSlotId !== cookSlotId
      );
      if (candidate) return candidate;
    }
  }
  return null;
}

export function countActiveLeftoverMeals(plan: WeeklyMealPlan): number {
  let count = 0;
  for (const day of plan.days) {
    for (const slot of day.slots) {
      if (slot.status === 'planned' && slot.isLeftover && slot.recipeId) {
        count++;
      }
    }
  }
  return count;
}
