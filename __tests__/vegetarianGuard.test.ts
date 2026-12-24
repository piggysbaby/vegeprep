import { describe, expect, it } from 'vitest';
import {
  assertStrictlyVegetarianRecipe,
  checkTextIsVegetarian,
  filterStrictlyVegetarianIngredients,
  validateStrictlyVegetarianRecipe,
} from '../src/domain/vegetarianGuard';
import { SEED_RECIPES } from '../src/data/seedRecipes';
import { Recipe, SUPPORTED_CUISINES } from '../src/types/models';

function makeTestRecipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 'test-1',
    title: 'Roasted Eggplant & Chickpea Bowl',
    description: 'Served with vegetable broth and peanut butter dressing.',
    cuisine: 'Mediterranean',
    imageUrl: 'local://recipes/harissa_chickpea_bowl',
    imageAlt: 'Test dish',
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    baseServings: 2,
    leftoverFriendlyScore: 4,
    maxLeftoverDays: 3,
    mealTypes: ['dinner'],
    tags: ['vegetarian'],
    nutritionPerServing: { calories: 450, proteinGrams: 18, carbsGrams: 55, fatGrams: 16, fiberGrams: 11 },
    ingredients: [
      { id: 'i1', name: 'eggplant', displayName: 'Eggplant, cubed', quantity: 1, unit: 'whole', category: 'Produce' },
      { id: 'i2', name: 'butternut squash', displayName: 'Butternut Squash', quantity: 200, unit: 'g', category: 'Produce' },
      { id: 'i3', name: 'vegetable broth', displayName: 'Vegetable Broth', quantity: 250, unit: 'ml', category: 'Canned & Legumes' },
    ],
    instructions: ['Roast vegetables until tender.'],
    source: 'curated',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Strict 100% Vegetarian Guard', () => {
  it('validates every curated seed recipe and covers all 11 global cuisines', () => {
    expect(SEED_RECIPES.length).toBeGreaterThanOrEqual(20);
    for (const recipe of SEED_RECIPES) {
      const res = validateStrictlyVegetarianRecipe(recipe);
      expect(res.isValid, `${recipe.title}: ${res.violations.join(', ')}`).toBe(true);
    }

    const coveredCuisines = new Set(SEED_RECIPES.map((r) => r.cuisine));
    for (const cuisine of SUPPORTED_CUISINES) {
      expect(coveredCuisines.has(cuisine), `Missing cuisine: ${cuisine}`).toBe(true);
    }
  });

  it('rejects hidden animal derivatives like chicken broth, fish sauce, oyster sauce, gelatin, and anchovies', () => {
    const forbiddenCases = [
      'Low-sodium chicken broth',
      'Thai fish sauce',
      'Oyster sauce',
      'Beef stock',
      'Gelatin powder',
      'Bonito dashi',
      'Crispy bacon bits',
      'Grilled salmon fillet',
      'Shrimp paste',
    ];

    for (const bad of forbiddenCases) {
      expect(checkTextIsVegetarian(bad).length, `Expected violation for "${bad}"`).toBeGreaterThan(0);
    }

    const badRecipe = makeTestRecipe({
      ingredients: [
        { id: 'bad', name: 'chicken broth', displayName: 'Chicken Broth', quantity: 500, unit: 'ml', category: 'Canned & Legumes' },
      ],
    });
    expect(() => assertStrictlyVegetarianRecipe(badRecipe)).toThrow(/Vegetarian policy violation/);
  });

  it('does not false-positive on safe plant-based ingredients and explicitly vegan-qualified sauces', () => {
    const safeRecipe = makeTestRecipe({
      description: 'Umami kombu dashi with vegan fish sauce and mushroom oyster sauce.',
    });
    expect(validateStrictlyVegetarianRecipe(safeRecipe).isValid).toBe(true);

    const filtered = filterStrictlyVegetarianIngredients([
      'chickpeas',
      'eggplant',
      'chicken breast',
      'peanut butter',
      'salmon',
      'butternut squash',
    ]);
    expect(filtered).toEqual(['chickpeas', 'eggplant', 'peanut butter', 'butternut squash']);
  });
});
