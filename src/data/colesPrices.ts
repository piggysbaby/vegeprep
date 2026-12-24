import { GroceryItem, Ingredient, Recipe } from '../types/models';
import { normalizeIngredientName, normalizeUnit, toBaseQuantity } from '../domain/unitNormalizer';

/**
 * Representative Coles Supermarket Australia (AUD) shelf prices.
 * Prices reflect typical regular Coles AU retail pricing (in AUD) for standard pack sizes
 * so vegeprep can estimate both:
 *  - Proportional recipe cost per serving (based on actual quantity used)
 *  - Practical supermarket checkout cost for the weekly grocery list
 */
export interface ColesPriceEntry {
  /** Coles shelf price in AUD for the standard retail pack */
  packPriceAud: number;
  /** Standard retail pack size in the packUnit */
  packQuantity: number;
  /** Unit of the packQuantity (g, ml, whole, can, bunch, slice, sheet, stalk, sprig, package, cup) */
  packUnit: string;
  /** Human-readable Coles shelf description, e.g. "$2.80 / 400g can" */
  shelfLabel: string;
}

const COLES_PRICE_CATALOG: Record<string, ColesPriceEntry> = {
  // Produce
  'yellow onion': { packPriceAud: 0.9, packQuantity: 1, packUnit: 'whole', shelfLabel: '$0.90 ea (Coles)' },
  'red onion': { packPriceAud: 1.1, packQuantity: 1, packUnit: 'whole', shelfLabel: '$1.10 ea (Coles)' },
  'red bell pepper': { packPriceAud: 2.2, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.20 ea (Coles)' },
  'green bell pepper': { packPriceAud: 2.0, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.00 ea (Coles)' },
  'yellow bell pepper': { packPriceAud: 2.2, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.20 ea (Coles)' },
  garlic: { packPriceAud: 1.2, packQuantity: 10, packUnit: 'clove', shelfLabel: '$1.20 / bulb (Coles)' },
  'fresh ginger': { packPriceAud: 2.5, packQuantity: 6, packUnit: 'tbsp', shelfLabel: '$2.50 / knob (Coles)' },
  'fresh parsley': { packPriceAud: 3.2, packQuantity: 1, packUnit: 'cup', shelfLabel: '$3.20 / bunch (Coles)' },
  'fresh cilantro': { packPriceAud: 3.2, packQuantity: 1, packUnit: 'cup', shelfLabel: '$3.20 / bunch (Coles)' },
  'fresh mint': { packPriceAud: 3.2, packQuantity: 1, packUnit: 'cup', shelfLabel: '$3.20 / bunch (Coles)' },
  'fresh basil': { packPriceAud: 3.5, packQuantity: 1, packUnit: 'cup', shelfLabel: '$3.50 / bunch (Coles)' },
  'fresh dill': { packPriceAud: 3.2, packQuantity: 1, packUnit: 'cup', shelfLabel: '$3.20 / bunch (Coles)' },
  'fresh sage': { packPriceAud: 3.2, packQuantity: 8, packUnit: 'sprig', shelfLabel: '$3.20 / pack (Coles)' },
  'fresh thyme': { packPriceAud: 3.2, packQuantity: 8, packUnit: 'sprig', shelfLabel: '$3.20 / pack (Coles)' },
  'fresh rosemary': { packPriceAud: 3.2, packQuantity: 6, packUnit: 'sprig', shelfLabel: '$3.20 / pack (Coles)' },
  'thai basil': { packPriceAud: 3.5, packQuantity: 1, packUnit: 'cup', shelfLabel: '$3.50 / bunch (Coles)' },
  'shiitake mushrooms': { packPriceAud: 5.5, packQuantity: 150, packUnit: 'g', shelfLabel: '$5.50 / 150g (Coles)' },
  'cremini mushrooms': { packPriceAud: 4.5, packQuantity: 250, packUnit: 'g', shelfLabel: '$4.50 / 250g (Coles)' },
  'button mushrooms': { packPriceAud: 4.2, packQuantity: 250, packUnit: 'g', shelfLabel: '$4.20 / 250g (Coles)' },
  'portobello mushrooms': { packPriceAud: 5.0, packQuantity: 200, packUnit: 'g', shelfLabel: '$5.00 / 200g (Coles)' },
  avocado: { packPriceAud: 2.5, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.50 ea (Coles)' },
  scallions: { packPriceAud: 2.8, packQuantity: 6, packUnit: 'stalk', shelfLabel: '$2.80 / bunch (Coles)' },
  'garlic chives': { packPriceAud: 3.0, packQuantity: 8, packUnit: 'stalk', shelfLabel: '$3.00 / bunch (Coles)' },
  'fresh figs': { packPriceAud: 6.0, packQuantity: 4, packUnit: 'whole', shelfLabel: '$6.00 / 4pk (Coles)' },
  'baby spinach': { packPriceAud: 3.0, packQuantity: 120, packUnit: 'g', shelfLabel: '$3.00 / 120g bag (Coles)' },
  'tuscan kale': { packPriceAud: 3.5, packQuantity: 200, packUnit: 'g', shelfLabel: '$3.50 / bunch (Coles)' },
  arugula: { packPriceAud: 3.0, packQuantity: 120, packUnit: 'g', shelfLabel: '$3.00 / 120g bag (Coles)' },
  'fresh salsa': { packPriceAud: 4.0, packQuantity: 1.5, packUnit: 'cup', shelfLabel: '$4.00 / 300g tub (Coles)' },
  zucchini: { packPriceAud: 1.4, packQuantity: 1, packUnit: 'whole', shelfLabel: '$1.40 ea (Coles)' },
  cucumber: { packPriceAud: 2.2, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.20 ea (Coles)' },
  lemon: { packPriceAud: 1.0, packQuantity: 1, packUnit: 'whole', shelfLabel: '$1.00 ea (Coles)' },
  lime: { packPriceAud: 1.2, packQuantity: 1, packUnit: 'whole', shelfLabel: '$1.20 ea (Coles)' },
  'bean sprouts': { packPriceAud: 2.5, packQuantity: 250, packUnit: 'g', shelfLabel: '$2.50 / 250g (Coles)' },
  'roma tomatoes': { packPriceAud: 0.9, packQuantity: 1, packUnit: 'whole', shelfLabel: '$0.90 ea (Coles)' },
  'cherry tomatoes': { packPriceAud: 3.5, packQuantity: 250, packUnit: 'g', shelfLabel: '$3.50 / 250g punnet (Coles)' },
  'sweet potato': { packPriceAud: 4.5, packQuantity: 1000, packUnit: 'g', shelfLabel: '$4.50 / kg (Coles)' },
  potatoes: { packPriceAud: 4.0, packQuantity: 1000, packUnit: 'g', shelfLabel: '$4.00 / kg (Coles)' },
  'baby potatoes': { packPriceAud: 4.5, packQuantity: 750, packUnit: 'g', shelfLabel: '$4.50 / 750g bag (Coles)' },
  'baby bok choy': { packPriceAud: 2.8, packQuantity: 2, packUnit: 'whole', shelfLabel: '$2.80 / bunch (Coles)' },
  carrots: { packPriceAud: 0.6, packQuantity: 1, packUnit: 'whole', shelfLabel: '$0.60 ea (Coles)' },
  'red cabbage': { packPriceAud: 3.5, packQuantity: 500, packUnit: 'g', shelfLabel: '$3.50 / half (Coles)' },
  'green cabbage': { packPriceAud: 3.0, packQuantity: 500, packUnit: 'g', shelfLabel: '$3.00 / half (Coles)' },
  'butternut squash': { packPriceAud: 3.9, packQuantity: 1000, packUnit: 'g', shelfLabel: '$3.90 / kg (Coles)' },
  'brussels sprouts': { packPriceAud: 4.5, packQuantity: 400, packUnit: 'g', shelfLabel: '$4.50 / 400g (Coles)' },
  broccoli: { packPriceAud: 3.2, packQuantity: 350, packUnit: 'g', shelfLabel: '$3.20 / head (Coles)' },
  broccolini: { packPriceAud: 3.5, packQuantity: 1, packUnit: 'bunch', shelfLabel: '$3.50 / bunch (Coles)' },
  cauliflower: { packPriceAud: 4.5, packQuantity: 600, packUnit: 'g', shelfLabel: '$4.50 / half (Coles)' },
  eggplant: { packPriceAud: 2.8, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.80 ea (Coles)' },
  asparagus: { packPriceAud: 3.8, packQuantity: 1, packUnit: 'bunch', shelfLabel: '$3.80 / bunch (Coles)' },
  'green beans': { packPriceAud: 3.5, packQuantity: 250, packUnit: 'g', shelfLabel: '$3.50 / 250g (Coles)' },
  'snap peas': { packPriceAud: 3.8, packQuantity: 200, packUnit: 'g', shelfLabel: '$3.80 / 200g (Coles)' },
  celery: { packPriceAud: 2.8, packQuantity: 6, packUnit: 'stalk', shelfLabel: '$2.80 / half bunch (Coles)' },
  leek: { packPriceAud: 2.5, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.50 ea (Coles)' },
  fennel: { packPriceAud: 2.8, packQuantity: 1, packUnit: 'whole', shelfLabel: '$2.80 / bulb (Coles)' },
  beetroot: { packPriceAud: 3.5, packQuantity: 400, packUnit: 'g', shelfLabel: '$3.50 / 400g (Coles)' },
  radishes: { packPriceAud: 3.0, packQuantity: 1, packUnit: 'bunch', shelfLabel: '$3.00 / bunch (Coles)' },
  jalapeno: { packPriceAud: 0.9, packQuantity: 1, packUnit: 'whole', shelfLabel: '$0.90 ea (Coles)' },
  'red chili': { packPriceAud: 0.8, packQuantity: 1, packUnit: 'whole', shelfLabel: '$0.80 ea (Coles)' },
  banana: { packPriceAud: 0.75, packQuantity: 1, packUnit: 'whole', shelfLabel: '$0.75 ea (Coles)' },
  blueberries: { packPriceAud: 4.5, packQuantity: 125, packUnit: 'g', shelfLabel: '$4.50 / 125g punnet (Coles)' },
  strawberries: { packPriceAud: 4.0, packQuantity: 250, packUnit: 'g', shelfLabel: '$4.00 / 250g punnet (Coles)' },
  mango: { packPriceAud: 3.5, packQuantity: 1, packUnit: 'whole', shelfLabel: '$3.50 ea (Coles)' },
  apple: { packPriceAud: 1.0, packQuantity: 1, packUnit: 'whole', shelfLabel: '$1.00 ea (Coles)' },
  'vegan kimchi': { packPriceAud: 6.5, packQuantity: 300, packUnit: 'g', shelfLabel: '$6.50 / 300g jar (Coles)' },

  // Tofu, Tempeh & Plant Proteins
  'extra firm tofu': { packPriceAud: 3.2, packQuantity: 300, packUnit: 'g', shelfLabel: '$3.20 / 300g (Coles)' },
  'silken tofu': { packPriceAud: 3.0, packQuantity: 300, packUnit: 'g', shelfLabel: '$3.00 / 300g (Coles)' },
  tempeh: { packPriceAud: 5.5, packQuantity: 300, packUnit: 'g', shelfLabel: '$5.50 / 300g (Coles)' },
  'plant mince': { packPriceAud: 7.5, packQuantity: 400, packUnit: 'g', shelfLabel: '$7.50 / 400g (Coles)' },
  'falafel mix': { packPriceAud: 5.0, packQuantity: 250, packUnit: 'g', shelfLabel: '$5.00 / 250g (Coles)' },

  // Dairy & Eggs
  eggs: { packPriceAud: 6.2, packQuantity: 12, packUnit: 'whole', shelfLabel: '$6.20 / 12pk Free Range (Coles)' },
  'feta cheese': { packPriceAud: 4.5, packQuantity: 200, packUnit: 'g', shelfLabel: '$4.50 / 200g (Coles)' },
  'greek yogurt': { packPriceAud: 5.5, packQuantity: 500, packUnit: 'g', shelfLabel: '$5.50 / 500g tub (Coles)' },
  'oat milk': { packPriceAud: 3.5, packQuantity: 4, packUnit: 'cup', shelfLabel: '$3.50 / 1L (Coles)' },
  'almond milk': { packPriceAud: 2.8, packQuantity: 4, packUnit: 'cup', shelfLabel: '$2.80 / 1L (Coles)' },
  paneer: { packPriceAud: 6.0, packQuantity: 225, packUnit: 'g', shelfLabel: '$6.00 / 225g (Coles)' },
  halloumi: { packPriceAud: 5.5, packQuantity: 200, packUnit: 'g', shelfLabel: '$5.50 / 200g (Coles)' },
  'heavy cream': { packPriceAud: 3.5, packQuantity: 300, packUnit: 'ml', shelfLabel: '$3.50 / 300ml (Coles)' },
  'cotija cheese': { packPriceAud: 5.0, packQuantity: 180, packUnit: 'g', shelfLabel: '$5.00 / 180g (Coles)' },
  'vegetarian parmesan': { packPriceAud: 6.0, packQuantity: 150, packUnit: 'g', shelfLabel: '$6.00 / 150g (Coles)' },
  mozzarella: { packPriceAud: 4.8, packQuantity: 250, packUnit: 'g', shelfLabel: '$4.80 / 250g (Coles)' },
  ricotta: { packPriceAud: 4.2, packQuantity: 375, packUnit: 'g', shelfLabel: '$4.20 / 375g (Coles)' },
  'cheddar cheese': { packPriceAud: 5.5, packQuantity: 250, packUnit: 'g', shelfLabel: '$5.50 / 250g (Coles)' },
  'cottage cheese': { packPriceAud: 4.0, packQuantity: 250, packUnit: 'g', shelfLabel: '$4.00 / 250g (Coles)' },
  butter: { packPriceAud: 6.5, packQuantity: 250, packUnit: 'g', shelfLabel: '$6.50 / 250g (Coles)' },

  // Grains, Pasta & Bakery
  'sourdough bread': { packPriceAud: 6.0, packQuantity: 12, packUnit: 'slice', shelfLabel: '$6.00 / loaf (Coles)' },
  'short grain brown rice': { packPriceAud: 3.8, packQuantity: 4, packUnit: 'cup', shelfLabel: '$3.80 / 1kg (Coles)' },
  'basmati rice': { packPriceAud: 4.2, packQuantity: 4, packUnit: 'cup', shelfLabel: '$4.20 / 1kg (Coles)' },
  'jasmine rice': { packPriceAud: 3.8, packQuantity: 4, packUnit: 'cup', shelfLabel: '$3.80 / 1kg (Coles)' },
  'arborio rice': { packPriceAud: 4.5, packQuantity: 4, packUnit: 'cup', shelfLabel: '$4.50 / 1kg (Coles)' },
  'rolled oats': { packPriceAud: 2.4, packQuantity: 6, packUnit: 'cup', shelfLabel: '$2.40 / 750g (Coles)' },
  quinoa: { packPriceAud: 4.8, packQuantity: 2.5, packUnit: 'cup', shelfLabel: '$4.80 / 400g (Coles)' },
  couscous: { packPriceAud: 3.2, packQuantity: 3, packUnit: 'cup', shelfLabel: '$3.20 / 500g (Coles)' },
  farro: { packPriceAud: 5.0, packQuantity: 2.5, packUnit: 'cup', shelfLabel: '$5.00 / 400g (Coles)' },
  polenta: { packPriceAud: 3.5, packQuantity: 3, packUnit: 'cup', shelfLabel: '$3.50 / 500g (Coles)' },
  'flour tortillas': { packPriceAud: 4.2, packQuantity: 8, packUnit: 'whole', shelfLabel: '$4.20 / 8pk (Coles)' },
  'corn tortillas': { packPriceAud: 4.5, packQuantity: 12, packUnit: 'whole', shelfLabel: '$4.50 / 12pk (Coles)' },
  'pita bread': { packPriceAud: 3.8, packQuantity: 6, packUnit: 'whole', shelfLabel: '$3.80 / 6pk (Coles)' },
  'garlic naan': { packPriceAud: 4.0, packQuantity: 4, packUnit: 'whole', shelfLabel: '$4.00 / 4pk (Coles)' },
  'flat rice noodles': { packPriceAud: 3.2, packQuantity: 375, packUnit: 'g', shelfLabel: '$3.20 / 375g (Coles)' },
  'soba noodles': { packPriceAud: 3.5, packQuantity: 270, packUnit: 'g', shelfLabel: '$3.50 / 270g (Coles)' },
  'udon noodles': { packPriceAud: 3.8, packQuantity: 400, packUnit: 'g', shelfLabel: '$3.80 / 400g (Coles)' },
  'ramen noodles': { packPriceAud: 3.6, packQuantity: 250, packUnit: 'g', shelfLabel: '$3.60 / 250g (Coles)' },
  'rigatoni pasta': { packPriceAud: 2.2, packQuantity: 500, packUnit: 'g', shelfLabel: '$2.20 / 500g (Coles)' },
  'spaghetti': { packPriceAud: 2.0, packQuantity: 500, packUnit: 'g', shelfLabel: '$2.00 / 500g (Coles)' },
  'penne pasta': { packPriceAud: 2.0, packQuantity: 500, packUnit: 'g', shelfLabel: '$2.00 / 500g (Coles)' },
  'orzo pasta': { packPriceAud: 2.8, packQuantity: 500, packUnit: 'g', shelfLabel: '$2.80 / 500g (Coles)' },
  gnocchi: { packPriceAud: 3.5, packQuantity: 500, packUnit: 'g', shelfLabel: '$3.50 / 500g (Coles)' },
  'lasagna sheets': { packPriceAud: 3.2, packQuantity: 250, packUnit: 'g', shelfLabel: '$3.20 / 250g (Coles)' },
  'pizza dough': { packPriceAud: 4.5, packQuantity: 400, packUnit: 'g', shelfLabel: '$4.50 / 400g (Coles)' },
  'chickpea flour': { packPriceAud: 4.0, packQuantity: 500, packUnit: 'g', shelfLabel: '$4.00 / 500g (Coles)' },

  // Canned & Legumes
  'crushed tomatoes': { packPriceAud: 1.6, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.60 / 400g can (Coles)' },
  'diced tomatoes': { packPriceAud: 1.5, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.50 / 400g can (Coles)' },
  'tomato paste': { packPriceAud: 2.2, packQuantity: 6, packUnit: 'tbsp', shelfLabel: '$2.20 / 170g (Coles)' },
  chickpeas: { packPriceAud: 1.3, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.30 / 400g can (Coles)' },
  'black beans': { packPriceAud: 1.4, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.40 / 400g can (Coles)' },
  'cannellini beans': { packPriceAud: 1.4, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.40 / 400g can (Coles)' },
  'kidney beans': { packPriceAud: 1.4, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.40 / 400g can (Coles)' },
  'butter beans': { packPriceAud: 1.6, packQuantity: 1, packUnit: 'can', shelfLabel: '$1.60 / 400g can (Coles)' },
  'green lentils': { packPriceAud: 3.2, packQuantity: 500, packUnit: 'g', shelfLabel: '$3.20 / 500g (Coles)' },
  'red lentils': { packPriceAud: 3.0, packQuantity: 500, packUnit: 'g', shelfLabel: '$3.00 / 500g (Coles)' },
  'black lentils': { packPriceAud: 4.0, packQuantity: 400, packUnit: 'g', shelfLabel: '$4.00 / 400g (Coles)' },
  'vegetable broth': { packPriceAud: 2.5, packQuantity: 1000, packUnit: 'ml', shelfLabel: '$2.50 / 1L carton (Coles)' },
  'coconut milk': { packPriceAud: 2.2, packQuantity: 400, packUnit: 'ml', shelfLabel: '$2.20 / 400ml can (Coles)' },
  'sun-dried tomatoes': { packPriceAud: 4.5, packQuantity: 200, packUnit: 'g', shelfLabel: '$4.50 / 200g jar (Coles)' },
  'kalamata olives': { packPriceAud: 4.0, packQuantity: 180, packUnit: 'g', shelfLabel: '$4.00 / 180g jar (Coles)' },
  'artichoke hearts': { packPriceAud: 4.5, packQuantity: 1, packUnit: 'can', shelfLabel: '$4.50 / jar (Coles)' },
  'roasted red peppers': { packPriceAud: 4.2, packQuantity: 250, packUnit: 'g', shelfLabel: '$4.20 / jar (Coles)' },
  'jackfruit': { packPriceAud: 3.5, packQuantity: 1, packUnit: 'can', shelfLabel: '$3.50 / can (Coles)' },

  // Spices, Oils & Sauces
  'olive oil': { packPriceAud: 9.0, packQuantity: 33, packUnit: 'tbsp', shelfLabel: '$9.00 / 500ml (Coles)' },
  'sesame oil': { packPriceAud: 5.5, packQuantity: 16, packUnit: 'tbsp', shelfLabel: '$5.50 / 250ml (Coles)' },
  'white miso paste': { packPriceAud: 5.5, packQuantity: 15, packUnit: 'tbsp', shelfLabel: '$5.50 / 300g (Coles)' },
  'maple syrup': { packPriceAud: 7.5, packQuantity: 16, packUnit: 'tbsp', shelfLabel: '$7.50 / 250ml (Coles)' },
  'harissa paste': { packPriceAud: 5.0, packQuantity: 10, packUnit: 'tbsp', shelfLabel: '$5.00 / 170g jar (Coles)' },
  'tamarind paste': { packPriceAud: 4.5, packQuantity: 12, packUnit: 'tbsp', shelfLabel: '$4.50 / 200g (Coles)' },
  tamari: { packPriceAud: 5.2, packQuantity: 16, packUnit: 'tbsp', shelfLabel: '$5.20 / 250ml (Coles)' },
  'soy sauce': { packPriceAud: 3.5, packQuantity: 16, packUnit: 'tbsp', shelfLabel: '$3.50 / 250ml (Coles)' },
  gochujang: { packPriceAud: 5.8, packQuantity: 12, packUnit: 'tbsp', shelfLabel: '$5.80 / 200g tub (Coles)' },
  'red curry paste': { packPriceAud: 3.8, packQuantity: 10, packUnit: 'tbsp', shelfLabel: '$3.80 / 195g jar (Coles)' },
  'green curry paste': { packPriceAud: 3.8, packQuantity: 10, packUnit: 'tbsp', shelfLabel: '$3.80 / 195g jar (Coles)' },
  'basil pesto': { packPriceAud: 4.5, packQuantity: 10, packUnit: 'tbsp', shelfLabel: '$4.50 / 190g jar (Coles)' },
  'balsamic glaze': { packPriceAud: 4.8, packQuantity: 14, packUnit: 'tbsp', shelfLabel: '$4.80 / 250ml (Coles)' },
  'rice vinegar': { packPriceAud: 3.8, packQuantity: 16, packUnit: 'tbsp', shelfLabel: '$3.80 / 250ml (Coles)' },
  'chili crisp': { packPriceAud: 5.5, packQuantity: 12, packUnit: 'tbsp', shelfLabel: '$5.50 / 210g jar (Coles)' },
  'smoked paprika': { packPriceAud: 3.0, packQuantity: 18, packUnit: 'tsp', shelfLabel: '$3.00 / jar (Coles)' },
  'ground cardamom': { packPriceAud: 3.5, packQuantity: 15, packUnit: 'tsp', shelfLabel: '$3.50 / jar (Coles)' },
  'ground cumin': { packPriceAud: 2.8, packQuantity: 18, packUnit: 'tsp', shelfLabel: '$2.80 / jar (Coles)' },
  'garam masala': { packPriceAud: 3.2, packQuantity: 18, packUnit: 'tsp', shelfLabel: '$3.20 / jar (Coles)' },
  'curry powder': { packPriceAud: 3.0, packQuantity: 18, packUnit: 'tsp', shelfLabel: '$3.00 / jar (Coles)' },
  sumac: { packPriceAud: 3.8, packQuantity: 15, packUnit: 'tsp', shelfLabel: '$3.80 / jar (Coles)' },
  zaatar: { packPriceAud: 3.8, packQuantity: 15, packUnit: 'tsp', shelfLabel: '$3.80 / jar (Coles)' },
  'turmeric': { packPriceAud: 2.8, packQuantity: 18, packUnit: 'tsp', shelfLabel: '$2.80 / jar (Coles)' },
  'nutritional yeast': { packPriceAud: 6.5, packQuantity: 12, packUnit: 'tbsp', shelfLabel: '$6.50 / 100g (Coles)' },

  // Nuts, Seeds & Pantry
  'roasted nori sheets': { packPriceAud: 3.5, packQuantity: 10, packUnit: 'sheet', shelfLabel: '$3.50 / 10pk (Coles)' },
  'sesame seeds': { packPriceAud: 3.2, packQuantity: 12, packUnit: 'tbsp', shelfLabel: '$3.20 / 100g (Coles)' },
  'chia seeds': { packPriceAud: 5.0, packQuantity: 16, packUnit: 'tbsp', shelfLabel: '$5.00 / 250g (Coles)' },
  pistachios: { packPriceAud: 7.5, packQuantity: 150, packUnit: 'g', shelfLabel: '$7.50 / 150g (Coles)' },
  'roasted peanuts': { packPriceAud: 3.8, packQuantity: 250, packUnit: 'g', shelfLabel: '$3.80 / 250g (Coles)' },
  'peanut butter': { packPriceAud: 4.5, packQuantity: 20, packUnit: 'tbsp', shelfLabel: '$4.50 / 375g (Coles)' },
  cashews: { packPriceAud: 6.5, packQuantity: 200, packUnit: 'g', shelfLabel: '$6.50 / 200g (Coles)' },
  almonds: { packPriceAud: 5.5, packQuantity: 200, packUnit: 'g', shelfLabel: '$5.50 / 200g (Coles)' },
  walnuts: { packPriceAud: 6.0, packQuantity: 200, packUnit: 'g', shelfLabel: '$6.00 / 200g (Coles)' },
  'pine nuts': { packPriceAud: 7.0, packQuantity: 75, packUnit: 'g', shelfLabel: '$7.00 / 75g (Coles)' },
  'pumpkin seeds': { packPriceAud: 4.2, packQuantity: 200, packUnit: 'g', shelfLabel: '$4.20 / 200g (Coles)' },
  tahini: { packPriceAud: 6.0, packQuantity: 18, packUnit: 'tbsp', shelfLabel: '$6.00 / 300g jar (Coles)' },
  'tortilla chips': { packPriceAud: 3.8, packQuantity: 175, packUnit: 'g', shelfLabel: '$3.80 / 175g bag (Coles)' },
  'medjool dates': { packPriceAud: 6.5, packQuantity: 12, packUnit: 'whole', shelfLabel: '$6.50 / 250g (Coles)' },
  'dark chocolate': { packPriceAud: 4.5, packQuantity: 100, packUnit: 'g', shelfLabel: '$4.50 / 100g (Coles)' },

  // Frozen
  'sweet corn': { packPriceAud: 3.0, packQuantity: 3, packUnit: 'cup', shelfLabel: '$3.00 / 500g bag (Coles)' },
  'shelled edamame': { packPriceAud: 4.5, packQuantity: 400, packUnit: 'g', shelfLabel: '$4.50 / 400g bag (Coles)' },
  'frozen peas': { packPriceAud: 2.8, packQuantity: 3, packUnit: 'cup', shelfLabel: '$2.80 / 500g bag (Coles)' },
  'frozen berries': { packPriceAud: 5.5, packQuantity: 300, packUnit: 'g', shelfLabel: '$5.50 / 300g bag (Coles)' },
};

const CATEGORY_FALLBACK_PRICE: Record<string, ColesPriceEntry> = {
  Produce: { packPriceAud: 3.0, packQuantity: 250, packUnit: 'g', shelfLabel: '~$3.00 (Coles est.)' },
  'Tofu, Tempeh & Plant Proteins': { packPriceAud: 4.5, packQuantity: 300, packUnit: 'g', shelfLabel: '~$4.50 (Coles est.)' },
  'Dairy & Eggs': { packPriceAud: 4.8, packQuantity: 250, packUnit: 'g', shelfLabel: '~$4.80 (Coles est.)' },
  'Grains, Pasta & Bakery': { packPriceAud: 3.5, packQuantity: 400, packUnit: 'g', shelfLabel: '~$3.50 (Coles est.)' },
  'Canned & Legumes': { packPriceAud: 2.0, packQuantity: 1, packUnit: 'can', shelfLabel: '~$2.00 (Coles est.)' },
  'Spices, Oils & Sauces': { packPriceAud: 4.0, packQuantity: 12, packUnit: 'tbsp', shelfLabel: '~$4.00 (Coles est.)' },
  'Nuts, Seeds & Pantry': { packPriceAud: 4.8, packQuantity: 200, packUnit: 'g', shelfLabel: '~$4.80 (Coles est.)' },
  Frozen: { packPriceAud: 4.0, packQuantity: 400, packUnit: 'g', shelfLabel: '~$4.00 (Coles est.)' },
  Other: { packPriceAud: 3.5, packQuantity: 1, packUnit: 'whole', shelfLabel: '~$3.50 (Coles est.)' },
};

export function lookupColesPrice(normalizedName: string, category = 'Other'): ColesPriceEntry {
  const key = normalizeIngredientName(normalizedName);
  if (COLES_PRICE_CATALOG[key]) {
    return COLES_PRICE_CATALOG[key];
  }
  // Fuzzy substring match against catalog keys
  for (const [catalogKey, entry] of Object.entries(COLES_PRICE_CATALOG)) {
    if (key.includes(catalogKey) || catalogKey.includes(key)) {
      return entry;
    }
  }
  return CATEGORY_FALLBACK_PRICE[category] ?? CATEGORY_FALLBACK_PRICE.Other;
}

/**
 * Computes proportional Coles AUD cost for a specific ingredient quantity.
 */
export function estimateIngredientCostAud(
  normalizedName: string,
  quantity: number,
  unit: string,
  category = 'Other'
): { proportionalAud: number; checkoutAud: number; shelfLabel: string } {
  const entry = lookupColesPrice(normalizedName, category);
  const req = toBaseQuantity(quantity, normalizeUnit(unit));
  const pack = toBaseQuantity(entry.packQuantity, normalizeUnit(entry.packUnit));

  let fractionOfPack: number;
  if (req.family === pack.family && pack.baseQuantity > 0) {
    fractionOfPack = req.baseQuantity / pack.baseQuantity;
  } else {
    // Graceful unit-family mismatch fallback (e.g. cup vs g)
    fractionOfPack = Math.min(2, Math.max(0.15, quantity / Math.max(1, entry.packQuantity)));
  }

  const proportionalAud = Math.max(0.15, Math.round(fractionOfPack * entry.packPriceAud * 100) / 100);
  // At supermarket checkout, you buy whole packs/units (e.g., 1 can or 1 bag)
  const packsNeeded = Math.max(1, Math.ceil(fractionOfPack - 0.05));
  const checkoutAud = Math.round(packsNeeded * entry.packPriceAud * 100) / 100;

  return {
    proportionalAud,
    checkoutAud,
    shelfLabel: entry.shelfLabel,
  };
}

/**
 * Estimates total Coles cost and cost-per-serving for a Recipe in AUD.
 */
export function estimateRecipeCostAud(recipe: Recipe): {
  totalAud: number;
  perServingAud: number;
} {
  let total = 0;
  for (const ing of recipe.ingredients) {
    const est = estimateIngredientCostAud(ing.name, ing.quantity, ing.unit, ing.category);
    total += est.proportionalAud;
  }
  const totalAud = Math.round(total * 100) / 100;
  const perServingAud = Math.round((totalAud / Math.max(1, recipe.baseServings)) * 100) / 100;
  return { totalAud, perServingAud };
}

/**
 * Estimates Coles checkout cost for a single GroceryItem.
 */
export function estimateGroceryItemColesAud(item: GroceryItem): {
  estimatedAud: number;
  shelfLabel: string;
} {
  const est = estimateIngredientCostAud(
    item.normalizedName,
    item.totalQuantity,
    item.unit,
    item.category
  );
  // For pantry staples use proportional; for fresh/grocery items use realistic Coles checkout pack price
  return {
    estimatedAud: item.isPantryStaple ? est.proportionalAud : est.checkoutAud,
    shelfLabel: est.shelfLabel,
  };
}

export function formatAud(amount: number): string {
  return `$${amount.toFixed(2)}`;
}
