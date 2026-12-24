import { describe, expect, it } from 'vitest';
import {
  recomputePreferenceStats,
  upsertFeedbackLog,
} from '../src/domain/ratingEngine';
import { SEED_RECIPES } from '../src/data/seedRecipes';
import { FeedbackLogEntry, MealSlot } from '../src/types/models';

const sampleSlotA: MealSlot = {
  id: '2026-12-21-mon-dinner',
  date: '2026-12-21',
  dayOfWeek: 'Mon',
  mealType: 'dinner',
  status: 'planned',
  recipeId: 'rec-palak-paneer',
  isLeftover: false,
  batchServingsToCook: 1,
};

const sampleSlotB: MealSlot = {
  id: '2026-12-23-wed-dinner',
  date: '2026-12-23',
  dayOfWeek: 'Wed',
  mealType: 'dinner',
  status: 'planned',
  recipeId: 'rec-palak-paneer',
  isLeftover: false,
  batchServingsToCook: 1,
};

describe('Rating & "Didn\'t Eat" Preference Stats Engine', () => {
  it('never penalizes averageRating or recommendationWeight when a meal is marked did_not_eat', () => {
    let log: FeedbackLogEntry[] = [];
    log = upsertFeedbackLog(log, sampleSlotA, 'Silky Palak Paneer', 'rated', 5, 'Amazing!');
    const statsAfterRating = recomputePreferenceStats(SEED_RECIPES, log);
    const stat1 = statsAfterRating['rec-palak-paneer'];

    expect(stat1.averageRating).toBe(5);
    expect(stat1.timesCooked).toBe(1);
    expect(stat1.timesDidNotEat).toBe(0);
    expect(stat1.recommendationWeight).toBeGreaterThan(1.4);

    // Mark second occurrence as did_not_eat
    log = upsertFeedbackLog(log, sampleSlotB, 'Silky Palak Paneer', 'did_not_eat', undefined, 'Ate out');
    const statsAfterDidNotEat = recomputePreferenceStats(SEED_RECIPES, log);
    const stat2 = statsAfterDidNotEat['rec-palak-paneer'];

    expect(stat2.ratings).toEqual([5]);
    expect(stat2.averageRating).toBe(5);
    expect(stat2.timesCooked).toBe(1);
    expect(stat2.timesDidNotEat).toBe(1);
    expect(stat2.recommendationWeight).toBe(stat1.recommendationWeight);
  });

  it('updates feedback idempotently on the same slot without double-counting', () => {
    let log: FeedbackLogEntry[] = [];
    log = upsertFeedbackLog(log, sampleSlotA, 'Silky Palak Paneer', 'rated', 2);
    log = upsertFeedbackLog(log, sampleSlotA, 'Silky Palak Paneer', 'rated', 5);
    const stats = recomputePreferenceStats(SEED_RECIPES, log);
    const stat = stats['rec-palak-paneer'];

    expect(stat.ratings).toEqual([5]);
    expect(stat.timesCooked).toBe(1);
    expect(stat.averageRating).toBe(5);

    // Switching the same slot from rated -> did_not_eat removes the rating cleanly
    log = upsertFeedbackLog(log, sampleSlotA, 'Silky Palak Paneer', 'did_not_eat');
    const statsSwitched = recomputePreferenceStats(SEED_RECIPES, log);
    const statSwitched = statsSwitched['rec-palak-paneer'];

    expect(statSwitched.ratings).toEqual([]);
    expect(statSwitched.timesCooked).toBe(0);
    expect(statSwitched.timesDidNotEat).toBe(1);
    expect(statSwitched.recommendationWeight).toBe(1.0);
  });
});
