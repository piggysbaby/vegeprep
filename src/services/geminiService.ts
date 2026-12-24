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
import { estimateRecipeCostAud, formatAud } from '../data/colesPrices';
import { formatQuantity } from '../domain/unitNormalizer';
import {
  assertStrictlyVegetarianRecipe,
  filterStrictlyVegetarianIngredients,
  validateStrictlyVegetarianRecipe,
} from '../domain/vegetarianGuard';
import { isRecipeAllowedByPreferences } from '../domain/plannerEngine';

const STRICT_VEGETARIAN_SYSTEM_INSTRUCTION = `You are vegeprep's culinary AI chef and registered dietitian based in Australia.
NON-NEGOTIABLE DIETARY SAFETY RULES:
1. Every recipe, ingredient, broth, sauce, substitution, and suggestion MUST be 100% strictly vegetarian.
2. NEVER include or suggest meat, poultry, fish, shellfish, seafood, bacon, lard, gelatin, bone broth, chicken/beef/fish stock, fish sauce, oyster sauce, anchovies, bonito/katsuobushi, or animal-derived Worcestershire sauce.
3. If a photo of a fridge contains any non-vegetarian item (meat, fish, poultry), completely IGNORE it and only detect vegetarian produce, dairy, eggs, tofu, tempeh, legumes, grains, herbs, and sauces.
4. Always include "vegetarian" in the tags array.
5. Design high-variety, restaurant-quality, nutritionally balanced dishes with realistic prep times, clear instructions, and practical leftover storage tips.`;

let runtimeGeminiApiKey = '';

export function setRuntimeGeminiApiKey(key: string): void {
  runtimeGeminiApiKey = key.trim();
}

export function getActiveGeminiApiKey(): string {
  const envKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  if (runtimeGeminiApiKey.length > 10) return runtimeGeminiApiKey;
  if (envKey && envKey.length > 10) return envKey;
  return '';
}

export function isLiveGeminiConfigured(): boolean {
  return getActiveGeminiApiKey().length > 10;
}

export function getGeminiKeySource(): 'device' | 'env' | 'none' {
  if (runtimeGeminiApiKey.length > 10) return 'device';
  const envKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
  if (envKey && envKey.length > 10) return 'env';
  return 'none';
}

function getGeminiClient(overrideKey?: string): GoogleGenAI | null {
  const apiKey = (overrideKey ?? getActiveGeminiApiKey()).trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

/**
 * Verifies that a Gemini API key works with the Interactions API (gemini-helium).
 */
export async function testGeminiConnection(
  overrideKey?: string
): Promise<{ ok: boolean; message: string }> {
  const client = getGeminiClient(overrideKey);
  if (!client) {
    return { ok: false, message: 'Please enter a valid Google AI Studio API key first.' };
  }
  try {
    const res = await client.interactions.create({
      model: 'gemini-helium',
      input: 'Reply with the single word: READY',
    });
    if (res.output_text) {
      return {
        ok: true,
        message: 'Connected! Live Gemini Vision, Recipe Q&A & Nano Banana dish photos are now active.',
      };
    }
    return { ok: false, message: 'Connected, but received an empty response. Please try again.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Connection failed';
    return {
      ok: false,
      message: `Could not verify key (${msg.slice(0, 90)}). Double-check your key in Google AI Studio.`,
    };
  }
}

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
    prepTimeMinutes: { type: 'integer' },
    cookTimeMinutes: { type: 'integer' },
    baseServings: { type: 'integer' },
    leftoverFriendlyScore: { type: 'integer' },
    maxLeftoverDays: { type: 'integer' },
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

const FRIDGE_VISION_DETECTION_SCHEMA = {
  type: 'object',
  required: ['detectedIngredients'],
  properties: {
    detectedIngredients: {
      type: 'array',
      items: {
        type: 'object',
        required: ['name', 'confidence', 'box_2d'],
        properties: {
          name: { type: 'string' },
          quantityHint: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium'] },
          box_2d: {
            type: 'array',
            items: { type: 'integer' },
          },
          notes: { type: 'string' },
        },
      },
    },
  },
};

const FRIDGE_RECIPES_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['suggestedRecipes'],
  properties: {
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

function formatDietaryConstraints(prefs: UserPreferences): string {
  const rules: string[] = [
    '100% strictly vegetarian (zero meat, fish, poultry, seafood, animal broths, or gelatin)',
  ];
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
  const clampedScore = Math.max(
    1,
    Math.min(5, Math.round(raw.leftoverFriendlyScore || 3))
  ) as 1 | 2 | 3 | 4 | 5;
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
    instructions: raw.instructions?.length
      ? raw.instructions
      : ['Prepare ingredients and cook until tender.'],
    storageTips:
      raw.storageTips || 'Store in an airtight glass container in the refrigerator for up to 3 days.',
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
  notice?: string,
  photoWidth?: number,
  photoHeight?: number,
  usedLiveAi = false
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
    .sort(
      (a, b) =>
        b.matchedIngredients.length - a.matchedIngredients.length ||
        b.matchPercentage - a.matchPercentage
    )
    .slice(0, 6);

  return {
    id: `scan-${Date.now()}`,
    photoUri,
    photoWidth,
    photoHeight,
    detectedIngredients: safeDetected,
    suggestedRecipes: scored,
    scannedAt: new Date().toISOString(),
    usedLiveAi,
    notice,
  };
}

export interface AnalyzeFridgeInput {
  base64Image?: string;
  mimeType?: string;
  photoUri?: string;
  photoWidth?: number;
  photoHeight?: number;
  manualIngredients?: DetectedFridgeIngredient[];
  preferences: UserPreferences;
  existingRecipes: Recipe[];
}

function sanitizeBase64AndMime(
  rawBase64?: string,
  rawMime?: string
): { data: string; mimeType: string } | null {
  if (!rawBase64) return null;
  let data = rawBase64.trim();
  let mimeType = (rawMime || 'image/jpeg').toLowerCase();

  const dataUrlMatch = data.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].toLowerCase();
    data = dataUrlMatch[2];
  }
  // Remove whitespace/newlines that break base64 decoders
  data = data.replace(/\s+/g, '');
  if (data.length < 64) return null;

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
    mimeType = 'image/jpeg';
  }
  return { data, mimeType };
}

function sanitizeBox2d(raw: unknown): [number, number, number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((n) => Number(n));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  const ymin = Math.max(0, Math.min(990, Math.round(nums[0])));
  const xmin = Math.max(0, Math.min(990, Math.round(nums[1])));
  const ymax = Math.max(ymin + 12, Math.min(1000, Math.round(nums[2])));
  const xmax = Math.max(xmin + 12, Math.min(1000, Math.round(nums[3])));
  return [ymin, xmin, ymax, xmax];
}

function parseJsonSafe<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Analyzes a fridge/pantry photograph (or ingredient list) using Gemini Interactions API
 * (`gemini-helium`) with 2D spatial bounding boxes (`box_2d`) + Nano Banana (`gemini-nano-banana-2.1`)
 * and strict vegetarian validation.
 */
export async function analyzeFridgePhotoAndSuggestRecipes(
  params: AnalyzeFridgeInput
): Promise<FridgeScanResult> {
  const {
    base64Image,
    mimeType = 'image/jpeg',
    photoUri,
    photoWidth,
    photoHeight,
    manualIngredients,
    preferences,
    existingRecipes,
  } = params;
  const client = getGeminiClient();
  const cleanImage = sanitizeBase64AndMime(base64Image, mimeType);

  if (!client) {
    if (manualIngredients?.length) {
      return buildOfflineFridgeSuggestions(
        manualIngredients,
        existingRecipes,
        preferences,
        photoUri,
        `Matched against your ${existingRecipes.length} vegetarian recipes. Connect your free Gemini API key above for live fridge photo vision.`,
        photoWidth,
        photoHeight,
        false
      );
    }
    return {
      id: `scan-${Date.now()}`,
      photoUri,
      photoWidth,
      photoHeight,
      detectedIngredients: [],
      suggestedRecipes: [],
      scannedAt: new Date().toISOString(),
      usedLiveAi: false,
      notice:
        'Connect your free Google AI Studio key above to scan fridge photos with live Gemini Vision (or type ingredients below to match our 194 recipes).',
    };
  }

  if (!cleanImage && !manualIngredients?.length) {
    return {
      id: `scan-${Date.now()}`,
      photoUri,
      photoWidth,
      photoHeight,
      detectedIngredients: [],
      suggestedRecipes: [],
      scannedAt: new Date().toISOString(),
      usedLiveAi: false,
      notice:
        'Could not read the selected photo format. Please try taking or picking a JPG/PNG photo of your fridge.',
    };
  }

  try {
    let detected: DetectedFridgeIngredient[] = manualIngredients ?? [];

    // STEP 1: Fast, dedicated Gemini Vision detection with 2D bounding boxes
    if (cleanImage) {
      const visionPrompt = `Inspect this fridge or pantry photograph carefully and detect every clearly visible VEGETARIAN food item (vegetables, fruit, dairy, cheese, eggs, tofu, tempeh, plant milk, jars, sauces, legumes, herbs, bread, grains).
Strictly IGNORE any meat, poultry, fish, or seafood.
For each visible vegetarian item, return:
- name: concise ingredient name (e.g., "baby spinach", "cheddar cheese", "eggs", "oat milk")
- quantityHint: brief visible quantity (e.g., "1 bag", "6 eggs", "half carton")
- confidence: "high" or "medium"
- notes: short 4-10 word description of what you see (e.g., "Clear tub of spinach on middle shelf")
- box_2d: exact 2D bounding box [ymin, xmin, ymax, xmax] normalized to 0-1000.
Detect up to 14 prominent vegetarian items.`;

      const visionInteraction = await client.interactions.create({
        model: 'gemini-helium',
        system_instruction: STRICT_VEGETARIAN_SYSTEM_INSTRUCTION,
        input: [
          { type: 'text', text: visionPrompt },
          {
            type: 'image',
            data: cleanImage.data,
            mime_type: cleanImage.mimeType,
          },
        ] as never,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: FRIDGE_VISION_DETECTION_SCHEMA,
        } as never,
      });

      const visionText = visionInteraction.output_text;
      if (!visionText) throw new Error('Gemini Vision returned an empty response');

      const parsedVision = parseJsonSafe<{
        detectedIngredients?: Array<{
          name: string;
          quantityHint?: string;
          confidence?: 'high' | 'medium';
          box_2d?: number[];
          notes?: string;
        }>;
      }>(visionText);

      detected = (parsedVision.detectedIngredients ?? [])
        .filter((item) => item?.name && filterStrictlyVegetarianIngredients([item.name]).length > 0)
        .map((item) => ({
          name: item.name.trim().toLowerCase(),
          quantityHint: item.quantityHint?.trim() || undefined,
          confidence: item.confidence === 'medium' ? 'medium' : 'high',
          box2d: sanitizeBox2d(item.box_2d),
          notes: item.notes?.trim() || undefined,
        }));
    }

    if (detected.length === 0) {
      return {
        id: `scan-${Date.now()}`,
        photoUri,
        photoWidth,
        photoHeight,
        detectedIngredients: [],
        suggestedRecipes: [],
        scannedAt: new Date().toISOString(),
        usedLiveAi: true,
        notice:
          'Gemini Vision scanned your photo but could not spot clear vegetarian ingredients. Try a brighter, closer fridge shot or add items below.',
      };
    }

    // STEP 2: Generate 2 custom vegetarian recipes + blend with instant verified library matches
    const libraryResult = buildOfflineFridgeSuggestions(
      detected,
      existingRecipes,
      preferences,
      photoUri,
      undefined,
      photoWidth,
      photoHeight,
      true
    );

    const validatedAiSuggestions: FridgeScanResult['suggestedRecipes'] = [];
    try {
      const constraints = formatDietaryConstraints(preferences);
      const ingSummary = detected
        .map((d) => (d.quantityHint ? `${d.name} (${d.quantityHint})` : d.name))
        .join(', ');

      const recipeInteraction = await client.interactions.create({
        model: 'gemini-helium',
        system_instruction: STRICT_VEGETARIAN_SYSTEM_INSTRUCTION,
        input: `The user has these vegetarian ingredients on hand: ${ingSummary}.
Invent 2 diverse, restaurant-quality, strictly vegetarian recipes maximizing these ingredients plus basic pantry staples.
Dietary constraints: ${constraints}.
Keep baseServings=2 and leftoverFriendlyScore between 1 and 5. Return JSON strictly matching the schema.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: FRIDGE_RECIPES_RESPONSE_SCHEMA,
        } as never,
      });

      const recipeText = recipeInteraction.output_text;
      if (recipeText) {
        const parsedRecipes = parseJsonSafe<{ suggestedRecipes?: RawAiRecipePayload[] }>(recipeText);
        for (const rawRecipe of (parsedRecipes.suggestedRecipes ?? []).slice(0, 2)) {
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
          const pct = total > 0 ? Math.round((matched.length / total) * 100) : 86;

          validatedAiSuggestions.push({
            recipe,
            matchedIngredients: matched,
            missingCoreIngredients: missing,
            matchPercentage: Math.min(99, Math.max(55, pct)),
          });
        }
      }
    } catch {
      // Vision succeeded! Gracefully show top verified matches from the 194-recipe library
    }

    const combinedSuggestions = [
      ...validatedAiSuggestions,
      ...libraryResult.suggestedRecipes.slice(0, Math.max(3, 6 - validatedAiSuggestions.length)),
    ];

    return {
      id: `scan-${Date.now()}`,
      photoUri,
      photoWidth,
      photoHeight,
      detectedIngredients: detected,
      suggestedRecipes: combinedSuggestions,
      scannedAt: new Date().toISOString(),
      usedLiveAi: true,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
    const conciseReason = rawMsg.replace(/\s+/g, ' ').slice(0, 140);
    const helpfulHint = /api[_ ]?key|401|403|unauth|permission/i.test(rawMsg)
      ? 'Your Gemini API key appears invalid or restricted — tap the setup banner above to check it.'
      : /429|quota|rate|resource_exhausted/i.test(rawMsg)
      ? 'Gemini API rate limit reached — wait a moment and try again.'
      : `Gemini Vision error (${conciseReason}). Tap the setup banner above to test your API key.`;

    if (manualIngredients?.length) {
      return buildOfflineFridgeSuggestions(
        manualIngredients,
        existingRecipes,
        preferences,
        photoUri,
        `${helpfulHint} Showing verified matches from your ${existingRecipes.length} recipes.`,
        photoWidth,
        photoHeight,
        false
      );
    }

    return {
      id: `scan-${Date.now()}`,
      photoUri,
      photoWidth,
      photoHeight,
      detectedIngredients: [],
      suggestedRecipes: [],
      scannedAt: new Date().toISOString(),
      usedLiveAi: false,
      notice: helpfulHint,
    };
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

  const normalizedCraving = craving.trim() || 'Herbed Lentil & Roasted Veggie';
  const safeTitle =
    filterStrictlyVegetarianIngredients([normalizedCraving]).length > 0
      ? `${cuisine} ${capitalizeWords(normalizedCraving)} Bowl`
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
    storageTips:
      'Stores cleanly for 4 days refrigerated; reheat with a splash of water and drizzle tahini sauce fresh.',
    source: 'ai-generated',
    createdAt: new Date().toISOString(),
  });

  return { recipe: fallbackRecipe, usedLiveAi: false };
}

export interface RecipeQaMessage {
  role: 'user' | 'assistant';
  text: string;
}

/**
 * Interactive Recipe Q&A Assistant ("Ask AI about this recipe").
 * Answers questions about substitutions, oil/measurements, dietary swaps, air fryer/shortcuts,
 * Coles budget swaps, and freezing/storage using Gemini (`gemini-helium`) with a smart recipe-aware offline fallback.
 */
export async function askAiAboutRecipe(params: {
  recipe: Recipe;
  scaledServings: number;
  question: string;
  history: RecipeQaMessage[];
  preferences: UserPreferences;
}): Promise<{ answer: string; usedLiveAi: boolean }> {
  const { recipe, scaledServings, question, history, preferences } = params;
  const scale = scaledServings / Math.max(1, recipe.baseServings);
  const client = getGeminiClient();

  if (client) {
    try {
      const scaledIngredientsText = recipe.ingredients
        .map((ing) => `- ${ing.displayName}: ${formatQuantity(ing.quantity * scale, ing.unit)}`)
        .join('\n');
      const cost = estimateRecipeCostAud(recipe);
      const historyText = history
        .slice(-4)
        .map((m) => `${m.role === 'user' ? 'User' : 'Chef'}: ${m.text}`)
        .join('\n');

      const prompt = `Recipe: ${recipe.title} (${recipe.cuisine})
Scaled for: ${scaledServings} servings (base: ${recipe.baseServings})
Prep: ${recipe.prepTimeMinutes} min | Cook: ${recipe.cookTimeMinutes} min
Est. Coles AU Cost: ${formatAud(cost.perServingAud)}/serving
User dietary profile: ${formatDietaryConstraints(preferences)}

Ingredients (scaled for ${scaledServings} servings):
${scaledIngredientsText}

Instructions:
${recipe.instructions.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Storage tips: ${recipe.storageTips ?? 'Keep refrigerated 3–4 days.'}

${historyText ? `Recent chat:\n${historyText}\n` : ''}
User question: "${question}"

Answer concisely (2–4 short sentences or crisp bullet points), practically, and strictly vegetarian. Reference the exact scaled quantities from the recipe when relevant.`;

      const res = await client.interactions.create({
        model: 'gemini-helium',
        system_instruction: STRICT_VEGETARIAN_SYSTEM_INSTRUCTION,
        input: prompt,
      });

      if (res.output_text?.trim()) {
        return { answer: res.output_text.trim(), usedLiveAi: true };
      }
    } catch {
      // Fall back cleanly to recipe-aware local assistant
    }
  }

  return {
    answer: buildOfflineRecipeAnswer(recipe, scaledServings, question),
    usedLiveAi: false,
  };
}

function buildOfflineRecipeAnswer(recipe: Recipe, scaledServings: number, question: string): string {
  const q = question.toLowerCase();
  const scale = scaledServings / Math.max(1, recipe.baseServings);

  // Oil / fat question
  if (/\b(oil|butter|ghee|fat|grease)\b/.test(q)) {
    const oilIngs = recipe.ingredients.filter((i) => /\b(oil|butter)\b/i.test(i.name));
    if (oilIngs.length > 0) {
      const list = oilIngs
        .map((i) => `${formatQuantity(i.quantity * scale, i.unit)} of ${i.displayName}`)
        .join(' and ');
      return `For ${scaledServings} serving${scaledServings === 1 ? '' : 's'}, this recipe uses ${list}. You can easily cut the oil in half and add a splash of water or vegetable broth when sautéing if you prefer a lighter version.`;
    }
    return `This recipe doesn't list extra cooking oil in the ingredients — just use 1 tsp of olive or neutral oil (or a quick spray) to prevent sticking for ${scaledServings} serving${scaledServings === 1 ? '' : 's'}.`;
  }

  // Substitutions / swap question
  if (/\b(sub|substitut\w*|replace\w*|swap\w*|instead|don't have|dont have|out of|missing)\b/.test(q)) {
    const tips: string[] = [];
    const names = recipe.ingredients.map((i) => i.name.toLowerCase()).join(' ');
    if (/feta|paneer|halloumi|cotija|ricotta/.test(names)) {
      tips.push('Cheese/dairy: swap for firm marinated tofu, nutritional yeast, or Coles Nature’s Kitchen plant feta.');
    }
    if (/greek yogurt|heavy cream/.test(names)) {
      tips.push('Cream/yogurt: swap 1:1 with coconut yogurt, soy yogurt, or full-fat coconut milk.');
    }
    if (/chickpeas|black beans|cannellini|kidney|butter beans/.test(names)) {
      tips.push('Legumes: any canned bean (chickpeas, black, cannellini, or butter beans) swaps 1:1 cleanly.');
    }
    if (/quinoa|basmati|jasmine|farro|couscous|orzo/.test(names)) {
      tips.push('Grains: brown rice, basmati, quinoa, or couscous are interchangeable 1:1.');
    }
    if (/spinach|kale|bok choy|arugula/.test(names)) {
      tips.push('Greens: baby spinach, Tuscan kale, silverbeet, or bok choy all swap easily.');
    }
    if (/tahini|peanut butter/.test(names)) {
      tips.push('Nut/seed paste: swap tahini with cashew butter, sunflower seed butter, or smooth peanut butter.');
    }
    if (tips.length === 0) {
      tips.push('Most vegetables in this dish can be swapped 1:1 with whatever crisp seasonal veg you have in your fridge.');
    }
    return `Great vegetarian swaps for ${recipe.title}:\n• ${tips.slice(0, 3).join('\n• ')}`;
  }

  // Vegan / dairy-free / gluten-free question
  if (/\b(vegan|dairy|gluten|egg)\b/.test(q)) {
    const isVegan = recipe.tags.includes('vegan');
    const isGf = recipe.tags.includes('gluten-free');
    const notes: string[] = [];
    if (q.includes('vegan') || q.includes('dairy') || q.includes('egg')) {
      notes.push(
        isVegan
          ? 'Good news — this recipe is already 100% vegan and dairy-free!'
          : 'To make it vegan: swap dairy/cheese for plant-based feta, coconut milk, or nutritional yeast, and replace eggs with scrambled firm tofu or extra chickpeas.'
      );
    }
    if (q.includes('gluten')) {
      notes.push(
        isGf
          ? 'This dish is already naturally gluten-free (just double-check certified GF tamari/oats at Coles).'
          : 'To make it gluten-free: use Coles GF pasta/wraps or swap bread/noodles for steamed rice, quinoa, or rice noodles, and use tamari instead of soy sauce.'
      );
    }
    return notes.join(' ');
  }

  // Freeze / leftover / storage / reheat question
  if (/\b(freez|leftover|store|storage|reheat|keep|days|meal prep)\b/.test(q)) {
    return `${recipe.storageTips ?? `Store airtight in the fridge for up to ${recipe.maxLeftoverDays} days.`} Reheat friendliness: ${recipe.leftoverFriendlyScore}/5 (keeps up to ${recipe.maxLeftoverDays} day${recipe.maxLeftoverDays === 1 ? '' : 's'} chilled).`;
  }

  // Cost / Coles price question
  if (/\b(cost|price|coles|budget|cheap|expensive|aud)\b/.test(q)) {
    const cost = estimateRecipeCostAud(recipe);
    return `Estimated Coles Australia cost for ${recipe.title} is about ${formatAud(cost.perServingAud)} per serving (${formatAud(cost.perServingAud * scaledServings)} for ${scaledServings} servings). Tip: buying Coles Homebrand canned legumes, frozen veg, and dried lentils keeps this even cheaper!`;
  }

  // Air fryer / shortcut / time question
  if (/\b(air fryer|shortcut|faster|quick|time|oven)\b/.test(q)) {
    return `Total time is ${recipe.prepTimeMinutes + recipe.cookTimeMinutes} mins (${recipe.prepTimeMinutes}m prep, ${recipe.cookTimeMinutes}m cook). For an air-fryer shortcut on roasted veggies, tofu, or chickpeas, cook at 195°C for 12–14 mins, shaking halfway!`;
  }

  // Default helpful summary
  const keyIngs = recipe.ingredients
    .slice(0, 5)
    .map((i) => `${i.displayName} (${formatQuantity(i.quantity * scale, i.unit)})`)
    .join(', ');
  return `For ${scaledServings} servings of ${recipe.title}, key ingredients include ${keyIngs}. Ask me about substitutions, oil amounts, making it vegan/GF, Coles cost, or air-fryer shortcuts — or connect a free Gemini API key in Insights for full open-ended AI Chef chat!`;
}

function capitalizeWords(input: string): string {
  return input
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}
