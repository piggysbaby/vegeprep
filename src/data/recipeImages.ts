import { ImageSourcePropType } from 'react-native';

export const RECIPE_IMAGE_REGISTRY: Record<string, ImageSourcePropType> = {
  shakshuka_feta: require('../../assets/recipes/shakshuka_feta.jpg'),
  miso_avocado_bowl: require('../../assets/recipes/miso_avocado_bowl.jpg'),
  cardamom_chia_oats: require('../../assets/recipes/cardamom_chia_oats.jpg'),
  chickpea_breakfast_burrito: require('../../assets/recipes/chickpea_breakfast_burrito.jpg'),
  harissa_chickpea_bowl: require('../../assets/recipes/harissa_chickpea_bowl.jpg'),
  tofu_pad_thai: require('../../assets/recipes/tofu_pad_thai.jpg'),
  palak_paneer: require('../../assets/recipes/palak_paneer.jpg'),
  sweet_potato_tacos: require('../../assets/recipes/sweet_potato_tacos.jpg'),
  miso_shiitake_ramen: require('../../assets/recipes/miso_shiitake_ramen.jpg'),
  mujadara_lentils: require('../../assets/recipes/mujadara_lentils.jpg'),
  tuscan_bean_rigatoni: require('../../assets/recipes/tuscan_bean_rigatoni.jpg'),
  gochujang_tofu_bibimbap: require('../../assets/recipes/gochujang_tofu_bibimbap.jpg'),
  green_goddess_bowl: require('../../assets/recipes/green_goddess_bowl.jpg'),
  red_lentil_soup: require('../../assets/recipes/red_lentil_soup.jpg'),
  butternut_squash_soup: require('../../assets/recipes/butternut_squash_soup.jpg'),
  roasted_sheetpan: require('../../assets/recipes/roasted_sheetpan.jpg'),
  paneer_tikka_sheetpan: require('../../assets/recipes/paneer_tikka_sheetpan.jpg'),
  chana_masala: require('../../assets/recipes/chana_masala.jpg'),
  hummus_pita: require('../../assets/recipes/hummus_pita.jpg'),
  guacamole_chips: require('../../assets/recipes/guacamole_chips.jpg'),
};

const CUISINE_FALLBACK_SLUGS: Record<string, string> = {
  mediterranean: 'harissa_chickpea_bowl',
  mexican: 'sweet_potato_tacos',
  thai: 'tofu_pad_thai',
  indian: 'palak_paneer',
  japanese: 'miso_shiitake_ramen',
  'middle eastern': 'mujadara_lentils',
  italian: 'tuscan_bean_rigatoni',
  korean: 'gochujang_tofu_bibimbap',
  'modern bowls': 'green_goddess_bowl',
  soups: 'red_lentil_soup',
  'sheet-pan dinners': 'roasted_sheetpan',
};

export function getCuisineFallbackImageUrl(cuisine: string): string {
  const slug = CUISINE_FALLBACK_SLUGS[cuisine.trim().toLowerCase()] ?? 'harissa_chickpea_bowl';
  return `local://recipes/${slug}`;
}

export function resolveRecipeImageSource(imageUrl: string): ImageSourcePropType {
  if (imageUrl.startsWith('local://recipes/')) {
    const slug = imageUrl.replace('local://recipes/', '').trim();
    if (RECIPE_IMAGE_REGISTRY[slug]) {
      return RECIPE_IMAGE_REGISTRY[slug];
    }
  }
  if (
    imageUrl.startsWith('data:image/') ||
    imageUrl.startsWith('http://') ||
    imageUrl.startsWith('https://') ||
    imageUrl.startsWith('file://')
  ) {
    return { uri: imageUrl };
  }
  return RECIPE_IMAGE_REGISTRY.harissa_chickpea_bowl;
}
