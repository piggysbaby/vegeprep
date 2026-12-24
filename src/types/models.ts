export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type DietaryTag =
  | 'vegetarian' // Always required on every recipe
  | 'vegan'
  | 'high-protein'
  | 'gluten-free'
  | 'dairy-free'
  | 'meal-prep-friendly'
  | 'under-30-min'
  | 'one-pot';

export type GroceryCategory =
  | 'Produce'
  | 'Tofu, Tempeh & Plant Proteins'
  | 'Dairy & Eggs'
  | 'Grains, Pasta & Bakery'
  | 'Canned & Legumes'
  | 'Spices, Oils & Sauces'
  | 'Nuts, Seeds & Pantry'
  | 'Frozen'
  | 'Other';

export interface NutritionInfo {
  calories: number; // kcal per serving
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams: number;
}

export interface Ingredient {
  id: string;
  name: string; // Normalized name for merging, e.g., "yellow onion"
  displayName: string; // e.g., "Yellow Onion, diced"
  quantity: number; // Base quantity for baseServings
  unit: string; // Normalized unit: "g", "ml", "cup", "tbsp", "tsp", "whole", "clove", "can"
  category: GroceryCategory;
  isPantryStaple?: boolean; // e.g., salt, olive oil, black pepper
}

export interface Recipe {
  id: string;
  title: string;
  description: string;
  cuisine: string; // e.g., "Mediterranean", "Thai", "Mexican", "Indian", "Italian"
  imageUrl: string; // Verified, accurate photo of this exact dish (local://, data:, file://, https://)
  imageAlt: string;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  baseServings: number; // Standard recipe yield (e.g., 2)
  leftoverFriendlyScore: 1 | 2 | 3 | 4 | 5; // How well it reheats (used by leftover engine)
  maxLeftoverDays: number; // Shelf life in fridge (e.g., 3-4 days)
  mealTypes: MealType[];
  tags: DietaryTag[];
  nutritionPerServing: NutritionInfo;
  ingredients: Ingredient[];
  instructions: string[];
  storageTips?: string; // How to store/reheat leftovers best
  source: 'curated' | 'ai-fridge' | 'ai-generated';
  createdAt: string;
}

export interface MealFeedback {
  status: 'rated' | 'did_not_eat';
  rating?: 1 | 2 | 3 | 4 | 5; // Only present when status === 'rated'
  notes?: string;
  loggedAt: string;
}

export interface MealSlot {
  id: string;
  date: string; // ISO date "YYYY-MM-DD"
  dayOfWeek: DayOfWeek;
  mealType: MealType;
  status: 'planned' | 'skipped'; // "skipped" = closed day/meal, excluded from groceries
  recipeId?: string;
  // Batch cooking & leftover linking
  isLeftover: boolean;
  parentSlotId?: string; // If isLeftover === true, points to the "cook" slot
  batchServingsToCook: number; // On cook slots: 1 + count of active linked leftover slots. On leftover slots: 0.
  // Feedback & Rating
  feedback?: MealFeedback;
}

export interface DayPlan {
  date: string;
  dayOfWeek: DayOfWeek;
  isDayClosed: boolean; // Single toggle to close/skip the entire day
  closeReason?: string; // Optional: "Eating out", "Traveling", etc.
  slots: MealSlot[];
}

export interface WeeklyMealPlan {
  id: string;
  weekStartDate: string; // Monday ISO date
  targetLeftoverMealsPerWeek: number; // e.g., 4 leftover meals per week
  days: DayPlan[];
}

export interface GrocerySourceContribution {
  recipeId: string;
  recipeTitle: string;
  quantityContribution: number;
  dayOfWeek: string;
}

export interface GroceryItem {
  id: string;
  normalizedName: string;
  displayName: string;
  totalQuantity: number;
  unit: string;
  category: GroceryCategory;
  checked: boolean;
  alreadyHaveInPantry: boolean;
  isManualItem: boolean;
  isPantryStaple?: boolean;
  sourceRecipes: GrocerySourceContribution[];
}

export interface RecipePreferenceStats {
  recipeId: string;
  ratings: number[]; // History of 1-5 ratings (never includes "did_not_eat")
  averageRating: number;
  timesCooked: number;
  timesDidNotEat: number; // Tracked separately, does NOT penalize rating
  lastScheduledDate?: string;
  recommendationWeight: number; // Dynamic score used by the weekly plan generator
}

export interface FeedbackLogEntry {
  id: string;
  slotId: string;
  recipeId: string;
  recipeTitle: string;
  date: string;
  dayOfWeek: DayOfWeek;
  mealType: MealType;
  status: 'rated' | 'did_not_eat';
  rating?: 1 | 2 | 3 | 4 | 5;
  notes?: string;
  loggedAt: string;
}

export interface UserPreferences {
  dietaryMode: 'vegetarian' | 'vegan';
  dairyFree: boolean;
  eggFree: boolean;
  glutenFree: boolean;
  excludedAllergens: string[]; // e.g., ['peanuts', 'tree nuts', 'soy', 'sesame']
  householdSize: number; // Servings multiplier per meal slot (1..6)
  targetLeftoverMealsPerWeek: number; // 0..8
  hidePantryStaplesInGroceries: boolean;
  includeBreakfast: boolean;
  includeSnacks: boolean;
}

export interface DetectedFridgeIngredient {
  name: string;
  quantityHint?: string;
  confidence: 'high' | 'medium';
  /** Normalized [ymin, xmin, ymax, xmax] bounding box on a 0..1000 scale from Gemini Vision */
  box2d?: [number, number, number, number];
  /** Short visual note of what the AI saw in the photo (e.g. "Green container on top shelf") */
  notes?: string;
}

export interface FridgeScanResult {
  id: string;
  photoUri?: string;
  photoWidth?: number;
  photoHeight?: number;
  detectedIngredients: DetectedFridgeIngredient[];
  suggestedRecipes: Array<{
    recipe: Recipe;
    matchedIngredients: string[];
    missingCoreIngredients: string[];
    matchPercentage: number;
  }>;
  scannedAt: string;
  usedLiveAi: boolean;
  notice?: string;
}

export const DAYS_OF_WEEK: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const GROCERY_AISLE_ORDER: GroceryCategory[] = [
  'Produce',
  'Tofu, Tempeh & Plant Proteins',
  'Dairy & Eggs',
  'Grains, Pasta & Bakery',
  'Canned & Legumes',
  'Spices, Oils & Sauces',
  'Nuts, Seeds & Pantry',
  'Frozen',
  'Other',
];

export const SUPPORTED_CUISINES = [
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
] as const;

export const COMMON_ALLERGENS = ['peanuts', 'tree nuts', 'soy', 'sesame', 'dairy', 'eggs', 'gluten'] as const;

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  dietaryMode: 'vegetarian',
  dairyFree: false,
  eggFree: false,
  glutenFree: false,
  excludedAllergens: [],
  householdSize: 1,
  targetLeftoverMealsPerWeek: 4,
  hidePantryStaplesInGroceries: false,
  includeBreakfast: true,
  includeSnacks: false,
};
