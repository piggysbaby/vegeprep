import { Recipe } from '../types/models';

/**
 * Exhaustive non-vegetarian ingredient and dish patterns.
 * Matches whole words/phrases to avoid false positives on plant-based ingredients
 * (e.g., "eggplant", "peanut butter", "butternut squash", "chickpea", "vegetable broth").
 */
const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  // Red meat & pork
  { pattern: /\b(beef|steak|brisket|sirloin|ribeye|veal|bison|venison|lamb|mutton|goat meat)\b/i, label: 'red meat' },
  { pattern: /\b(pork|bacon|pancetta|prosciutto|guanciale|ham|salami|pepperoni|chorizo|mortadella|sausage|hot dog|lard|suet|tallow)\b/i, label: 'pork/processed meat' },
  { pattern: /\b(meatball|meatballs|meatloaf|minced meat|ground meat|carnitas|al pastor|carne asada|bolognese)\b/i, label: 'meat' },
  // Poultry
  { pattern: /\b(chicken|turkey|duck|goose|quail|pheasant|poultry|giblets|foie gras|schmaltz)\b/i, label: 'poultry' },
  // Fish & seafood
  { pattern: /\b(fish|salmon|tuna|cod|halibut|trout|sardine|sardines|anchovy|anchovies|mackerel|herring|tilapia|snapper|bass|mahi|swordfish|catfish|pollock|haddock|kipper|bonito|katsuobushi|caviar|roe)\b/i, label: 'fish' },
  { pattern: /\b(shrimp|prawn|prawns|crab|lobster|crawfish|crayfish|clam|clams|mussel|mussels|oyster|oysters|scallop|scallops|squid|calamari|octopus|shellfish|seafood)\b/i, label: 'shellfish/seafood' },
  // Animal-flesh broths, sauces, and hidden animal derivatives
  { pattern: /\b(bone broth|chicken broth|chicken stock|beef broth|beef stock|pork broth|fish broth|fish stock|seafood stock|dashi)\b/i, label: 'animal broth/stock' },
  { pattern: /\b(fish sauce|oyster sauce|shrimp paste|anchovy paste|worcestershire|caesar dressing)\b/i, label: 'animal-derived sauce' },
  { pattern: /\b(gelatin|gelatine|isinglass|aspic|animal rennet)\b/i, label: 'gelatin/animal rennet' },
];

/**
 * Safe plant-based overrides when explicitly qualified (e.g., "vegan fish sauce", "vegetarian oyster sauce",
 * "kombu dashi", "shiitake dashi", "vegan worcestershire", "tofu bacon" is still avoided in curated recipes
 * unless explicitly vegan-qualified).
 */
const SAFE_PLANT_QUALIFIERS = [
  /\b(vegan|vegetarian|plant[- ]based|mushroom|kombu|kelp|shiitake|soy|tofu|seitan|tempeh|meatless|mock)\s+(broth|stock|dashi|oyster sauce|fish sauce|worcestershire|sausage|bacon|chicken|beef|pork|meatball|meatballs|chorizo|caesar dressing)\b/gi,
  /\b(meat|fish|poultry|seafood|shellfish|gelatin|animal)[- ]free\b/gi,
  /\b(eggplant|peanut|butternut|chickpea|chickpeas|coconut|sweetbread|nutmeg|dragonfruit|starfruit|passionfruit|grapefruit|breadfruit)\b/gi,
];

function stripSafePlantPhrases(text: string): string {
  let cleaned = text;
  for (const safe of SAFE_PLANT_QUALIFIERS) {
    cleaned = cleaned.replace(safe, ' ');
  }
  return cleaned;
}

export interface VegetarianValidationResult {
  isValid: boolean;
  violations: string[];
}

export function checkTextIsVegetarian(text: string): string[] {
  const cleaned = stripSafePlantPhrases(text);
  const violations: string[] = [];
  for (const { pattern, label } of FORBIDDEN_PATTERNS) {
    const match = cleaned.match(pattern);
    if (match) {
      violations.push(`${label} ("${match[0]}")`);
    }
  }
  return violations;
}

export function validateStrictlyVegetarianRecipe(recipe: Recipe): VegetarianValidationResult {
  const violations: string[] = [];

  if (!recipe.tags.includes('vegetarian')) {
    violations.push('missing required "vegetarian" tag');
  }

  for (const v of checkTextIsVegetarian(recipe.title)) {
    violations.push(`title contains ${v}`);
  }
  for (const v of checkTextIsVegetarian(recipe.description)) {
    violations.push(`description contains ${v}`);
  }

  for (const ing of recipe.ingredients) {
    const ingViolations = [
      ...checkTextIsVegetarian(ing.name),
      ...checkTextIsVegetarian(ing.displayName),
    ];
    for (const v of new Set(ingViolations)) {
      violations.push(`ingredient "${ing.displayName}" contains ${v}`);
    }
  }

  for (const step of recipe.instructions) {
    for (const v of checkTextIsVegetarian(step)) {
      violations.push(`instruction contains ${v}`);
    }
  }

  return {
    isValid: violations.length === 0,
    violations: Array.from(new Set(violations)),
  };
}

export function assertStrictlyVegetarianRecipe(recipe: Recipe): Recipe {
  const normalized: Recipe = {
    ...recipe,
    tags: recipe.tags.includes('vegetarian') ? recipe.tags : ['vegetarian', ...recipe.tags],
  };
  const result = validateStrictlyVegetarianRecipe(normalized);
  if (!result.isValid) {
    throw new Error(
      `Vegetarian policy violation in recipe "${recipe.title}": ${result.violations.join('; ')}`
    );
  }
  return normalized;
}

export function filterStrictlyVegetarianIngredients(names: string[]): string[] {
  return names.filter((name) => checkTextIsVegetarian(name).length === 0);
}
