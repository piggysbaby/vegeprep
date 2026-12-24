import { FeedbackLogEntry, MealSlot, Recipe, RecipePreferenceStats } from '../types/models';

/**
 * Computes dynamic recommendation weight from average 1-5 rating.
 * - Unrated recipes default to 1.0 (neutral, encouraging discovery).
 * - High ratings (4-5) boost up to 1.45.
 * - Low ratings (1-2) downweight to 0.35-0.65 so disliked recipes appear rarely.
 * - "did_not_eat" entries NEVER affect ratings or recommendationWeight.
 */
export function computeRecommendationWeight(ratings: number[]): number {
  if (ratings.length === 0) return 1.0;
  const avg = ratings.reduce((sum, r) => sum + r, 0) / ratings.length;
  // Map 1..5 -> 0.35..1.45 smoothly around 3.0 = 1.0
  if (avg >= 3) {
    return Math.round((1.0 + ((avg - 3) / 2) * 0.45) * 100) / 100;
  }
  return Math.round((0.35 + ((avg - 1) / 2) * 0.65) * 100) / 100;
}

export function createEmptyPreferenceStats(recipeId: string): RecipePreferenceStats {
  return {
    recipeId,
    ratings: [],
    averageRating: 0,
    timesCooked: 0,
    timesDidNotEat: 0,
    recommendationWeight: 1.0,
  };
}

/**
 * Recomputes RecipePreferenceStats cleanly from the full FeedbackLogEntry ledger
 * plus any lastScheduledDate metadata. Guarantees idempotency when a user edits
 * a slot's rating or switches between "rated" and "did_not_eat".
 */
export function recomputePreferenceStats(
  recipes: Recipe[],
  feedbackLog: FeedbackLogEntry[],
  previousStats: Record<string, RecipePreferenceStats> = {}
): Record<string, RecipePreferenceStats> {
  const statsMap: Record<string, RecipePreferenceStats> = {};

  for (const recipe of recipes) {
    statsMap[recipe.id] = {
      ...createEmptyPreferenceStats(recipe.id),
      lastScheduledDate: previousStats[recipe.id]?.lastScheduledDate,
    };
  }

  for (const entry of feedbackLog) {
    if (!statsMap[entry.recipeId]) {
      statsMap[entry.recipeId] = {
        ...createEmptyPreferenceStats(entry.recipeId),
        lastScheduledDate: previousStats[entry.recipeId]?.lastScheduledDate,
      };
    }
    const stat = statsMap[entry.recipeId];
    if (entry.status === 'rated' && typeof entry.rating === 'number') {
      stat.ratings.push(entry.rating);
      stat.timesCooked += 1;
    } else if (entry.status === 'did_not_eat') {
      // Strictly tracked separately; NEVER penalizes rating or recommendationWeight
      stat.timesDidNotEat += 1;
    }
  }

  for (const stat of Object.values(statsMap)) {
    if (stat.ratings.length > 0) {
      const sum = stat.ratings.reduce((acc, r) => acc + r, 0);
      stat.averageRating = Math.round((sum / stat.ratings.length) * 10) / 10;
    } else {
      stat.averageRating = 0;
    }
    stat.recommendationWeight = computeRecommendationWeight(stat.ratings);
  }

  return statsMap;
}

/**
 * Upserts a feedback log entry keyed by slotId so re-rating or changing a slot
 * from "rated" to "did_not_eat" is always idempotent.
 */
export function upsertFeedbackLog(
  existingLog: FeedbackLogEntry[],
  slot: MealSlot,
  recipeTitle: string,
  status: 'rated' | 'did_not_eat',
  rating?: 1 | 2 | 3 | 4 | 5,
  notes?: string,
  loggedAt = new Date().toISOString()
): FeedbackLogEntry[] {
  if (!slot.recipeId) return existingLog;

  const entry: FeedbackLogEntry = {
    id: `fb::${slot.id}`,
    slotId: slot.id,
    recipeId: slot.recipeId,
    recipeTitle,
    date: slot.date,
    dayOfWeek: slot.dayOfWeek,
    mealType: slot.mealType,
    status,
    rating: status === 'rated' ? rating : undefined,
    notes: notes?.trim() || undefined,
    loggedAt,
  };

  const withoutExisting = existingLog.filter((item) => item.slotId !== slot.id);
  return [entry, ...withoutExisting];
}
