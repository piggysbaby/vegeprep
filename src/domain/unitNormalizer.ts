/**
 * Ingredient normalization, unit conversion, merging, and culinary formatting.
 */

export type UnitFamily = 'volume' | 'weight' | 'count';

interface UnitDefinition {
  canonical: string;
  family: UnitFamily;
  toBase: number; // Volume base = ml, Weight base = g, Count base = 1
}

const UNIT_ALIASES: Record<string, UnitDefinition> = {
  // Volume (base = ml)
  ml: { canonical: 'ml', family: 'volume', toBase: 1 },
  milliliter: { canonical: 'ml', family: 'volume', toBase: 1 },
  milliliters: { canonical: 'ml', family: 'volume', toBase: 1 },
  l: { canonical: 'l', family: 'volume', toBase: 1000 },
  liter: { canonical: 'l', family: 'volume', toBase: 1000 },
  liters: { canonical: 'l', family: 'volume', toBase: 1000 },
  tsp: { canonical: 'tsp', family: 'volume', toBase: 5 },
  teaspoon: { canonical: 'tsp', family: 'volume', toBase: 5 },
  teaspoons: { canonical: 'tsp', family: 'volume', toBase: 5 },
  tbsp: { canonical: 'tbsp', family: 'volume', toBase: 15 },
  tablespoon: { canonical: 'tbsp', family: 'volume', toBase: 15 },
  tablespoons: { canonical: 'tbsp', family: 'volume', toBase: 15 },
  cup: { canonical: 'cup', family: 'volume', toBase: 240 },
  cups: { canonical: 'cup', family: 'volume', toBase: 240 },

  // Weight (base = g)
  g: { canonical: 'g', family: 'weight', toBase: 1 },
  gram: { canonical: 'g', family: 'weight', toBase: 1 },
  grams: { canonical: 'g', family: 'weight', toBase: 1 },
  kg: { canonical: 'kg', family: 'weight', toBase: 1000 },
  kilogram: { canonical: 'kg', family: 'weight', toBase: 1000 },
  kilograms: { canonical: 'kg', family: 'weight', toBase: 1000 },
  oz: { canonical: 'oz', family: 'weight', toBase: 28.35 },
  ounce: { canonical: 'oz', family: 'weight', toBase: 28.35 },
  ounces: { canonical: 'oz', family: 'weight', toBase: 28.35 },
  lb: { canonical: 'lb', family: 'weight', toBase: 453.6 },
  lbs: { canonical: 'lb', family: 'weight', toBase: 453.6 },

  // Count units (do not merge across different count containers like can vs whole)
  whole: { canonical: 'whole', family: 'count', toBase: 1 },
  piece: { canonical: 'whole', family: 'count', toBase: 1 },
  pieces: { canonical: 'whole', family: 'count', toBase: 1 },
  clove: { canonical: 'clove', family: 'count', toBase: 1 },
  cloves: { canonical: 'clove', family: 'count', toBase: 1 },
  can: { canonical: 'can', family: 'count', toBase: 1 },
  cans: { canonical: 'can', family: 'count', toBase: 1 },
  bunch: { canonical: 'bunch', family: 'count', toBase: 1 },
  bunches: { canonical: 'bunch', family: 'count', toBase: 1 },
  slice: { canonical: 'slice', family: 'count', toBase: 1 },
  slices: { canonical: 'slice', family: 'count', toBase: 1 },
  sheet: { canonical: 'sheet', family: 'count', toBase: 1 },
  sheets: { canonical: 'sheet', family: 'count', toBase: 1 },
  stalk: { canonical: 'stalk', family: 'count', toBase: 1 },
  stalks: { canonical: 'stalk', family: 'count', toBase: 1 },
  sprig: { canonical: 'sprig', family: 'count', toBase: 1 },
  sprigs: { canonical: 'sprig', family: 'count', toBase: 1 },
  package: { canonical: 'package', family: 'count', toBase: 1 },
  pack: { canonical: 'package', family: 'count', toBase: 1 },
};

export function normalizeIngredientName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeUnit(unit: string): string {
  const key = unit.trim().toLowerCase();
  return UNIT_ALIASES[key]?.canonical ?? key;
}

export function getUnitDefinition(unit: string): UnitDefinition | null {
  return UNIT_ALIASES[unit.trim().toLowerCase()] ?? null;
}

/**
 * Returns a merge key that groups compatible metric/imperial volume or weight units
 * under the same normalized ingredient name, while preserving distinct count units.
 */
export function getMergeBucketKey(normalizedName: string, unit: string): string {
  const def = getUnitDefinition(unit);
  if (!def) {
    return `${normalizedName}::raw::${unit.trim().toLowerCase()}`;
  }
  if (def.family === 'weight') {
    return `${normalizedName}::weight`;
  }
  if (def.family === 'volume') {
    // Keep culinary spoon/cup family merged with ml/l cleanly
    return `${normalizedName}::volume`;
  }
  return `${normalizedName}::count::${def.canonical}`;
}

/**
 * Converts a quantity from its unit into its family's base value (g for weight, ml for volume, 1 for count).
 */
export function toBaseQuantity(quantity: number, unit: string): { baseQuantity: number; family: UnitFamily; canonical: string } {
  const def = getUnitDefinition(unit);
  if (!def) {
    return { baseQuantity: quantity, family: 'count', canonical: unit.trim().toLowerCase() };
  }
  return {
    baseQuantity: quantity * def.toBase,
    family: def.family,
    canonical: def.canonical,
  };
}

/**
 * Converts a merged base quantity back to the cleanest grocery-friendly unit.
 */
export function fromBaseQuantity(
  baseQuantity: number,
  family: UnitFamily,
  preferredUnit: string
): { quantity: number; unit: string } {
  if (family === 'weight') {
    if (baseQuantity >= 1000) {
      return { quantity: roundClean(baseQuantity / 1000, 2), unit: 'kg' };
    }
    return { quantity: roundClean(baseQuantity, 0), unit: 'g' };
  }

  if (family === 'volume') {
    // If original unit was metric ml/l, stay metric
    if (preferredUnit === 'ml' || preferredUnit === 'l') {
      if (baseQuantity >= 1000) {
        return { quantity: roundClean(baseQuantity / 1000, 2), unit: 'l' };
      }
      return { quantity: roundClean(baseQuantity, 0), unit: 'ml' };
    }
    // Otherwise use culinary cup/tbsp/tsp ladder
    if (baseQuantity >= 120) {
      return { quantity: roundQuarter(baseQuantity / 240), unit: 'cup' };
    }
    if (baseQuantity >= 15) {
      return { quantity: roundHalf(baseQuantity / 15), unit: 'tbsp' };
    }
    return { quantity: roundQuarter(baseQuantity / 5), unit: 'tsp' };
  }

  // Count units: clean quarter or half steps
  return { quantity: roundQuarter(baseQuantity), unit: preferredUnit };
}

export function roundClean(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function roundQuarter(value: number): number {
  return Math.max(0.25, Math.round(value * 4) / 4);
}

export function roundHalf(value: number): number {
  return Math.max(0.5, Math.round(value * 2) / 2);
}

export function formatQuantity(quantity: number, unit: string): string {
  const q = Number.isFinite(quantity) ? quantity : 0;
  const whole = Math.floor(q);
  const frac = Math.round((q - whole) * 100) / 100;

  let qtyStr: string;
  if (Math.abs(frac) < 0.04) {
    qtyStr = String(whole);
  } else if (Math.abs(frac - 0.25) < 0.05) {
    qtyStr = whole > 0 ? `${whole} ¼` : '¼';
  } else if (Math.abs(frac - 0.5) < 0.05) {
    qtyStr = whole > 0 ? `${whole} ½` : '½';
  } else if (Math.abs(frac - 0.75) < 0.05) {
    qtyStr = whole > 0 ? `${whole} ¾` : '¾';
  } else if (Math.abs(frac - 0.33) < 0.05) {
    qtyStr = whole > 0 ? `${whole} ⅓` : '⅓';
  } else if (Math.abs(frac - 0.67) < 0.05) {
    qtyStr = whole > 0 ? `${whole} ⅔` : '⅔';
  } else {
    qtyStr = String(roundClean(q, 1));
  }

  const normalized = normalizeUnit(unit);
  if (normalized === 'whole') {
    return qtyStr;
  }

  const pluralize = q > 1 && ['cup', 'can', 'clove', 'bunch', 'slice', 'sheet', 'stalk', 'sprig', 'package'].includes(normalized);
  const unitLabel = pluralize ? (normalized === 'bunch' ? 'bunches' : `${normalized}s`) : normalized;

  return `${qtyStr} ${unitLabel}`;
}
