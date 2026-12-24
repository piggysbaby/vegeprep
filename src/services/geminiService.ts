import { GoogleGenAI } from '@google/genai';
import {
  DetectedFridgeIngredient,
  DietaryTag,
  FridgeScanResult,
  GroceryCategory,
  MealType,
  Recipe,
  UserPreferences,
} from '../types/models';
import { getCuisineFallbackImageUrl } from '../data/recipeImages';
import {
  assertStrictlyVegetarianRecipe,
  filterStrictlyVegetarianIngredients,
  validateStrictlyVegetarianRecipe,
} from '../domain/vegetarianGuard';
import { isRecipeAllowedByPreferences } from '../domain/plannerEngine';

const STRICT_VEGETARIAN_SYSTEM_INSTRUCTION = `You are vegeprep's culinary AI chef and registered dietitian.
NON-NEGOTIABLE DIETARY SAFETY RULES:
1. Every recipe, ingredient, broth, sauce, and suggestion MUST be 100% strictly vegetarian.
2. NEVER include or suggest meat, poultry, fish, shellfish, seafood, bacon, lard, gelatin, bone broth, chicken/beef/fish stock, fish sauce, oyster sauce, anchovies, bonito/katsuobushi, or animal-derived Worcestershire sauce.
3. If a photo of a fridge contains any non-vegetarian item (meat, fish, poultry), completely IGNORE it and only detect vegetarian produce, dairy, eggs, tofu, tempeh, legumes, grains, herbs, and sauces.
4. Always include "vegetarian" in the tags array.
5. Design high-variety, restaurant-quality, nutritionally balanced dishes with realistic prep times, clear instructions, and practical leftover storage tips.`;

const RECIPE_ITEM_JSON_SCHEMA = {
  type: 'object',
  required: [
    'title',
    'description',
    'cuisine',
    'prepTimeMinutes',
    'cookTimeMinutes',
    'baseServings',
    'leftoverFriendlyScore',
    'maxLeftoverDays',
    'mealTypes',
    'tags',
    'nutritionPerServing',
    'ingredients',
    'instructions',
    'storageTips',
  ],
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    cuisine: {
      type: 'string',
      enum: [
        'Mediterranean',
        'Mexican',
        'Thai',
        'Indian',
        'Japanese',
        'Middle Eastern',
        'Italian',
        'Korean',
        'Modern Bowls',
        'Soups',
        'Sheet-Pan Dinners',
      ],
    },
    prepTimeMinutes: { type: 'number' },
    cookTimeMinutes: { type: 'number' },
    baseServings: { type: 'number' },
    leftoverFriendlyScore: { type: 'number', enum: [1, 2, 3, 4, 5] },
    maxLeftoverDays: { type: 'number' },
    mealTypes: {
      type: 'array',
      items: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack'] },
    },
    tags: {
      type: 'array',
      items: {
        type: 'string',
        enum: [
          'vegetarian',
          'vegan',
          'high-protein',
          'gluten-free',
          'dairy-free',
          'meal-prep-friendly',
          'under-30-min',
          'one-pot',
        ],
      },
    },
    nutritionPerServing: {
      type: 'object',
      required: ['calories', 'proteinGrams', 'carbsGrams', 'fatGrams', 'fiberGrams'],
      properties: {
        calories: { type: 'number' },
        proteinGrams: { type: 'number' },
        carbsGrams: { type: 'number' },
        fatGrams: { type: 'number' },
        fiberGrams: { type: 'number' },
      },
    },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'displayName', 'quantity', 'unit', 'category'],
        properties: {
          name: { type: 'string' },
          displayName: { type: 'string' },
          quantity: { type: 'number' },
          unit: {
            type: 'string',
            enum: ['g', 'ml', 'cup', 'tbsp', 'tsp', 'whole', 'clove', 'can', 'bunch', 'slice'],
          },
          category: {
            type: 'string',
            enum: [
              'Produce',
              'Tofu, Tempeh & Plant Proteins',
              'Dairy & Eggs',
              'Grains, Pasta & Bakery',
              'Canned & Legumes',
              'Spices, Oils & Sauces',
              'Nuts, Seeds & Pantry',
              'Frozen',
              'Other',
            ],
          },
          isPantryStaple: { type: 'boolean' },
        },
      },
    },
    instructions: {
      type: 'array',
      items: { type: 'string' },
    },
    storageTips: { type: 'string' },
    matchedIngredients: {
      type: 'array',
      items: { type: 'string' },
    },
    missingCoreIngredients: {
      type: 'array',
      items: { type: 'string' },
    },
  },
};

const FRIDGE_SCAN_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['detectedIngredients', 'suggestedRecipes'],
  properties: {
    detectedIngredients: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'confidence'],
        properties: {
          name: { type: 'string' },
          quantityHint: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium'] },
        },
      },
    },
    suggestedRecipes: {
      type: 'array',
      items: RECIPE_ITEM_JSON_SCHEMA,
    },
  },
};

export interface SampleFridgePreset {
  id: string;
  label: string;
  subtitle: string;
  ingredients: DetectedFridgeIngredient[];
}

export const SAMPLE_FRIDGE_PRESETS: SampleFridgePreset[] = [
  {
    id: 'preset-mediterranean',
    label: 'Mediterranean Market Haul',
    subtitle: 'Chickpeas, feta, red bell pepper, zucchini, eggs & spinach',
    ingredients: [
      { name: 'chickpeas', quantityHint: '2 cans', confidence: 'high' },
      { name: 'feta cheese', quantityHint: '1 block', confidence: 'high' },
      { name: 'red bell pepper', quantityHint: '2 whole', confidence: 'high' },
      { name: 'zucchini', quantityHint: '1 medium', confidence: 'high' },
      { name: 'baby spinach', quantityHint: '1 bag', confidence: 'high' },
      { name: 'eggs', quantityHint: '6 eggs', confidence: 'high' },
      { name: 'lemon', quantityHint: '2 lemons', confidence: 'medium' },
    ],
  },
  {
    id: 'preset-umami',
    label: 'Tofu, Shiitake & Pantry Staples',
    subtitle: 'Extra-firm tofu, shiitake mushrooms, bok choy, carrots & miso',
    ingredients: [
      { name: 'extra firm tofu', quantityHint: '1 block', confidence: 'high' },
      { name: 'shiitake mushrooms', quantityHint: '200g pack', confidence: 'high' },
      { name: 'baby bok choy', quantityHint: '2 heads', confidence: 'high' },
      { name: 'carrots', quantityHint: '4 carrots', confidence: 'high' },
      { name: 'white miso paste', quantityHint: '1 tub', confidence: 'high' },
      { name: 'avocado', quantityHint: '1 ripe', confidence: 'medium' },
      { name: 'eggs', quantityHint: '4 eggs', confidence: 'high' },
    ],
  },
  {
    id: 'preset-cozy',
    label: 'Cozy Legumes & Root Veggies',
    subtitle: 'Sweet potato, black beans, red lentils, kale & tomatoes',
    ingredients: [
      { name: 'sweet potato', quantityHint: '2 large', confidence: 'high' },
      { name: 'black beans', quantityHint: '1 can', confidence: 'high' },
      { name: 'red lentils', quantityHint: '1 bag', confidence: 'high' },
      { name: 'tuscan kale', quantityHint: '1 bunch', confidence: 'high' },
      { name: 'crushed tomatoes', quantityHint: '1 can', confidence: 'high' },
      { name: 'yellow onion', quantityHint: '2 whole', confidence: 'high' },
      { name: 'garlic', quantityHint: '1 head', confidence: 'medium' },
    ],
  },
];

export function isLiveGeminiConfigured(): boolean {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 10);
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function formatDietaryConstraints(prefs: UserPreferences): string {
  const rules: string[] = ['100% strictly vegetarian (zero meat, fish, poultry, seafood, animal broths, or gelatin)'];
  if (prefs.dietaryMode === 'vegan') rules.push('100% vegan (no dairy, eggs, or honey)');
  if (prefs.dairyFree) rules.push('dairy-free');
  if (prefs.eggFree) rules.push('egg-free');
  if (prefs.glutenFree) rules.push('gluten-free');
  if (prefs.excludedAllergens.length > 0) {
    rules.push(`strictly exclude allergens: ${prefs.excludedAllergens.join(', ')}`);
  }
  return rules.join('; ');
}

interface RawAiRecipePayload {
  title: string;
  description: string;
  cuisine: string;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  baseServings: number;
  leftoverFriendlyScore: number;
  maxLeftoverDays: number;
  mealTypes: MealType[];
  tags: DietaryTag[];
  nutritionPerServing: {
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    fiberGrams: number;
  };
  ingredients: Array<{
    name: string;
    displayName: string;
    quantity: number;
    unit: string;
    category: GroceryCategory;
    isPantryStaple?: boolean;
  }>;
  instructions: string[];
  storageTips?: string;
  matchedIngredients?: string[];
  missingCoreIngredients?: string[];
}

function hydrateAiRecipe(
  raw: RawAiRecipePayload,
  source: 'ai-fridge' | 'ai-generated',
  imageUrl?: string
): Recipe | null {
  const id = `rec-ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const clampedScore = Math.max(1, Math.min(5, Math.round(raw.leftoverFriendlyScore || 3))) as 1 | 2 | 3 | 4 | 5;
  const tags: DietaryTag[] = Array.from(new Set<DietaryTag>(['vegetarian', ...(raw.tags ?? [])]));

  const candidate: Recipe = {
    id,
    title: raw.title.trim(),
    description: raw.description.trim(),
    cuisine: raw.cuisine || 'Modern Bowls',
    imageUrl: imageUrl ?? getCuisineFallbackImageUrl(raw.cuisine || 'Modern Bowls'),
    imageAlt: `Vegetarian dish: ${raw.title.trim()}`,
    prepTimeMinutes: Math.max(5, Math.round(raw.prepTimeMinutes || 15)),
    cookTimeMinutes: Math.max(0, Math.round(raw.cookTimeMinutes || 20)),
    baseServings: Math.max(1, Math.round(raw.baseServings || 2)),
    leftoverFriendlyScore: clampedScore,
    maxLeftoverDays: Math.max(1, Math.min(5, Math.round(raw.maxLeftoverDays || 3))),
    mealTypes: raw.mealTypes?.length ? raw.mealTypes : ['lunch', 'dinner'],
    tags,
    nutritionPerServing: {
      calories: Math.round(raw.nutritionPerServing?.calories || 480),
      proteinGrams: Math.round(raw.nutritionPerServing?.proteinGrams || 20),
      carbsGrams: Math.round(raw.nutritionPerServing?.carbsGrams || 55),
      fatGrams: Math.round(raw.nutritionPerServing?.fatGrams || 18),
      fiberGrams: Math.round(raw.nutritionPerServing?.fiberGrams || 10),
    },
    ingredients: (raw.ingredients ?? []).map((ing, idx) => ({
      id: `${id}-ing-${idx}`,
      name: ing.name.trim().toLowerCase(),
      displayName: ing.displayName.trim(),
      quantity: Math.max(0.25, Number(ing.quantity) || 1),
      unit: ing.unit || 'whole',
      category: ing.category || 'Produce',
      isPantryStaple: Boolean(ing.isPantryStaple),
    })),
    instructions: raw.instructions?.length ? raw.instructions : ['Prepare ingredients and cook until tender.'],
    storageTips: raw.storageTips || 'Store in an airtight glass container in the refrigerator for up to 3 days.',
    source,
    createdAt: new Date().toISOString(),
  };

  if (!validateStrictlyVegetarianRecipe(candidate).isValid) {
    return null;
  }
  return assertStrictlyVegetarianRecipe(candidate);
}

/**
 * Generates an accurate editorial dish photograph via Gemini Nano Banana 2.1.
 * Returns a base64 data URI when live Gemini API is configured, or falls back cleanly.
 */
export async function generateDishPhotoWithGemini(
  title: string,
  description: string,
  cuisine: string
): Promise<string> {
  const client = getGeminiClient();
  if (!client) {
    return getCuisineFallbackImageUrl(cuisine);
  }
  try {
    const prompt = `Editorial culinary magazine food photography of strictly vegetarian ${title} (${description}). Styled in a handcrafted ceramic bowl on a warm alabaster linen table, soft natural daylight, 4:3 framing, appetizing high-resolution photograph, zero meat or fish.`;
    const interaction = await client.interactions.create({
      model: 'gemini-nano-banana-2.1',
      input: prompt,
      response_modalities: ['image'],
      response_format: {
        type: 'image',
        aspect_ratio: '4:3',
      },
    });
    const outputImage = interaction.output_image;
    if (outputImage?.data) {
      const mime = outputImage.mime_type || 'image/png';
      return `data:${mime};base64,${outputImage.data}`;
    }
  } catch {
    // Gracefully fall back to curated cuisine-matched photography
  }
  return getCuisineFallbackImageUrl(cuisine);
}

/**
 * Ranks curated + existing recipes against detected fridge ingredients for instant offline fallback.
 */
export function buildOfflineFridgeSuggestions(
  detectedIngredients: DetectedFridgeIngredient[],
  existingRecipes: Recipe[],
  preferences: UserPreferences,
  photoUri?: string,
  notice?: string
): FridgeScanResult {
  const safeDetected = detectedIngredients.filter(
    (d) => filterStrictlyVegetarianIngredients([d.name]).length > 0
  );
  const detectedTokens = safeDetected.map((d) => d.name.toLowerCase());

  const allowed = existingRecipes.filter((r) => isRecipeAllowedByPreferences(r, preferences));
  const pool = allowed.length > 0 ? allowed : existingRecipes;

  const scored = pool
    .map((recipe) => {
      const nonPantry = recipe.ingredients.filter((i) => !i.isPantryStaple);
      const matched: string[] = [];
      const missing: string[] = [];

      for (const ing of nonPantry) {
        const lowerName = ing.name.toLowerCase();
        const isHit = detectedTokens.some(
          (tok) => lowerName.includes(tok) || tok.includes(lowerName)
        );
        if (isHit) {
          matched.push(ing.displayName.split(',')[0].trim());
        } else {
          missing.push(ing.displayName.split(',')[0].trim());
        }
      }

      const ratio = nonPantry.length > 0 ? matched.length / nonPantry.length : 0;
      const matchPercentage = Math.min(98, Math.max(25, Math.round(ratio * 100)));

      return {
        recipe,
        matchedIngredients: matched,
        missingCoreIngredients: missing.slice(0, 4),
        matchPercentage,
      };
    })
    .sort((a, b) => b.matchedIngredients.length - a.matchedIngredients.length || b.matchPercentage - a.matchPercentage)
    .slice(0, 4);

  return {
    id: `scan-${Date.now()}`,
    photoUri,
    detectedIngredients: safeDetected,
    suggestedRecipes: scored,
    scannedAt: new Date().toISOString(),
    usedLiveAi: false,
    notice,
  };
}

export interface AnalyzeFridgeInput {
  base64Image?: string;
  mimeType?: string;
  photoUri?: string;
  manualIngredients?: DetectedFridgeIngredient[];
  preferences: UserPreferences;
  existingRecipes: Recipe[];
}

/**
 * Analyzes a fridge/pantry photograph (or ingredient list) using Gemini Interactions API
 * (`gemini-helium`) with strict structured JSON output and vegetarian guard validation.
 */
export async function analyzeFridgePhotoAndSuggestRecipes(
  params: AnalyzeFridgeInput
): Promise<FridgeScanResult> {
  const { base64Image, mimeType = 'image/jpeg', photoUri, manualIngredients, preferences, existingRecipes } = params;
  const client = getGeminiClient();

  if (!client || (!base64Image && !manualIngredients?.length)) {
    const fallbackDetected = manualIngredients?.length
      ? manualIngredients
      : SAMPLE_FRIDGE_PRESETS[0].ingredients;
    return buildOfflineFridgeSuggestions(
      fallbackDetected,
      existingRecipes,
      preferences,
      photoUri,
      client
        ? undefined
        : 'Running in Smart Offline Match mode. Add EXPO_PUBLIC_GEMINI_API_KEY to enable live Gemini Vision & Nano Banana photography.'
    );
  }

  try {
    const constraints = formatDietaryConstraints(preferences);
    const promptText = base64Image
      ? `Inspect this fridge or pantry photograph carefully.
1. List all visible VEGETARIAN ingredients (completely ignore any meat, fish, or poultry).
2. Invent 3 diverse, appetizing, strictly vegetarian recipes that maximize these detected ingredients plus everyday pantry staples.
Dietary constraints: ${constraints}.
Return JSON strictly conforming to the schema.`
      : `The user has these vegetarian ingredients on hand: ${(manualIngredients ?? []).map((i) => i.name).join(', ')}.
Invent 3 diverse, high-variety, strictly vegetarian recipes using mostly these ingredients plus everyday pantry staples.
Dietary constraints: ${constraints}.
Return JSON strictly conforming to the schema.`;

    const inputContent: Array<Record<string, unknown>> = [{ type: 'text', text: promptText }];
    if (base64Image) {
      inputContent.push({
        type: 'image',
        data: base64Image,
        mime_type: mimeType,
      });
    }

    const interaction = await client.interactions.create({
      model: 'gemini-helium',
      system_instruction: STRICT_VEGETARIAN_SYSTEM_INSTRUCTION,
      input: inputContent as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FRIDGE_SCAN_RESPONSE_SCHEMA,
      } as never,
    });

    const rawText = interaction.output_text;
    if (!rawText) throw new Error('Empty response from Gemini');

    const parsed = JSON.parse(rawText) as {
      detectedIngredients?: DetectedFridgeIngredient[];
      suggestedRecipes?: RawAiRecipePayload[];
    };

    const detected = (parsed.detectedIngredients ?? []).filter(
      (item) => filterStrictlyVegetarianIngredients([item.name]).length > 0
    );

    const validatedSuggestions: FridgeScanResult['suggestedRecipes'] = [];
    for (const rawRecipe of (parsed.suggestedRecipes ?? []).slice(0, 3)) {
      const imageUrl = await generateDishPhotoWithGemini(
        rawRecipe.title,
        rawRecipe.description,
        rawRecipe.cuisine
      );
      const recipe = hydrateAiRecipe(rawRecipe, 'ai-fridge', imageUrl);
      if (!recipe) continue;

      const matched = rawRecipe.matchedIngredients ?? [];
      const missing = rawRecipe.missingCoreIngredients ?? [];
      const total = matched.length + missing.length;
      const pct = total > 0 ? Math.round((matched.length / total) * 100) : 82;

      validatedSuggestions.push({
        recipe,
        matchedIngredients: matched,
        missingCoreIngredients: missing,
        matchPercentage: Math.min(99, Math.max(45, pct)),
      });
    }

    if (validatedSuggestions.length === 0) {
      return buildOfflineFridgeSuggestions(
        detected.length > 0 ? detected : (manualIngredients ?? SAMPLE_FRIDGE_PRESETS[0].ingredients),
        existingRecipes,
        preferences,
        photoUri,
        'Matched against your verified vegetarian recipe library.'
      );
    }

    return {
      id: `scan-${Date.now()}`,
      photoUri,
      detectedIngredients: detected.length > 0 ? detected : (manualIngredients ?? []),
      suggestedRecipes: validatedSuggestions,
      scannedAt: new Date().toISOString(),
      usedLiveAi: true,
    };
  } catch {
    const fallbackDetected = manualIngredients?.length
      ? manualIngredients
      : SAMPLE_FRIDGE_PRESETS[0].ingredients;
    return buildOfflineFridgeSuggestions(
      fallbackDetected,
      existingRecipes,
      preferences,
      photoUri,
      'Live Gemini request unavailable — showing verified offline vegetarian matches.'
    );
  }
}

export interface GenerateRecipePrompt {
  craving: string;
  cuisine: string;
  maxMinutes: number;
  preferences: UserPreferences;
}

/**
 * Generates a brand-new strictly vegetarian recipe on demand via Gemini (`gemini-helium`)
 * plus accurate dish photography via `gemini-nano-banana-2.1`, with clean offline fallback.
 */
export async function generateVegetarianRecipeOnDemand(
  params: GenerateRecipePrompt
): Promise<{ recipe: Recipe; usedLiveAi: boolean }> {
  const { craving, cuisine, maxMinutes, preferences } = params;
  const client = getGeminiClient();

  if (client) {
    try {
      const constraints = formatDietaryConstraints(preferences);
      const interaction = await client.interactions.create({
        model: 'gemini-helium',
        system_instruction: STRICT_VEGETARIAN_SYSTEM_INSTRUCTION,
        input: `Create 1 original, appetizing, nutritionally balanced vegetarian recipe.
User craving / focus: "${craving || 'fresh seasonal high-protein dinner'}"
Preferred cuisine: ${cuisine}
Total prep + cook time target: under ${maxMinutes} minutes
Dietary constraints: ${constraints}
Include exact metric/culinary ingredient quantities for baseServings=2, accurate nutrition per serving, clear steps, and leftover storage tips.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECIPE_ITEM_JSON_SCHEMA,
        } as never,
      });

      const rawText = interaction.output_text;
      if (rawText) {
        const parsed = JSON.parse(rawText) as RawAiRecipePayload;
        const dishImage = await generateDishPhotoWithGemini(
          parsed.title,
          parsed.description,
          parsed.cuisine || cuisine
        );
        const recipe = hydrateAiRecipe(parsed, 'ai-generated', dishImage);
        if (recipe) {
          return { recipe, usedLiveAi: true };
        }
      }
    } catch {
      // Fall through to deterministic culinary chef template below
    }
  }

  // Deterministic chef-crafted fallback when offline or API key unset
  const normalizedCraving = craving.trim() || 'Herbed Lentil & Roasted Veggie';
  const safeTitle = filterStrictlyVegetarianIngredients([normalizedCraving]).length > 0
    ? `${cuisine} ${capitalizeWords(normalizedCraving)} Skillet`
    : `${cuisine} Roasted Chickpea & Herb Bowl`;

  const isVegan = preferences.dietaryMode === 'vegan' || preferences.dairyFree;
  const tags: DietaryTag[] = ['vegetarian', 'high-protein', 'meal-prep-friendly'];
  if (isVegan) tags.push('vegan', 'dairy-free');
  if (preferences.glutenFree) tags.push('gluten-free');
  if (maxMinutes <= 30) tags.push('under-30-min');

  const fallbackRecipe = assertStrictlyVegetarianRecipe({
    id: `rec-ai-${Date.now()}`,
    title: safeTitle,
    description: `Chef-crafted ${cuisine.toLowerCase()} vegetarian dish built around ${normalizedCraving.toLowerCase()}, roasted seasonal vegetables, plant protein, and bright citrus herbs.`,
    cuisine,
    imageUrl: getCuisineFallbackImageUrl(cuisine),
    imageAlt: safeTitle,
    prepTimeMinutes: 10,
    cookTimeMinutes: Math.max(10, Math.min(25, maxMinutes - 10)),
    baseServings: 2,
    leftoverFriendlyScore: 5,
    maxLeftoverDays: 4,
    mealTypes: ['lunch', 'dinner'],
    tags,
    nutritionPerServing: {
      calories: 505,
      proteinGrams: 23,
      carbsGrams: 60,
      fatGrams: 18,
      fiberGrams: 12,
    },
    ingredients: [
      { id: `gen-1-${Date.now()}`, name: 'chickpeas', displayName: 'Chickpeas, drained & rinsed', quantity: 1, unit: 'can', category: 'Canned & Legumes' },
      { id: `gen-2-${Date.now()}`, name: 'quinoa', displayName: 'Quinoa, uncooked', quantity: 0.75, unit: 'cup', category: 'Grains, Pasta & Bakery' },
      { id: `gen-3-${Date.now()}`, name: 'baby spinach', displayName: 'Fresh Baby Spinach', quantity: 120, unit: 'g', category: 'Produce' },
      { id: `gen-4-${Date.now()}`, name: 'red bell pepper', displayName: 'Red Bell Pepper, sliced', quantity: 1, unit: 'whole', category: 'Produce' },
      { id: `gen-5-${Date.now()}`, name: 'garlic', displayName: 'Garlic Cloves, minced', quantity: 3, unit: 'clove', category: 'Produce' },
      { id: `gen-6-${Date.now()}`, name: 'lemon', displayName: 'Fresh Lemon', quantity: 1, unit: 'whole', category: 'Produce' },
      { id: `gen-7-${Date.now()}`, name: 'tahini', displayName: 'Creamy Tahini', quantity: 2, unit: 'tbsp', category: 'Nuts, Seeds & Pantry' },
      { id: `gen-8-${Date.now()}`, name: 'olive oil', displayName: 'Olive Oil', quantity: 2, unit: 'tbsp', category: 'Spices, Oils & Sauces', isPantryStaple: true },
    ],
    instructions: [
      'Rinse quinoa and simmer in 1.5 cups lightly salted water for 14 minutes until fluffy.',
      'Warm olive oil in a wide skillet over medium-high heat. Sear sliced red bell pepper and chickpeas for 6 minutes until blistered.',
      'Add minced garlic, regional spices, and baby spinach; toss 2 minutes until vibrant and wilted.',
      'Serve over warm quinoa with lemon-tahini drizzle and fresh herbs.',
    ],
    storageTips: 'Stores cleanly for 4 days refrigerated; reheat with a splash of water and drizzle tahini sauce fresh.',
    source: 'ai-generated',
    createdAt: new Date().toISOString(),
  });

  return { recipe: fallbackRecipe, usedLiveAi: false };
}

function capitalizeWords(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}
