import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  CalendarPlus,
  Clock,
  Heart,
  Repeat,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import { MealType, Recipe, SUPPORTED_CUISINES } from '../../src/types/models';
import { resolveRecipeImageSource } from '../../src/data/recipeImages';
import { estimateRecipeCostAud, formatAud } from '../../src/data/colesPrices';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/services/haptics';
import { Badge, EditorialButton, EmptyState } from '../../src/components/ui/Primitives';
import { FadeSlideIn, SpringPressable } from '../../src/components/ui/Motion';
import { AiChefSheet, ScheduleRecipeSheet } from '../../src/components/recipes/RecipeModals';

type QuickFilter =
  | 'all'
  | 'favorites'
  | 'high-protein'
  | 'under-30-min'
  | 'meal-prep-friendly'
  | 'vegan'
  | 'gluten-free';

const MEAL_TYPE_FILTERS: Array<{ id: 'all' | MealType; label: string }> = [
  { id: 'all', label: 'All Meals' },
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
];

const QUICK_FILTERS: Array<{ id: QuickFilter; label: string }> = [
  { id: 'all', label: 'All Styles' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'high-protein', label: 'High-Protein' },
  { id: 'under-30-min', label: 'Under 30m' },
  { id: 'meal-prep-friendly', label: 'Batch Prep' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'gluten-free', label: 'Gluten-Free' },
];

export default function RecipesScreen() {
  const router = useRouter();
  const recipes = useVegeprepStore((s) => s.recipes);
  const favoriteRecipeIds = useVegeprepStore((s) => s.favoriteRecipeIds);
  const preferenceStats = useVegeprepStore((s) => s.preferenceStats);
  const userPreferences = useVegeprepStore((s) => s.userPreferences);
  const weeklyPlan = useVegeprepStore((s) => s.weeklyPlan);
  const toggleFavoriteRecipe = useVegeprepStore((s) => s.toggleFavoriteRecipe);
  const saveAiRecipe = useVegeprepStore((s) => s.saveAiRecipe);
  const assignRecipeToSlot = useVegeprepStore((s) => s.assignRecipeToSlot);

  const [query, setQuery] = useState('');
  const [mealTypeFilter, setMealTypeFilter] = useState<'all' | MealType>('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [selectedCuisine, setSelectedCuisine] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(24);
  const [aiChefOpen, setAiChefOpen] = useState(false);
  const [recipeToSchedule, setRecipeToSchedule] = useState<Recipe | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const showBanner = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => setBannerMsg((c) => (c === msg ? null : c)), 2800);
  };

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (mealTypeFilter !== 'all' && !r.mealTypes.includes(mealTypeFilter)) return false;
      if (quickFilter === 'favorites' && !favoriteRecipeIds.includes(r.id)) return false;
      if (
        quickFilter !== 'all' &&
        quickFilter !== 'favorites' &&
        !r.tags.includes(quickFilter)
      ) {
        return false;
      }
      if (selectedCuisine && r.cuisine !== selectedCuisine) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.includes(q) || i.displayName.toLowerCase().includes(q))
      );
    });
  }, [recipes, favoriteRecipeIds, mealTypeFilter, quickFilter, selectedCuisine, query]);

  const displayedRecipes = useMemo(
    () => filteredRecipes.slice(0, visibleLimit),
    [filteredRecipes, visibleLimit]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>
              {recipes.length} STRICTLY VEGETARIAN RECIPES
            </Text>
            <Text style={styles.pageTitle}>Recipes</Text>
          </View>
          <EditorialButton
            label="AI Chef"
            variant="primary"
            compact
            icon={<Sparkles size={14} color={colors.surface} />}
            onPress={() => {
              triggerSelectionHaptic();
              setAiChefOpen(true);
            }}
          />
        </View>

        {/* Search Input */}
        <View style={styles.searchBox}>
          <Search size={17} color={colors.mutedText} />
          <TextInput
            value={query}
            onChangeText={(val) => {
              setQuery(val);
              setVisibleLimit(24);
            }}
            placeholder="Search tofu, lentils, Thai, halloumi, soup..."
            placeholderTextColor={colors.mutedText}
            style={styles.searchInput}
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} accessibilityLabel="Clear search">
              <X size={16} color={colors.mutedText} />
            </Pressable>
          ) : null}
        </View>

        {/* Meal Type Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {MEAL_TYPE_FILTERS.map((m) => {
            const active = mealTypeFilter === m.id;
            return (
              <Pressable
                key={m.id}
                onPress={() => {
                  triggerSelectionHaptic();
                  setMealTypeFilter(m.id);
                  setVisibleLimit(24);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Quick Dietary Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {QUICK_FILTERS.map((f) => {
            const active = quickFilter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => {
                  triggerSelectionHaptic();
                  setQuickFilter(f.id);
                }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Global Cuisine Filter Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <Pressable
            onPress={() => {
              triggerSelectionHaptic();
              setSelectedCuisine(null);
            }}
            style={[styles.cuisineChip, !selectedCuisine && styles.cuisineChipActive]}
          >
            <Text style={[styles.cuisineChipText, !selectedCuisine && styles.cuisineChipTextActive]}>
              All Cuisines ({recipes.length})
            </Text>
          </Pressable>
          {SUPPORTED_CUISINES.map((cuisine) => {
            const active = selectedCuisine === cuisine;
            return (
              <Pressable
                key={cuisine}
                onPress={() => {
                  triggerSelectionHaptic();
                  setSelectedCuisine(active ? null : cuisine);
                }}
                style={[styles.cuisineChip, active && styles.cuisineChipActive]}
              >
                <Text style={[styles.cuisineChipText, active && styles.cuisineChipTextActive]}>
                  {cuisine}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {bannerMsg ? (
          <View style={styles.banner}>
            <Sparkles size={14} color={colors.sage} />
            <Text style={styles.bannerText}>{bannerMsg}</Text>
          </View>
        ) : null}

        {/* Recipe Cards */}
        {filteredRecipes.length === 0 ? (
          <EmptyState
            icon={<Search size={22} color={colors.sage} />}
            title="No matching dishes yet"
            subtitle="Try clearing a filter or let our AI Vegetarian Chef craft a brand-new recipe for your craving."
            action={
              <EditorialButton
                label="Generate with AI Chef"
                icon={<Sparkles size={15} color={colors.surface} />}
                onPress={() => setAiChefOpen(true)}
              />
            }
          />
        ) : (
          <View style={{ gap: spacing.lg }}>
            {displayedRecipes.map((recipe, idx) => {
              const isFav = favoriteRecipeIds.includes(recipe.id);
              const stat = preferenceStats[recipe.id];
              const totalTime = recipe.prepTimeMinutes + recipe.cookTimeMinutes;
              const colesEst = estimateRecipeCostAud(recipe);

              return (
                <FadeSlideIn key={recipe.id} delay={Math.min(280, (idx % 6) * 45)} distance={12}>
                  <SpringPressable
                    onPress={() => router.push(`/recipe/${recipe.id}`)}
                    scaleTo={0.985}
                    style={styles.card}
                  >
                  <View style={styles.photoWrap}>
                    <Image
                      source={resolveRecipeImageSource(recipe.imageUrl)}
                      style={styles.cardPhoto}
                    />
                    <View style={styles.photoTopOverlay}>
                      <View style={styles.cuisinePill}>
                        <Text style={styles.cuisinePillText}>
                          {recipe.cuisine} · ~{formatAud(colesEst.perServingAud)}/serv
                        </Text>
                      </View>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          triggerLightHaptic();
                          toggleFavoriteRecipe(recipe.id);
                        }}
                        style={styles.heartBtn}
                        accessibilityLabel={isFav ? 'Remove favorite' : 'Add favorite'}
                      >
                        <Heart
                          size={18}
                          color={isFav ? colors.terracotta : colors.ink}
                          fill={isFav ? colors.terracotta : 'transparent'}
                        />
                      </Pressable>
                    </View>
                    {recipe.source !== 'curated' ? (
                      <View style={styles.aiTagOverlay}>
                        <Badge
                          label={recipe.source === 'ai-fridge' ? 'Fridge Discovery' : 'AI Chef'}
                          tone="plum"
                          icon={<Sparkles size={10} color={colors.plumText} />}
                        />
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {recipe.title}
                      </Text>
                      {stat && stat.averageRating > 0 ? (
                        <View style={styles.ratingPill}>
                          <Star size={12} color={colors.terracotta} fill={colors.terracotta} />
                          <Text style={styles.ratingText}>{stat.averageRating.toFixed(1)}</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.cardDesc} numberOfLines={2}>
                      {recipe.description}
                    </Text>

                    <View style={styles.badgeRow}>
                      <Badge
                        label={`${recipe.nutritionPerServing.proteinGrams}g protein`}
                        tone="emerald"
                      />
                      <Badge
                        label={`${totalTime} min`}
                        tone={totalTime <= 30 ? 'amber' : 'stone'}
                        icon={
                          <Clock
                            size={10}
                            color={totalTime <= 30 ? colors.amberText : colors.mutedText}
                          />
                        }
                      />
                      {recipe.leftoverFriendlyScore >= 4 ? (
                        <Badge
                          label={`Reheats ${recipe.leftoverFriendlyScore}/5`}
                          tone="terracotta"
                          icon={<Repeat size={10} color={colors.terracottaDark} />}
                        />
                      ) : null}
                    </View>

                    <View style={styles.cardFooter}>
                      <Text style={styles.kcalText}>
                        {recipe.nutritionPerServing.calories} kcal · Coles ~{formatAud(colesEst.perServingAud)}/serv
                      </Text>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          triggerSelectionHaptic();
                          setRecipeToSchedule(recipe);
                        }}
                        style={styles.scheduleBtn}
                      >
                        <CalendarPlus size={14} color={colors.sage} />
                        <Text style={styles.scheduleBtnText}>Add to Plan</Text>
                      </Pressable>
                    </View>
                  </View>
                  </SpringPressable>
                </FadeSlideIn>
              );
            })}

            {filteredRecipes.length > displayedRecipes.length ? (
              <EditorialButton
                label={`Show More Recipes (${filteredRecipes.length - displayedRecipes.length} more)`}
                variant="secondary"
                onPress={() => {
                  triggerSelectionHaptic();
                  setVisibleLimit((prev) => prev + 24);
                }}
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      <AiChefSheet
        visible={aiChefOpen}
        preferences={userPreferences}
        onClose={() => setAiChefOpen(false)}
        onRecipeGenerated={(newRecipe) => {
          const saved = saveAiRecipe(newRecipe);
          showBanner(`Added "${saved.title}" to your vegetarian library`);
          router.push(`/recipe/${saved.id}`);
        }}
      />

      <ScheduleRecipeSheet
        visible={Boolean(recipeToSchedule)}
        recipe={recipeToSchedule}
        plan={weeklyPlan}
        onClose={() => setRecipeToSchedule(null)}
        onSelectSlot={(slotId) => {
          if (!recipeToSchedule) return;
          assignRecipeToSlot(slotId, recipeToSchedule.id);
          triggerSuccessHaptic();
          showBanner(`Scheduled "${recipeToSchedule.title}" · Groceries updated`);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 42,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    letterSpacing: 1.1,
    color: colors.sage,
  },
  pageTitle: {
    fontFamily: fonts.editorial,
    fontSize: 28,
    color: colors.ink,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14.5,
    color: colors.ink,
  },
  chipRow: {
    gap: 8,
    paddingRight: spacing.lg,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  filterChipActive: {
    backgroundColor: colors.sage,
    borderColor: colors.sage,
  },
  filterChipText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    color: colors.inkSecondary,
  },
  filterChipTextActive: {
    color: colors.surface,
  },
  cuisineChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cuisineChipActive: {
    backgroundColor: colors.terracottaTint,
    borderColor: colors.terracotta,
  },
  cuisineChipText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.mutedText,
  },
  cuisineChipTextActive: {
    fontFamily: fonts.sansSemi,
    color: colors.terracottaDark,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.sageTint,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bannerText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    color: colors.sageDark,
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  photoWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 4 / 2.6,
    backgroundColor: colors.stone,
  },
  cardPhoto: {
    width: '100%',
    height: '100%',
  },
  photoTopOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cuisinePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  cuisinePillText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: colors.ink,
  },
  heartBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTagOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 12,
  },
  cardBody: {
    padding: spacing.lg,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontFamily: fonts.editorial,
    fontSize: 19,
    lineHeight: 24,
    color: colors.ink,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.terracottaTint,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  ratingText: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.terracottaDark,
  },
  cardDesc: {
    fontFamily: fonts.sans,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.inkSecondary,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  kcalText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.mutedText,
  },
  scheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.sageTint,
  },
  scheduleBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.sage,
  },
});
