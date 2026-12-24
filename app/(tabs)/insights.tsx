import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Award,
  Clock,
  Cloud,
  DollarSign,
  KeyRound,
  Leaf,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  UtensilsCrossed,
} from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import { COMMON_ALLERGENS, Recipe } from '../../src/types/models';
import { estimateGroceryItemColesAud, formatAud } from '../../src/data/colesPrices';
import { countActiveLeftoverMeals } from '../../src/domain/leftoverEngine';
import { isLiveGeminiConfigured } from '../../src/services/geminiService';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/services/haptics';
import { Badge, EditorialButton } from '../../src/components/ui/Primitives';
import { FadeSlideIn } from '../../src/components/ui/Motion';
import { GeminiSetupModal } from '../../src/components/ai/GeminiSetupModal';

export default function InsightsScreen() {
  const router = useRouter();
  const weeklyPlan = useVegeprepStore((s) => s.weeklyPlan);
  const recipes = useVegeprepStore((s) => s.recipes);
  const groceryItems = useVegeprepStore((s) => s.groceryItems);
  const preferenceStats = useVegeprepStore((s) => s.preferenceStats);
  const feedbackLog = useVegeprepStore((s) => s.feedbackLog);
  const userPreferences = useVegeprepStore((s) => s.userPreferences);
  const geminiApiKey = useVegeprepStore((s) => s.geminiApiKey);
  const syncProvider = useVegeprepStore((s) => s.syncProvider);
  const updatePreferences = useVegeprepStore((s) => s.updatePreferences);
  const regenerateWeeklyPlan = useVegeprepStore((s) => s.regenerateWeeklyPlan);

  const [apiSetupOpen, setApiSetupOpen] = useState(false);
  const liveAiReady = Boolean(geminiApiKey) || isLiveGeminiConfigured();

  const estWeeklyColesAud = useMemo(() => {
    return groceryItems.reduce((sum, item) => {
      if (item.alreadyHaveInPantry) return sum;
      return sum + estimateGroceryItemColesAud(item).estimatedAud;
    }, 0);
  }, [groceryItems]);

  const recipeMap = useMemo(() => new Map<string, Recipe>(recipes.map((r) => [r.id, r])), [recipes]);

  // Weekly nutrition & prep efficiency summary
  const summary = useMemo(() => {
    let totalCalories = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFat = 0;
    let totalFiber = 0;
    let openDays = 0;
    let activeMeals = 0;
    let activeCookSessions = 0;
    let minutesSaved = 0;

    for (const day of weeklyPlan.days) {
      const plannedSlots = day.slots.filter((s) => s.status === 'planned' && s.recipeId);
      if (!day.isDayClosed && plannedSlots.length > 0) openDays++;
      for (const slot of plannedSlots) {
        const r = slot.recipeId ? recipeMap.get(slot.recipeId) : undefined;
        if (!r) continue;
        activeMeals++;
        totalCalories += r.nutritionPerServing.calories;
        totalProtein += r.nutritionPerServing.proteinGrams;
        totalCarbs += r.nutritionPerServing.carbsGrams;
        totalFat += r.nutritionPerServing.fatGrams;
        totalFiber += r.nutritionPerServing.fiberGrams;

        if (slot.isLeftover) {
          minutesSaved += r.prepTimeMinutes + r.cookTimeMinutes;
        } else {
          activeCookSessions++;
        }
      }
    }

    const divisor = Math.max(1, openDays);
    const avgCalories = Math.round(totalCalories / divisor);
    const avgProtein = Math.round(totalProtein / divisor);
    const avgCarbs = Math.round(totalCarbs / divisor);
    const avgFat = Math.round(totalFat / divisor);
    const avgFiber = Math.round(totalFiber / divisor);

    const macroTotalGrams = Math.max(1, avgProtein + avgCarbs + avgFat);
    return {
      openDays,
      activeMeals,
      activeCookSessions,
      leftoverMeals: countActiveLeftoverMeals(weeklyPlan),
      hoursSaved: Math.round((minutesSaved / 60) * 10) / 10,
      avgCalories,
      avgProtein,
      avgCarbs,
      avgFat,
      avgFiber,
      proteinPct: Math.round((avgProtein / macroTotalGrams) * 100),
      carbsPct: Math.round((avgCarbs / macroTotalGrams) * 100),
      fatPct: Math.round((avgFat / macroTotalGrams) * 100),
    };
  }, [weeklyPlan, recipeMap]);

  const topRatedRecipes = useMemo(() => {
    return Object.values(preferenceStats)
      .filter((s) => s.ratings.length > 0)
      .sort((a, b) => b.averageRating - a.averageRating || b.timesCooked - a.timesCooked)
      .slice(0, 5)
      .map((stat) => ({
        stat,
        recipe: recipeMap.get(stat.recipeId),
      }))
      .filter((item): item is { stat: typeof item.stat; recipe: Recipe } => Boolean(item.recipe));
  }, [preferenceStats, recipeMap]);

  const toggleAllergen = (allergen: string) => {
    triggerSelectionHaptic();
    const exists = userPreferences.excludedAllergens.includes(allergen);
    const next = exists
      ? userPreferences.excludedAllergens.filter((a) => a !== allergen)
      : [...userPreferences.excludedAllergens, allergen];
    updatePreferences({ excludedAllergens: next });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <FadeSlideIn delay={20} distance={10}>
          <View style={[styles.headerBlock, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
            <Image
              source={require('../../assets/icon.png')}
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                borderWidth: 1.5,
                borderColor: colors.sageSoft,
              }}
              accessibilityLabel="vegeprep profile icon"
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>NUTRITION, PREP & PREFERENCES</Text>
              <Text style={styles.pageTitle}>Kitchen Insights</Text>
            </View>
          </View>
        </FadeSlideIn>

        {/* Weekly Nutrition Card */}
        <FadeSlideIn delay={80} distance={14}>
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle}>Daily Nutrition Average</Text>
              <Badge label={`${summary.openDays} active days`} tone="sage" />
            </View>
            <Text style={styles.cardSub}>
              Balanced across {summary.activeMeals} planned vegetarian meals (skipped days excluded)
            </Text>

            <View style={styles.macroGrid}>
              <MacroTile label="Energy" value={`${summary.avgCalories}`} unit="kcal" accent={colors.ink} />
              <MacroTile label="Protein" value={`${summary.avgProtein}g`} unit="plant + dairy" accent={colors.sage} />
              <MacroTile label="Fiber" value={`${summary.avgFiber}g`} unit="gut-healthy" accent={colors.terracotta} />
            </View>

            {/* Visual Macro Proportion Bar */}
            <View style={styles.macroBarWrap}>
              <View style={styles.macroBarTrack}>
                <View style={[styles.macroSeg, { flex: Math.max(1, summary.proteinPct), backgroundColor: colors.sage }]} />
                <View style={[styles.macroSeg, { flex: Math.max(1, summary.carbsPct), backgroundColor: '#D9A05B' }]} />
                <View style={[styles.macroSeg, { flex: Math.max(1, summary.fatPct), backgroundColor: colors.terracotta }]} />
              </View>
              <View style={styles.macroLegendRow}>
                <LegendDot color={colors.sage} label={`Protein ${summary.avgProtein}g`} />
                <LegendDot color="#D9A05B" label={`Carbs ${summary.avgCarbs}g`} />
                <LegendDot color={colors.terracotta} label={`Fat ${summary.avgFat}g`} />
              </View>
            </View>
          </View>
        </FadeSlideIn>

        {/* Batch Cooking Efficiency Card */}
        <View style={[styles.card, styles.prepCard]}>
          <View style={styles.prepRow}>
            <View style={styles.prepIconCircle}>
              <Clock size={22} color={colors.terracottaDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.prepTitle}>
                ~{summary.hoursSaved} hrs saved with batch prep
              </Text>
              <Text style={styles.prepSub}>
                Cooking {summary.activeCookSessions} times produces {summary.activeMeals} meals via{' '}
                {summary.leftoverMeals} linked leftover slots.
              </Text>
            </View>
          </View>
        </View>

        {/* Coles Weekly Budget Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Coles Weekly Estimate</Text>
            <Badge
              label="AUD · Coles AU"
              tone="emerald"
              icon={<DollarSign size={11} color={colors.emeraldText} />}
            />
          </View>
          <View style={styles.macroGrid}>
            <MacroTile
              label="Weekly Shop"
              value={formatAud(estWeeklyColesAud)}
              unit="est. checkout"
              accent={colors.emeraldText}
            />
            <MacroTile
              label="Per Meal"
              value={formatAud(estWeeklyColesAud / Math.max(1, summary.activeMeals))}
              unit={`${summary.activeMeals} meals`}
              accent={colors.ink}
            />
          </View>
        </View>

        {/* Gemini AI & Nano Banana Setup Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Gemini AI & Nano Banana</Text>
            <Badge
              label={liveAiReady ? 'Connected' : 'Setup Needed'}
              tone={liveAiReady ? 'emerald' : 'terracotta'}
              icon={<Sparkles size={11} color={liveAiReady ? colors.emeraldText : colors.terracottaDark} />}
            />
          </View>
          <Text style={styles.cardSub}>
            {liveAiReady
              ? 'Live Fridge Photo Vision, Nano Banana dish photography & Recipe Q&A are active.'
              : 'Add your free Google AI Studio key to unlock live fridge scanning, Nano Banana dish photos, and live Recipe Q&A.'}
          </Text>
          <EditorialButton
            label={liveAiReady ? 'Manage Gemini API Key' : 'Connect Gemini API Key'}
            variant={liveAiReady ? 'secondary' : 'primary'}
            icon={<KeyRound size={15} color={liveAiReady ? colors.ink : colors.surface} />}
            onPress={() => {
              triggerSelectionHaptic();
              setApiSetupOpen(true);
            }}
          />
        </View>

        {/* Dietary & Household Controls */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Dietary & Prep Defaults</Text>
            <Badge
              label="100% Vegetarian Locked"
              tone="emerald"
              icon={<ShieldCheck size={11} color={colors.emeraldText} />}
            />
          </View>

          {/* Steppers */}
          <View style={styles.stepperRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Household Servings</Text>
              <Text style={styles.settingHint}>Automatically scales grocery list quantities</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => {
                  triggerLightHaptic();
                  updatePreferences({
                    householdSize: Math.max(1, userPreferences.householdSize - 1),
                  });
                }}
                style={styles.stepBtn}
              >
                <Minus size={15} color={colors.ink} />
              </Pressable>
              <Text style={styles.stepVal}>{userPreferences.householdSize}</Text>
              <Pressable
                onPress={() => {
                  triggerLightHaptic();
                  updatePreferences({
                    householdSize: Math.min(6, userPreferences.householdSize + 1),
                  });
                }}
                style={styles.stepBtn}
              >
                <Plus size={15} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.stepperRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingLabel}>Target Leftover Meals / Week</Text>
              <Text style={styles.settingHint}>Used when auto-generating your weekly menu</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => {
                  triggerLightHaptic();
                  updatePreferences({
                    targetLeftoverMealsPerWeek: Math.max(
                      0,
                      userPreferences.targetLeftoverMealsPerWeek - 1
                    ),
                  });
                }}
                style={styles.stepBtn}
              >
                <Minus size={15} color={colors.ink} />
              </Pressable>
              <Text style={styles.stepVal}>{userPreferences.targetLeftoverMealsPerWeek}</Text>
              <Pressable
                onPress={() => {
                  triggerLightHaptic();
                  updatePreferences({
                    targetLeftoverMealsPerWeek: Math.min(
                      8,
                      userPreferences.targetLeftoverMealsPerWeek + 1
                    ),
                  });
                }}
                style={styles.stepBtn}
              >
                <Plus size={15} color={colors.ink} />
              </Pressable>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Switches */}
          <ToggleRow
            label="Strict Vegan Mode"
            hint="Exclude all dairy and eggs across planner & AI"
            value={userPreferences.dietaryMode === 'vegan'}
            onValueChange={(val) =>
              updatePreferences({
                dietaryMode: val ? 'vegan' : 'vegetarian',
                dairyFree: val ? true : userPreferences.dairyFree,
                eggFree: val ? true : userPreferences.eggFree,
              })
            }
          />
          <ToggleRow
            label="Dairy-Free"
            hint="Skip cheese, cream, and yogurt dishes"
            value={userPreferences.dairyFree}
            onValueChange={(val) => updatePreferences({ dairyFree: val })}
          />
          <ToggleRow
            label="Egg-Free"
            hint="Exclude egg-based breakfasts & ramen toppings"
            value={userPreferences.eggFree}
            onValueChange={(val) => updatePreferences({ eggFree: val })}
          />
          <ToggleRow
            label="Gluten-Free"
            hint="Prefer rice, quinoa, lentils & corn tortillas"
            value={userPreferences.glutenFree}
            onValueChange={(val) => updatePreferences({ glutenFree: val })}
          />
          <ToggleRow
            label="Include Breakfast Slots"
            hint="Plan 7 morning vegetarian dishes each week"
            value={userPreferences.includeBreakfast}
            onValueChange={(val) => updatePreferences({ includeBreakfast: val })}
          />
          <ToggleRow
            label="Include Snack Slots"
            hint="Add wholesome afternoon snacks to your plan"
            value={userPreferences.includeSnacks}
            onValueChange={(val) => updatePreferences({ includeSnacks: val })}
          />

          <View style={styles.divider} />

          {/* Allergen Exclusions */}
          <View style={{ gap: 8 }}>
            <Text style={styles.settingLabel}>Allergen Exclusions</Text>
            <View style={styles.allergenWrap}>
              {COMMON_ALLERGENS.map((allergen) => {
                const active = userPreferences.excludedAllergens.includes(allergen);
                return (
                  <Pressable
                    key={allergen}
                    onPress={() => toggleAllergen(allergen)}
                    style={[styles.allergenChip, active && styles.allergenChipActive]}
                  >
                    <Text style={[styles.allergenText, active && styles.allergenTextActive]}>
                      {active ? `No ${allergen}` : allergen}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <EditorialButton
            label="Apply Preferences & Refresh Week"
            variant="primary"
            icon={<RefreshCw size={15} color={colors.surface} />}
            onPress={() => {
              triggerSuccessHaptic();
              regenerateWeeklyPlan(true);
            }}
          />
        </View>

        {/* Top Rated & Meal Feedback History */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Ratings & Meal History</Text>
            <Badge
              label={`${feedbackLog.length} logged`}
              tone="terracotta"
              icon={<Award size={11} color={colors.terracottaDark} />}
            />
          </View>

          {topRatedRecipes.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.subSectionLabel}>TOP RATED FAVORITES</Text>
              {topRatedRecipes.map(({ recipe, stat }) => (
                <Pressable
                  key={recipe.id}
                  onPress={() => router.push(`/recipe/${recipe.id}`)}
                  style={styles.historyRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyTitle} numberOfLines={1}>
                      {recipe.title}
                    </Text>
                    <Text style={styles.historyMeta}>
                      Cooked {stat.timesCooked}× · Planner weight {stat.recommendationWeight.toFixed(2)}×
                      {stat.timesDidNotEat > 0 ? ` · ${stat.timesDidNotEat} didn’t eat (unpenalized)` : ''}
                    </Text>
                  </View>
                  <View style={styles.starBadge}>
                    <Star size={12} color={colors.terracotta} fill={colors.terracotta} />
                    <Text style={styles.starBadgeText}>{stat.averageRating.toFixed(1)}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}

          {feedbackLog.length === 0 ? (
            <View style={styles.emptyLogBox}>
              <Text style={styles.emptyLogText}>
                Rate any meal on the Plan tab (1–5 stars) or mark it “Didn’t Eat”. Ratings gently
                guide future weekly menus while “Didn’t Eat” never lowers a recipe’s score.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 8, marginTop: 4 }}>
              <Text style={styles.subSectionLabel}>RECENT FEEDBACK LOG</Text>
              {feedbackLog.slice(0, 8).map((entry) => (
                <View key={entry.id} style={styles.historyRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyTitle} numberOfLines={1}>
                      {entry.recipeTitle}
                    </Text>
                    <Text style={styles.historyMeta}>
                      {entry.dayOfWeek} {entry.mealType}
                      {entry.notes ? ` · "${entry.notes}"` : ''}
                    </Text>
                  </View>
                  {entry.status === 'rated' ? (
                    <Badge
                      label={`${entry.rating}★`}
                      tone="terracotta"
                      icon={<Star size={10} color={colors.terracottaDark} fill={colors.terracottaDark} />}
                    />
                  ) : (
                    <Badge
                      label="Didn’t Eat"
                      tone="stone"
                      icon={<UtensilsCrossed size={10} color={colors.mutedText} />}
                    />
                  )}
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Sync & AI Architecture Status */}
        <View style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Cloud size={16} color={colors.sage} />
            <Text style={styles.statusText}>
              Persistence: <Text style={styles.statusBold}>{syncProvider.toUpperCase()}</Text> (Offline-first ready)
            </Text>
          </View>
          <View style={styles.statusRow}>
            <Sparkles size={16} color={colors.terracotta} />
            <Text style={styles.statusText}>
              Gemini AI:{' '}
              <Text style={styles.statusBold}>
                {liveAiReady ? 'LIVE (Helium + Nano Banana)' : 'OFFLINE SMART MODE'}
              </Text>
            </Text>
          </View>
          <View style={styles.statusRow}>
            <Leaf size={16} color={colors.emeraldText} />
            <Text style={styles.statusText}>
              Vegetarian Guard: <Text style={styles.statusBold}>ACTIVE (Data + AI Layer)</Text>
            </Text>
          </View>
        </View>
      </ScrollView>

      <GeminiSetupModal visible={apiSetupOpen} onClose={() => setApiSetupOpen(false)} />
    </SafeAreaView>
  );
}

function MacroTile({
  label,
  value,
  unit,
  accent,
}: {
  label: string;
  value: string;
  unit: string;
  accent: string;
}) {
  return (
    <View style={styles.macroTile}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={[styles.macroValue, { color: accent }]}>{value}</Text>
      <Text style={styles.macroUnit}>{unit}</Text>
    </View>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onValueChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={styles.settingLabel}>{label}</Text>
        <Text style={styles.settingHint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={(v) => {
          triggerSelectionHaptic();
          onValueChange(v);
        }}
        trackColor={{ false: colors.stone, true: colors.sageSoft }}
        thumbColor={value ? colors.sage : colors.surface}
      />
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
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 42,
    gap: spacing.md,
  },
  headerBlock: {
    gap: 2,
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  prepCard: {
    backgroundColor: colors.terracottaTint,
    borderColor: colors.terracottaBorder,
  },
  prepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  prepIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepTitle: {
    fontFamily: fonts.editorialSemi,
    fontSize: 18,
    color: colors.terracottaDark,
  },
  prepSub: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.inkSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontFamily: fonts.editorialSemi,
    fontSize: 19,
    color: colors.ink,
  },
  cardSub: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.mutedText,
    marginTop: -8,
  },
  macroGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  macroTile: {
    flex: 1,
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.md,
    padding: 12,
    alignItems: 'center',
  },
  macroLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    color: colors.mutedText,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  macroValue: {
    fontFamily: fonts.sansBold,
    fontSize: 21,
    marginTop: 4,
  },
  macroUnit: {
    fontFamily: fonts.sans,
    fontSize: 11,
    color: colors.mutedText,
    marginTop: 2,
  },
  macroBarWrap: {
    gap: 8,
  },
  macroBarTrack: {
    flexDirection: 'row',
    height: 9,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
  },
  macroSeg: {
    height: '100%',
    borderRadius: 3,
  },
  macroLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceWarm,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.ink,
    minWidth: 20,
    textAlign: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  settingLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    color: colors.ink,
  },
  settingHint: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  allergenWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  allergenChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  allergenChipActive: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerText,
  },
  allergenText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.inkSecondary,
    textTransform: 'capitalize',
  },
  allergenTextActive: {
    fontFamily: fonts.sansSemi,
    color: colors.dangerText,
  },
  subSectionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
    letterSpacing: 0.9,
    color: colors.mutedText,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 13.5,
    color: colors.ink,
  },
  historyMeta: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    color: colors.mutedText,
    marginTop: 2,
  },
  starBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.terracottaTint,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  starBadgeText: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: colors.terracottaDark,
  },
  emptyLogBox: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.md,
    padding: 14,
  },
  emptyLogText: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.inkSecondary,
    lineHeight: 19,
  },
  statusCard: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 8,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.inkSecondary,
  },
  statusBold: {
    fontFamily: fonts.sansBold,
    color: colors.ink,
  },
});
