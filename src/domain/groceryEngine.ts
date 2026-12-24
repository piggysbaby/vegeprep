import {
  GROCERY_AISLE_ORDER,
  GroceryCategory,
  GroceryItem,
  GrocerySourceContribution,
  Recipe,
  WeeklyMealPlan,
} from '../types/models';
import {
  fromBaseQuantity,
  getMergeBucketKey,
  normalizeIngredientName,
  normalizeUnit,
  roundClean,
  toBaseQuantity,
  UnitFamily,
} from './unitNormalizer';

interface AggregationBucket {
  key: string;
  normalizedName: string;
  displayName: string;
  category: GroceryCategory;
  family: UnitFamily;
  preferredUnit: string;
  baseQuantity: number;
  isPantryStaple: boolean;
  sourceRecipes: GrocerySourceContribution[];
}

function cleanDisplayName(raw: string): string {
  // Strip prep instructions after a comma (e.g., "Yellow Onion, diced" -> "Yellow Onion")
  const base = raw.split(',')[0].trim();
  return base.length > 0 ? base : raw.trim();
}

/**
 * Automatically builds the aisle-grouped grocery list from the active WeeklyMealPlan.
 * - Excludes skipped days and skipped slots.
 * - Never double-counts leftover slots (uses cook slots' batchServingsToCook exclusively).
 * - Merges identical normalized ingredients across recipes and converts compatible units.
 * - Preserves checked, alreadyHaveInPantry, and manual items across updates.
 */
export function buildGroceryList(
  plan: WeeklyMealPlan,
  recipes: Recipe[],
  existingItems: GroceryItem[],
  householdSize = 1
): GroceryItem[] {
  const recipeMap = new Map<string, Recipe>(recipes.map((r) => [r.id, r]));
  const safeHousehold = Math.max(1, Math.round(householdSize));

  // Index existing user states (checked / alreadyHaveInPantry) by deterministic item ID
  const existingStateById = new Map<string, Pick<GroceryItem, 'checked' | 'alreadyHaveInPantry'>>();
  const manualItems: GroceryItem[] = [];
  for (const item of existingItems) {
    if (item.isManualItem) {
      manualItems.push(item);
    } else {
      existingStateById.set(item.id, {
        checked: item.checked,
        alreadyHaveInPantry: item.alreadyHaveInPantry,
      });
    }
  }

  const buckets = new Map<string, AggregationBucket>();

  for (const day of plan.days) {
    if (day.isDayClosed) continue;
    for (const slot of day.slots) {
      // Only active cook slots generate groceries; leftover slots have batchServingsToCook = 0
      if (slot.status !== 'planned' || slot.isLeftover || !slot.recipeId || slot.batchServingsToCook <= 0) {
        continue;
      }

      const recipe = recipeMap.get(slot.recipeId);
      if (!recipe) continue;

      const scaleFactor = (slot.batchServingsToCook * safeHousehold) / Math.max(1, recipe.baseServings);

      for (const ing of recipe.ingredients) {
        const normalizedName = normalizeIngredientName(ing.name);
        const normalizedUnit = normalizeUnit(ing.unit);
        const bucketKey = getMergeBucketKey(normalizedName, normalizedUnit);
        const scaledQty = ing.quantity * scaleFactor;
        const { baseQuantity, family, canonical } = toBaseQuantity(scaledQty, normalizedUnit);

        const existing = buckets.get(bucketKey);
        if (!existing) {
          buckets.set(bucketKey, {
            key: bucketKey,
            normalizedName,
            displayName: cleanDisplayName(ing.displayName),
            category: ing.category,
            family,
            preferredUnit: canonical,
            baseQuantity,
            isPantryStaple: Boolean(ing.isPantryStaple),
            sourceRecipes: [
              {
                recipeId: recipe.id,
                recipeTitle: recipe.title,
                quantityContribution: roundClean(scaledQty, 2),
                dayOfWeek: day.dayOfWeek,
              },
            ],
          });
        } else {
          existing.baseQuantity += baseQuantity;
          existing.isPantryStaple = existing.isPantryStaple && Boolean(ing.isPantryStaple);
          // Prefer non-spoon metric if mixed, or keep larger unit preference
          if (existing.family === 'volume' && (canonical === 'cup' || canonical === 'tbsp')) {
            existing.preferredUnit = canonical;
          }
          const existingSource = existing.sourceRecipes.find(
            (s) => s.recipeId === recipe.id && s.dayOfWeek === day.dayOfWeek
          );
          if (existingSource) {
            existingSource.quantityContribution = roundClean(
              existingSource.quantityContribution + scaledQty,
              2
            );
          } else {
            existing.sourceRecipes.push({
              recipeId: recipe.id,
              recipeTitle: recipe.title,
              quantityContribution: roundClean(scaledQty, 2),
              dayOfWeek: day.dayOfWeek,
            });
          }
        }
      }
    }
  }

  const autoItems: GroceryItem[] = [];
  for (const bucket of buckets.values()) {
    const id = `auto::${bucket.key}`;
    const prevState = existingStateById.get(id);
    const converted = fromBaseQuantity(bucket.baseQuantity, bucket.family, bucket.preferredUnit);

    autoItems.push({
      id,
      normalizedName: bucket.normalizedName,
      displayName: bucket.displayName,
      totalQuantity: converted.quantity,
      unit: converted.unit,
      category: bucket.category,
      checked: prevState?.checked ?? false,
      alreadyHaveInPantry: prevState?.alreadyHaveInPantry ?? false,
      isManualItem: false,
      isPantryStaple: bucket.isPantryStaple,
      sourceRecipes: bucket.sourceRecipes,
    });
  }

  const combined = [...autoItems, ...manualItems];

  // Sort by supermarket aisle order, then display name
  const aisleRank = new Map<GroceryCategory, number>(
    GROCERY_AISLE_ORDER.map((cat, idx) => [cat, idx])
  );

  combined.sort((a, b) => {
    const rankDiff = (aisleRank.get(a.category) ?? 99) - (aisleRank.get(b.category) ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return a.displayName.localeCompare(b.displayName);
  });

  return combined;
}
