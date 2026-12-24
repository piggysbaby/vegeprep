import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  Clock,
  DollarSign,
  Heart,
  Minus,
  Plus,
  Refrigerator,
  Repeat,
  Star,
} from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import { resolveRecipeImageSource } from '../../src/data/recipeImages';
import {
  estimateIngredientCostAud,
  estimateRecipeCostAud,
  formatAud,
} from '../../src/data/colesPrices';
import { formatQuantity } from '../../src/domain/unitNormalizer';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from '../../src/services/haptics';
import { Badge, EditorialButton } from '../../src/components/ui/Primitives';
import { FadeSlideIn, PopPulse } from '../../src/components/ui/Motion';
import { ScheduleRecipeSheet } from '../../src/components/recipes/RecipeModals';
import { RecipeQaSection } from '../../src/components/recipes/RecipeQaSection';
import { GeminiSetupModal } from '../../src/components/ai/GeminiSetupModal';

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const recipes = useVegeprepStore((s) => s.recipes);
  const favoriteRecipeIds = useVegeprepStore((s) => s.favoriteRecipeIds);
  const preferenceStats = useVegeprepStore((s) => s.preferenceStats);
  const userPreferences = useVegeprepStore((s) => s.userPreferences);
  const weeklyPlan = useVegeprepStore((s) => s.weeklyPlan);
  const toggleFavoriteRecipe = useVegeprepStore((s) => s.toggleFavoriteRecipe);
  const assignRecipeToSlot = useVegeprepStore((s) => s.assignRecipeToSlot);

  const recipe = useMemo(() => recipes.find((r) => r.id === id), [recipes, id]);
  const [servings, setServings] = useState(recipe?.baseServings ?? 2);
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [apiSetupOpen, setApiSetupOpen] = useState(false);
  const [scheduledToast, setScheduledToast] = useState<string | null>(null);

  if (!recipe) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.notFound}>
          <Text style={styles.notFoundTitle}>Recipe not found</Text>
          <EditorialButton label="Go Back" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const isFav = favoriteRecipeIds.includes(recipe.id);
  const stat = preferenceStats[recipe.id];
  const scale = servings / Math.max(1, recipe.baseServings);
  const totalTime = recipe.prepTimeMinutes + recipe.cookTimeMinutes;
  const colesCost = estimateRecipeCostAud(recipe);
  const scaledTotalAud = colesCost.perServingAud * servings;
  const doneStepsCount = Object.values(completedSteps).filter(Boolean).length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 112 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-bleed Editorial Dish Photograph */}
        <View style={styles.heroWrap}>
          <Image
            source={resolveRecipeImageSource(recipe.imageUrl)}
            style={styles.heroPhoto}
          />
          <SafeAreaView style={styles.heroOverlay} edges={['top']}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={styles.circleBtn}
              accessibilityLabel="Back"
            >
              <ArrowLeft size={20} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                toggleFavoriteRecipe(recipe.id);
              }}
              style={styles.circleBtn}
              accessibilityLabel={isFav ? 'Remove favorite' : 'Favorite recipe'}
            >
              <Heart
                size={20}
                color={isFav ? colors.terracotta : colors.ink}
                fill={isFav ? colors.terracotta : 'transparent'}
              />
            </Pressable>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          <FadeSlideIn delay={30} distance={14}>
            {/* Cuisine, Tags & Rating */}
            <View style={styles.badgeWrap}>
              <Badge label={recipe.cuisine} tone="sage" />
              <Badge label="100% Vegetarian" tone="emerald" />
              {recipe.tags.includes('vegan') ? <Badge label="Vegan" tone="emerald" /> : null}
              {recipe.tags.includes('gluten-free') ? <Badge label="Gluten-Free" tone="amber" /> : null}
              {stat && stat.averageRating > 0 ? (
                <Badge
                  label={`${stat.averageRating.toFixed(1)} (${stat.ratings.length})`}
                  tone="terracotta"
                  icon={<Star size={11} color={colors.terracottaDark} fill={colors.terracottaDark} />}
                />
              ) : null}
            </View>

            <Text style={styles.title}>{recipe.title}</Text>
            <Text style={styles.description}>{recipe.description}</Text>

            {scheduledToast ? (
              <View style={styles.toast}>
                <Check size={15} color={colors.sage} />
                <Text style={styles.toastText}>{scheduledToast}</Text>
              </View>
            ) : null}
          </FadeSlideIn>

          {/* Time, Coles AUD Cost & Leftover Score Strip */}
          <FadeSlideIn delay={90} distance={14}>
            <View style={styles.quickMetaRow}>
              <View style={styles.quickMetaCell}>
                <Clock size={16} color={colors.sage} />
                <Text style={styles.quickMetaVal}>{totalTime} min</Text>
                <Text style={styles.quickMetaSub}>
                  {recipe.prepTimeMinutes}m prep · {recipe.cookTimeMinutes}m cook
                </Text>
              </View>
              <View style={styles.quickMetaDivider} />
              <View style={styles.quickMetaCell}>
                <DollarSign size={16} color={colors.emeraldText} />
                <Text style={styles.quickMetaVal}>
                  ~{formatAud(colesCost.perServingAud)}/serv
                </Text>
                <Text style={styles.quickMetaSub}>
                  Coles est. {formatAud(scaledTotalAud)} ({servings}s)
                </Text>
              </View>
              <View style={styles.quickMetaDivider} />
              <View style={styles.quickMetaCell}>
                <Repeat size={16} color={colors.terracotta} />
                <Text style={styles.quickMetaVal}>
                  Reheat {recipe.leftoverFriendlyScore}/5
                </Text>
                <Text style={styles.quickMetaSub}>Keeps {recipe.maxLeftoverDays}d chilled</Text>
              </View>
            </View>
          </FadeSlideIn>

          {/* Nutrition Per Serving */}
          <FadeSlideIn delay={150} distance={14}>
            <View style={styles.nutritionCard}>
              <NutriCell label="Calories" value={`${recipe.nutritionPerServing.calories}`} />
              <NutriCell label="Protein" value={`${recipe.nutritionPerServing.proteinGrams}g`} highlight />
              <NutriCell label="Carbs" value={`${recipe.nutritionPerServing.carbsGrams}g`} />
              <NutriCell label="Fat" value={`${recipe.nutritionPerServing.fatGrams}g`} />
              <NutriCell label="Fiber" value={`${recipe.nutritionPerServing.fiberGrams}g`} />
            </View>
          </FadeSlideIn>

          {/* Ask AI Chef About This Recipe */}
          <FadeSlideIn delay={210} distance={14}>
            <RecipeQaSection
              recipe={recipe}
              scaledServings={servings}
              preferences={userPreferences}
              onOpenApiSetup={() => setApiSetupOpen(true)}
            />
          </FadeSlideIn>

          {/* Ingredients with Interactive Serving Scaler & Coles Price */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Ingredients</Text>
                <Text style={styles.methodHint}>Est. Coles AU prices shown per amount</Text>
              </View>
              <View style={styles.scaler}>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setServings((s) => Math.max(1, s - 1));
                  }}
                  style={styles.scalerBtn}
                >
                  <Minus size={14} color={colors.ink} />
                </Pressable>
                <Text style={styles.scalerText}>{servings} serv</Text>
                <Pressable
                  onPress={() => {
                    triggerSelectionHaptic();
                    setServings((s) => Math.min(8, s + 1));
                  }}
                  style={styles.scalerBtn}
                >
                  <Plus size={14} color={colors.ink} />
                </Pressable>
              </View>
            </View>

            <View style={{ gap: 10 }}>
              {recipe.ingredients.map((ing) => {
                const scaledQty = ing.quantity * scale;
                const priceEst = estimateIngredientCostAud(
                  ing.name,
                  scaledQty,
                  ing.unit,
                  ing.category
                );
                return (
                  <View key={ing.id} style={styles.ingRow}>
                    <View style={styles.ingBullet} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ingName}>{ing.displayName}</Text>
                      <Text style={styles.ingColesHint}>{priceEst.shelfLabel}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.ingQty}>{formatQuantity(scaledQty, ing.unit)}</Text>
                      <Text style={styles.ingPrice}>~{formatAud(priceEst.proportionalAud)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Interactive Step-by-Step Cooking Instructions */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Cooking Steps</Text>
              <Text style={styles.methodHint}>
                {doneStepsCount}/{recipe.instructions.length} done · Tap to tick
              </Text>
            </View>

            <View style={{ gap: 12 }}>
              {recipe.instructions.map((step, idx) => {
                const done = Boolean(completedSteps[idx]);
                return (
                  <Pressable
                    key={idx}
                    onPress={() => {
                      triggerLightHaptic();
                      setCompletedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
                    }}
                    style={[styles.stepCard, done && styles.stepCardDone]}
                  >
                    <PopPulse triggerKey={done}>
                      <View style={[styles.stepNumCircle, done && styles.stepNumCircleDone]}>
                        {done ? (
                          <Check size={13} color={colors.surface} strokeWidth={3} />
                        ) : (
                          <Text style={styles.stepNumText}>{idx + 1}</Text>
                        )}
                      </View>
                    </PopPulse>
                    <Text style={[styles.stepText, done && styles.stepTextDone]}>{step}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Leftover Storage & Reheating Tip */}
          {recipe.storageTips ? (
            <View style={styles.storageCard}>
              <View style={styles.storageHeader}>
                <Refrigerator size={17} color={colors.terracottaDark} />
                <Text style={styles.storageTitle}>Batch-Prep & Leftover Tip</Text>
              </View>
              <Text style={styles.storageText}>{recipe.storageTips}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky Bottom Schedule CTA */}
      <View style={styles.stickyBar}>
        <EditorialButton
          label={`Add to Weekly Plan (~${formatAud(colesCost.perServingAud)}/serv)`}
          variant="primary"
          icon={<CalendarPlus size={17} color={colors.surface} />}
          onPress={() => {
            triggerSelectionHaptic();
            setScheduleOpen(true);
          }}
        />
      </View>

      <ScheduleRecipeSheet
        visible={scheduleOpen}
        recipe={recipe}
        plan={weeklyPlan}
        onClose={() => setScheduleOpen(false)}
        onSelectSlot={(slotId) => {
          assignRecipeToSlot(slotId, recipe.id);
          triggerSuccessHaptic();
          setScheduledToast('Added to your weekly menu · Coles grocery list updated!');
        }}
      />

      <GeminiSetupModal visible={apiSetupOpen} onClose={() => setApiSetupOpen(false)} />
    </SafeAreaView>
  );
}

function NutriCell({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.nutriCell}>
      <Text style={[styles.nutriVal, highlight && { color: colors.sage }]}>{value}</Text>
      <Text style={styles.nutriLabel}>{label}</Text>
    </View>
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
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  notFoundTitle: {
    fontFamily: fonts.editorial,
    fontSize: 22,
    color: colors.ink,
  },
  heroWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: colors.stone,
  },
  heroPhoto: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  badgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  title: {
    fontFamily: fonts.editorial,
    fontSize: 27,
    lineHeight: 33,
    color: colors.ink,
  },
  description: {
    fontFamily: fonts.sans,
    fontSize: 14.5,
    lineHeight: 22,
    color: colors.inkSecondary,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.sageTint,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    color: colors.sageDark,
  },
  quickMetaRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 4,
    ...shadows.card,
  },
  quickMetaCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  quickMetaVal: {
    fontFamily: fonts.sansBold,
    fontSize: 13.5,
    color: colors.ink,
    textAlign: 'center',
  },
  quickMetaSub: {
    fontFamily: fonts.sans,
    fontSize: 10.5,
    color: colors.mutedText,
    textAlign: 'center',
  },
  quickMetaDivider: {
    width: 1,
    backgroundColor: colors.border,
  },
  nutritionCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  nutriCell: {
    flex: 1,
    alignItems: 'center',
  },
  nutriVal: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.ink,
  },
  nutriLabel: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: colors.mutedText,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: fonts.editorialSemi,
    fontSize: 20,
    color: colors.ink,
  },
  methodHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: colors.mutedText,
  },
  scaler: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceWarm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  scalerBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scalerText: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.ink,
  },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  ingBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.sage,
  },
  ingName: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: colors.ink,
  },
  ingColesHint: {
    fontFamily: fonts.sans,
    fontSize: 11,
    color: colors.mutedText,
  },
  ingQty: {
    fontFamily: fonts.sansBold,
    fontSize: 13.5,
    color: colors.sage,
  },
  ingPrice: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    color: colors.emeraldText,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepCardDone: {
    backgroundColor: colors.sageTint,
    borderColor: colors.sageSoft,
  },
  stepNumCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumCircleDone: {
    backgroundColor: colors.sage,
  },
  stepNumText: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.sage,
  },
  stepText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 21,
    color: colors.ink,
  },
  stepTextDone: {
    color: colors.mutedText,
    textDecorationLine: 'line-through',
  },
  storageCard: {
    backgroundColor: colors.terracottaTint,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.terracottaBorder,
    padding: spacing.lg,
    gap: 6,
  },
  storageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  storageTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: colors.terracottaDark,
  },
  storageText: {
    fontFamily: fonts.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
});
