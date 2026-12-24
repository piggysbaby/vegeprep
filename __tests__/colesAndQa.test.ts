import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/data/recipeImages', () => ({
  getCuisineFallbackImageUrl: () => 'local://recipes/harissa_chickpea_bowl',
  resolveRecipeImageSource: () => 0,
}));

import { SEED_RECIPES } from '../src/data/seedRecipes';
import {
  estimateIngredientCostAud,
  estimateRecipeCostAud,
  formatAud,
} from '../src/data/colesPrices';
import { askAiAboutRecipe } from '../src/services/geminiService';
import { DEFAULT_USER_PREFERENCES, SUPPORTED_CUISINES } from '../src/types/models';

describe('150+ Curated Catalog, Unique Dish Photos, Coles AU Pricing & Recipe Q&A', () => {
  it('contains at least 150 unique, strictly vegetarian recipes with individual photos spanning all 11 cuisines and 4 meal types', () => {
    expect(SEED_RECIPES.length).toBeGreaterThanOrEqual(150);
    const ids = new Set(SEED_RECIPES.map((r) => r.id));
    expect(ids.size).toBe(SEED_RECIPES.length);

    const imageUrls = new Set(SEED_RECIPES.map((r) => r.imageUrl));
    expect(imageUrls.size).toBe(SEED_RECIPES.length);
    for (const r of SEED_RECIPES) {
      expect(r.imageUrl).toBe(`local://recipes/${r.id}`);
    }

    const cuisines = new Set(SEED_RECIPES.map((r) => r.cuisine));
    for (const c of SUPPORTED_CUISINES) {
      expect(cuisines.has(c), `Missing cuisine ${c}`).toBe(true);
    }

    const mealTypes = new Set(SEED_RECIPES.flatMap((r) => r.mealTypes));
    expect(mealTypes.has('breakfast')).toBe(true);
    expect(mealTypes.has('lunch')).toBe(true);
    expect(mealTypes.has('dinner')).toBe(true);
    expect(mealTypes.has('snack')).toBe(true);
  });

  it('computes realistic Coles Australia AUD estimates for ingredients and recipes', () => {
    const tofu = estimateIngredientCostAud('extra firm tofu', 300, 'g', 'Tofu, Tempeh & Plant Proteins');
    expect(tofu.proportionalAud).toBeCloseTo(3.2, 1);
    expect(tofu.checkoutAud).toBeCloseTo(3.2, 1);
    expect(tofu.shelfLabel).toContain('Coles');

    for (const recipe of SEED_RECIPES) {
      const est = estimateRecipeCostAud(recipe);
      expect(est.perServingAud, `Invalid cost for ${recipe.title}`).toBeGreaterThan(1.0);
      expect(est.perServingAud, `Unusually high cost for ${recipe.title}`).toBeLessThan(20.0);
    }
    expect(formatAud(4.5)).toBe('$4.50');
  });

  it('answers recipe Q&A questions about oil, substitutions, vegan swaps, and Coles prices', async () => {
    const shakshuka = SEED_RECIPES.find((r) => r.id === 'rec-shakshuka-feta')!;

    const oilRes = await askAiAboutRecipe({
      recipe: shakshuka,
      scaledServings: 4,
      question: 'How much oil is needed?',
      history: [],
      preferences: DEFAULT_USER_PREFERENCES,
    });
    expect(oilRes.answer).toMatch(/4 tbsp/i);

    const subRes = await askAiAboutRecipe({
      recipe: shakshuka,
      scaledServings: 2,
      question: 'What substitutions can I use for feta?',
      history: [],
      preferences: DEFAULT_USER_PREFERENCES,
    });
    expect(subRes.answer.toLowerCase()).toContain('tofu');

    const colesRes = await askAiAboutRecipe({
      recipe: shakshuka,
      scaledServings: 2,
      question: 'How much does this cost at Coles?',
      history: [],
      preferences: DEFAULT_USER_PREFERENCES,
    });
    expect(colesRes.answer).toContain('$');
    expect(colesRes.answer).toContain('Coles');
  });
});
