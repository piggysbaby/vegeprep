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
import { useRouter } from 'expo-router';
import {
  CalendarOff,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Leaf,
  MoreHorizontal,
  Repeat,
  RotateCcw,
  ShoppingBasket,
  Shuffle,
  Sparkles,
  Star,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import { MealSlot, Recipe } from '../../src/types/models';
import { resolveRecipeImageSource } from '../../src/data/recipeImages';
import {
  estimateGroceryItemColesAud,
  estimateRecipeCostAud,
  formatAud,
} from '../../src/data/colesPrices';
import {
  countActiveLeftoverMeals,
  findSlotById,
  getLinkedLeftoversForCookSlot,
} from '../../src/domain/leftoverEngine';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/services/haptics';
import { Badge, EditorialButton } from '../../src/components/ui/Primitives';
import { FadeSlideIn, SpringPressable } from '../../src/components/ui/Motion';
import { CloseDaySheet, RatingSheet, SlotActionsSheet } from '../../src/components/plan/MealModals';

export default function PlanScreen() {
  const router = useRouter();
  const weeklyPlan = useVegeprepStore((s) => s.weeklyPlan);
  const recipes = useVegeprepStore((s) => s.recipes);
  const groceryItems = useVegeprepStore((s) => s.groceryItems);
  const hasDismissedGuide = useVegeprepStore((s) => s.hasDismissedGuide);
  const dismissGuide = useVegeprepStore((s) => s.dismissGuide);
  const toggleDayClosed = useVegeprepStore((s) => s.toggleDayClosed);
  const toggleSlotSkipped = useVegeprepStore((s) => s.toggleSlotSkipped);
  const assignRecipeToSlot = useVegeprepStore((s) => s.assignRecipeToSlot);
  const linkSlotAsLeftover = useVegeprepStore((s) => s.linkSlotAsLeftover);
  const scheduleNextDayLeftover = useVegeprepStore((s) => s.scheduleNextDayLeftover);
  const detachLeftover = useVegeprepStore((s) => s.detachLeftover);
  const submitMealFeedback = useVegeprepStore((s) => s.submitMealFeedback);
  const regenerateWeeklyPlan = useVegeprepStore((s) => s.regenerateWeeklyPlan);

  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [closeSheetVisible, setCloseSheetVisible] = useState(false);
  const [activeSlotForActions, setActiveSlotForActions] = useState<MealSlot | null>(null);
  const [activeSlotForRating, setActiveSlotForRating] = useState<MealSlot | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const recipeMap = useMemo(() => new Map<string, Recipe>(recipes.map((r) => [r.id, r])), [recipes]);
  const selectedDay = weeklyPlan.days[selectedDayIdx] ?? weeklyPlan.days[0];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  // Compute weekly batch-prep & Coles budget stats
  const weekStats = useMemo(() => {
    let cookSessions = 0;
    let openDays = 0;
    const cuisines = new Set<string>();
    for (const day of weeklyPlan.days) {
      if (!day.isDayClosed) openDays++;
      for (const slot of day.slots) {
        if (slot.status === 'planned' && slot.recipeId) {
          const r = recipeMap.get(slot.recipeId);
          if (r) cuisines.add(r.cuisine);
          if (!slot.isLeftover) cookSessions++;
        }
      }
    }
    const leftovers = countActiveLeftoverMeals(weeklyPlan);
    const estColesAud = groceryItems.reduce((sum, item) => {
      if (item.alreadyHaveInPantry) return sum;
      return sum + estimateGroceryItemColesAud(item).estimatedAud;
    }, 0);
    return { cookSessions, leftovers, openDays, uniqueCuisines: cuisines.size, estColesAud };
  }, [weeklyPlan, recipeMap, groceryItems]);

  // Live slot reference for open modals so state stays synced
  const liveActionSlot = useMemo(() => {
    if (!activeSlotForActions) return null;
    return findSlotById(weeklyPlan, activeSlotForActions.id)?.slot ?? null;
  }, [weeklyPlan, activeSlotForActions]);

  const liveRatingSlot = useMemo(() => {
    if (!activeSlotForRating) return null;
    return findSlotById(weeklyPlan, activeSlotForRating.id)?.slot ?? null;
  }, [weeklyPlan, activeSlotForRating]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Masthead */}
        <FadeSlideIn delay={0} distance={10}>
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
              <Image
                source={require('../../assets/icon.png')}
                style={styles.brandAvatar}
                accessibilityLabel="vegeprep logo"
              />
              <View style={{ flex: 1 }}>
                <View style={styles.brandRow}>
                  <Leaf size={14} color={colors.sage} />
                  <Text style={styles.brandKicker}>VEGEPREP · 100% VEGETARIAN</Text>
                </View>
                <Text style={styles.pageTitle}>This Week’s Menu</Text>
              </View>
            </View>
            <EditorialButton
              label="Shuffle"
              variant="secondary"
              compact
              icon={<Shuffle size={14} color={colors.sage} />}
              onPress={() => {
                triggerSuccessHaptic();
                regenerateWeeklyPlan(true);
                showToast('Fresh high-variety week generated · Coles groceries updated');
              }}
            />
          </View>
        </FadeSlideIn>

        {/* Friendly Quick-Start Guide for first-time clarity */}
        {!hasDismissedGuide ? (
          <View style={styles.guideCard}>
            <View style={styles.guideHeader}>
              <Text style={styles.guideTitle}>How vegeprep works</Text>
              <Pressable onPress={dismissGuide} hitSlop={8} accessibilityLabel="Dismiss guide">
                <X size={16} color={colors.sageDark} />
              </Pressable>
            </View>
            <Text style={styles.guideLine}>
              1. Tap any meal photo to open ingredients, Coles costs & Ask AI Chef.
            </Text>
            <Text style={styles.guideLine}>
              2. “Leftover” slots mean you cook double once and eat twice — zero extra prep.
            </Text>
            <Text style={styles.guideLine}>
              3. Skip a meal or Close a day anytime — your Coles grocery list shrinks instantly.
            </Text>
          </View>
        ) : null}

        {/* Batch Prep & Variety Pulse Strip */}
        <View style={styles.summaryStrip}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryValue}>{weekStats.cookSessions}</Text>
            <Text style={styles.summaryLabel}>Cook times</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={[styles.summaryValue, { color: colors.terracotta }]}>
              {weekStats.leftovers}
            </Text>
            <Text style={styles.summaryLabel}>Leftovers</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={[styles.summaryValue, { color: colors.sage }]}>
              {weekStats.uniqueCuisines}
            </Text>
            <Text style={styles.summaryLabel}>Cuisines</Text>
          </View>
        </View>

        {/* Quick Coles Grocery Jump Bar */}
        <Pressable
          onPress={() => {
            triggerSelectionHaptic();
            router.push('/groceries');
          }}
          style={({ pressed }) => [styles.colesJumpBar, pressed && { opacity: 0.88 }]}
        >
          <View style={styles.colesJumpLeft}>
            <ShoppingBasket size={16} color={colors.sage} />
            <Text style={styles.colesJumpText}>
              Est. Coles Shop:{' '}
              <Text style={styles.colesJumpPrice}>{formatAud(weekStats.estColesAud)} AUD</Text>
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={styles.colesJumpLink}>Open List</Text>
            <ChevronRight size={15} color={colors.sage} />
          </View>
        </Pressable>

        {/* 7-Day Horizontal Calendar Selector */}
        <View style={styles.weekStrip}>
          {weeklyPlan.days.map((day, idx) => {
            const selected = idx === selectedDayIdx;
            const hasLeftover = day.slots.some((s) => s.status === 'planned' && s.isLeftover);
            const dayNum = day.date.slice(8, 10);
            return (
              <Pressable
                key={day.date}
                onPress={() => {
                  triggerSelectionHaptic();
                  setSelectedDayIdx(idx);
                }}
                style={[
                  styles.dayPill,
                  selected && styles.dayPillSelected,
                  day.isDayClosed && !selected && styles.dayPillClosed,
                ]}
              >
                <Text
                  style={[
                    styles.dayPillDow,
                    selected && styles.dayPillTextSelected,
                    day.isDayClosed && !selected && styles.dayPillTextClosed,
                  ]}
                >
                  {day.dayOfWeek}
                </Text>
                <Text
                  style={[
                    styles.dayPillNum,
                    selected && styles.dayPillTextSelected,
                    day.isDayClosed && !selected && styles.dayPillTextClosed,
                  ]}
                >
                  {dayNum}
                </Text>
                <View style={styles.dayDotRow}>
                  {day.isDayClosed ? (
                    <View
                      style={[
                        styles.dayClosedSlash,
                        selected && { backgroundColor: 'rgba(255,255,255,0.65)' },
                      ]}
                    />
                  ) : hasLeftover ? (
                    <View
                      style={[
                        styles.leftoverDot,
                        selected && { backgroundColor: colors.terracottaTint },
                      ]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.activeDot,
                        selected && { backgroundColor: 'rgba(255,255,255,0.75)' },
                      ]}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Selected Day Control Bar (Zero-Friction Close/Open Day Toggle) */}
        <View style={styles.dayHeaderCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.selectedDayTitle}>
              {formatFullDayHeading(selectedDay.dayOfWeek, selectedDay.date)}
            </Text>
            <Text style={styles.selectedDaySub}>
              {selectedDay.isDayClosed
                ? `Closed · ${selectedDay.closeReason ?? 'Skipped'} · Excluded from groceries`
                : `${selectedDay.slots.filter((s) => s.status === 'planned').length} meals planned · Tap any dish to swap or batch-prep`}
            </Text>
          </View>
          {selectedDay.isDayClosed ? (
            <EditorialButton
              label="Reopen Day"
              variant="primary"
              compact
              icon={<RotateCcw size={14} color={colors.surface} />}
              onPress={() => {
                triggerLightHaptic();
                toggleDayClosed(selectedDay.date);
                showToast(`${selectedDay.dayOfWeek} reopened · Groceries synced`);
              }}
            />
          ) : (
            <EditorialButton
              label="Close Day"
              variant="stone"
              compact
              icon={<CalendarOff size={14} color={colors.inkSecondary} />}
              onPress={() => {
                triggerSelectionHaptic();
                setCloseSheetVisible(true);
              }}
            />
          )}
        </View>

        {/* Toast confirmation banner */}
        {toastMessage ? (
          <View style={styles.toastBanner}>
            <Sparkles size={15} color={colors.sage} />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        ) : null}

        {/* Meal Slots for Selected Day */}
        <View style={{ gap: spacing.md }}>
          {selectedDay.slots.map((slot, slotIdx) => {
            const recipe = slot.recipeId ? recipeMap.get(slot.recipeId) : undefined;
            const linkedChildren = !slot.isLeftover
              ? getLinkedLeftoversForCookSlot(weeklyPlan, slot.id)
              : [];
            const parentSlot =
              slot.isLeftover && slot.parentSlotId
                ? findSlotById(weeklyPlan, slot.parentSlotId)?.slot
                : undefined;

            return (
              <FadeSlideIn
                key={`${selectedDay.date}-${slot.id}`}
                delay={slotIdx * 70}
                distance={14}
              >
                <MealSlotCard
                  slot={slot}
                  recipe={recipe}
                  linkedChildren={linkedChildren}
                  parentSlot={parentSlot}
                  onOpenRecipe={() => {
                    if (recipe) router.push(`/recipe/${recipe.id}`);
                  }}
                  onOpenActions={() => {
                    triggerSelectionHaptic();
                    setActiveSlotForActions(slot);
                  }}
                  onQuickRate={() => {
                    triggerSelectionHaptic();
                    setActiveSlotForRating(slot);
                  }}
                  onQuickSkip={() => {
                    triggerLightHaptic();
                    toggleSlotSkipped(slot.id);
                    showToast(
                      slot.status === 'skipped'
                        ? `${slot.dayOfWeek} ${slot.mealType} restored · Coles groceries updated`
                        : `${slot.dayOfWeek} ${slot.mealType} skipped · Coles groceries updated`
                    );
                  }}
                />
              </FadeSlideIn>
            );
          })}
        </View>
      </ScrollView>

      {/* Modals */}
      <CloseDaySheet
        visible={closeSheetVisible}
        dayLabel={selectedDay.dayOfWeek}
        onClose={() => setCloseSheetVisible(false)}
        onConfirm={(reason) => {
          toggleDayClosed(selectedDay.date, reason);
          showToast(`${selectedDay.dayOfWeek} closed (${reason}) · Groceries updated`);
        }}
      />

      <SlotActionsSheet
        visible={Boolean(liveActionSlot)}
        slot={liveActionSlot}
        plan={weeklyPlan}
        recipes={recipes}
        onClose={() => setActiveSlotForActions(null)}
        onOpenRecipe={(id) => router.push(`/recipe/${id}`)}
        onSwapRecipe={(slotId, recipeId) => {
          assignRecipeToSlot(slotId, recipeId);
          showToast('Dish swapped · Grocery list recalculated');
        }}
        onLinkAsLeftover={(targetId, parentId) => {
          linkSlotAsLeftover(targetId, parentId);
          showToast('Linked as leftover · Cook batch size increased automatically');
        }}
        onScheduleNextDayLeftover={(cookSlotId) => {
          const targetLabel = scheduleNextDayLeftover(cookSlotId);
          if (targetLabel) {
            showToast(`Batch-cooked! Now also feeds ${targetLabel}`);
          }
        }}
        onDetachLeftover={(slotId) => {
          detachLeftover(slotId);
          showToast('Unlinked leftover · Scheduled as fresh cook');
        }}
        onToggleSkip={(slotId) => {
          toggleSlotSkipped(slotId);
          showToast('Meal status updated · Groceries recalculated');
        }}
        onOpenRating={(slot) => setActiveSlotForRating(slot)}
      />

      <RatingSheet
        visible={Boolean(liveRatingSlot)}
        slot={liveRatingSlot}
        recipe={liveRatingSlot?.recipeId ? recipeMap.get(liveRatingSlot.recipeId) : undefined}
        onClose={() => setActiveSlotForRating(null)}
        onSubmit={(status, rating, notes) => {
          if (!liveRatingSlot) return;
          submitMealFeedback(liveRatingSlot.id, status, rating, notes);
          showToast(
            status === 'rated'
              ? `Saved ${rating}★ rating to your taste profile`
              : 'Marked as “Didn’t Eat” (zero rating penalty)'
          );
        }}
      />
    </SafeAreaView>
  );
}

function MealSlotCard({
  slot,
  recipe,
  linkedChildren,
  parentSlot,
  onOpenRecipe,
  onOpenActions,
  onQuickRate,
  onQuickSkip,
}: {
  slot: MealSlot;
  recipe?: Recipe;
  linkedChildren: MealSlot[];
  parentSlot?: MealSlot;
  onOpenRecipe: () => void;
  onOpenActions: () => void;
  onQuickRate: () => void;
  onQuickSkip: () => void;
}) {
  const isSkipped = slot.status === 'skipped';
  const mealTitle = slot.mealType.charAt(0).toUpperCase() + slot.mealType.slice(1);
  const totalTime = recipe ? recipe.prepTimeMinutes + recipe.cookTimeMinutes : 0;

  return (
    <View
      style={[
        styles.slotCard,
        isSkipped && styles.slotCardSkipped,
        slot.isLeftover && !isSkipped && styles.slotCardLeftover,
      ]}
    >
      {/* Top Meta Bar */}
      <View style={styles.slotTopBar}>
        <View style={styles.slotTopLeft}>
          <Text style={[styles.mealTypeLabel, isSkipped && { color: colors.mutedText }]}>
            {mealTitle}
          </Text>
          {isSkipped ? (
            <Badge label="Skipped · No Groceries" tone="stone" />
          ) : slot.isLeftover ? (
            <Badge
              label={
                parentSlot
                  ? `Leftover · from ${parentSlot.dayOfWeek} ${parentSlot.mealType}`
                  : 'Leftover'
              }
              tone="terracotta"
              icon={<Repeat size={11} color={colors.terracottaDark} />}
            />
          ) : slot.batchServingsToCook > 1 ? (
            <Badge
              label={`Cook ${slot.batchServingsToCook}× · Feeds ${linkedChildren
                .map((c) => `${c.dayOfWeek} ${c.mealType}`)
                .join(', ')}`}
              tone="terracotta"
              icon={<Flame size={11} color={colors.terracottaDark} />}
            />
          ) : null}
        </View>

        <Pressable
          onPress={onOpenActions}
          style={styles.moreBtn}
          accessibilityLabel={`Options for ${mealTitle}`}
        >
          <MoreHorizontal size={18} color={colors.inkSecondary} />
        </Pressable>
      </View>

      {/* Main Dish Body */}
      {recipe ? (
        <Pressable
          onPress={isSkipped ? onOpenActions : onOpenRecipe}
          style={({ pressed }) => [styles.slotBody, pressed && { opacity: 0.9 }]}
        >
          <Image
            source={resolveRecipeImageSource(recipe.imageUrl)}
            style={[styles.dishPhoto, isSkipped && { opacity: 0.45 }]}
          />
          <View style={styles.dishInfo}>
            <Text style={styles.cuisineLabel}>{recipe.cuisine.toUpperCase()}</Text>
            <Text
              style={[styles.dishTitle, isSkipped && styles.dishTitleSkipped]}
              numberOfLines={2}
            >
              {recipe.title}
            </Text>

            <View style={styles.metaPillRow}>
              <Badge
                label={`~${formatAud(estimateRecipeCostAud(recipe).perServingAud)}/serv`}
                tone={isSkipped ? 'stone' : 'sage'}
              />
              <Badge
                label={`${recipe.nutritionPerServing.proteinGrams}g protein`}
                tone={isSkipped ? 'stone' : 'emerald'}
              />
              {totalTime <= 30 ? (
                <Badge
                  label={`${totalTime}m`}
                  tone={isSkipped ? 'stone' : 'amber'}
                  icon={<Clock size={10} color={isSkipped ? colors.mutedText : colors.amberText} />}
                />
              ) : (
                <Badge
                  label={`${totalTime}m`}
                  tone="stone"
                  icon={<Clock size={10} color={colors.mutedText} />}
                />
              )}
            </View>
          </View>
        </Pressable>
      ) : (
        <Pressable onPress={onOpenActions} style={styles.emptySlotBody}>
          <Text style={styles.emptySlotText}>Tap to choose a vegetarian dish</Text>
        </Pressable>
      )}

      {/* Zero-Friction Footer Controls */}
      <View style={styles.slotFooter}>
        {isSkipped ? (
          <Pressable onPress={onQuickSkip} style={styles.footerChipSage}>
            <RotateCcw size={13} color={colors.sage} />
            <Text style={styles.footerChipSageText}>Restore Meal</Text>
          </Pressable>
        ) : (
          <>
            <Pressable onPress={onQuickRate} style={styles.footerChip}>
              {slot.feedback?.status === 'rated' ? (
                <>
                  <Star size={13} color={colors.terracotta} fill={colors.terracotta} />
                  <Text style={[styles.footerChipText, { color: colors.terracottaDark }]}>
                    Rated {slot.feedback.rating}/5
                  </Text>
                </>
              ) : slot.feedback?.status === 'did_not_eat' ? (
                <>
                  <UtensilsCrossed size={13} color={colors.mutedText} />
                  <Text style={styles.footerChipText}>Didn’t Eat</Text>
                </>
              ) : (
                <>
                  <CheckCircle2 size={13} color={colors.sage} />
                  <Text style={[styles.footerChipText, { color: colors.sage }]}>
                    Rate / Didn’t Eat
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable onPress={onOpenActions} style={styles.footerChip}>
              <Repeat size={13} color={colors.inkSecondary} />
              <Text style={styles.footerChipText}>Swap / Leftover</Text>
            </Pressable>

            <Pressable onPress={onQuickSkip} style={styles.footerChip}>
              <CalendarOff size={13} color={colors.mutedText} />
              <Text style={styles.footerChipText}>Skip</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function formatFullDayHeading(dow: string, isoDate: string): string {
  const fullMap: Record<string, string> = {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday',
    Sun: 'Sunday',
  };
  const [, month, day] = isoDate.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabel = months[Math.max(0, Number(month) - 1)] ?? month;
  return `${fullMap[dow] ?? dow}, ${monthLabel} ${Number(day)}`;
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
    paddingBottom: 40,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandAvatar: {
    width: 44,
    height: 44,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.sageSoft,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  brandKicker: {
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
  guideCard: {
    backgroundColor: colors.sageTint,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.sageSoft,
    padding: spacing.md,
    gap: 5,
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  guideTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: colors.sageDark,
  },
  guideLine: {
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: colors.inkSecondary,
  },
  colesJumpBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sageSoft,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  colesJumpLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  colesJumpText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  colesJumpPrice: {
    fontFamily: fonts.sansBold,
    color: colors.ink,
  },
  colesJumpLink: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.sage,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    ...shadows.card,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
  },
  summaryValue: {
    fontFamily: fonts.sansBold,
    fontSize: 20,
    color: colors.ink,
  },
  summaryLabel: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: colors.mutedText,
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.border,
  },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayPillSelected: {
    backgroundColor: colors.sage,
    borderColor: colors.sage,
  },
  dayPillClosed: {
    backgroundColor: colors.stone,
    borderColor: colors.borderStrong,
  },
  dayPillDow: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    color: colors.mutedText,
  },
  dayPillNum: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: colors.ink,
    marginTop: 3,
  },
  dayPillTextSelected: {
    color: colors.surface,
  },
  dayPillTextClosed: {
    color: colors.mutedText,
    textDecorationLine: 'line-through',
  },
  dayDotRow: {
    height: 8,
    marginTop: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leftoverDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.terracotta,
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.sageSoft,
  },
  dayClosedSlash: {
    width: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.mutedText,
  },
  dayHeaderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectedDayTitle: {
    fontFamily: fonts.editorialSemi,
    fontSize: 18,
    color: colors.ink,
  },
  selectedDaySub: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 2,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.sageTint,
    borderWidth: 1,
    borderColor: colors.sageSoft,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    color: colors.sageDark,
    flex: 1,
  },
  slotCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
    ...shadows.card,
  },
  slotCardLeftover: {
    borderColor: colors.terracottaBorder,
    backgroundColor: '#FFFDFB',
  },
  slotCardSkipped: {
    backgroundColor: colors.stoneLight,
    borderColor: colors.stone,
  },
  slotTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  slotTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  mealTypeLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.sage,
  },
  moreBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBody: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  dishPhoto: {
    width: 96,
    height: 82,
    borderRadius: radii.md,
    backgroundColor: colors.stone,
  },
  dishInfo: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  cuisineLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: colors.mutedText,
  },
  dishTitle: {
    fontFamily: fonts.editorialSemi,
    fontSize: 16.5,
    lineHeight: 21,
    color: colors.ink,
  },
  dishTitleSkipped: {
    color: colors.mutedText,
    textDecorationLine: 'line-through',
  },
  metaPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  emptySlotBody: {
    paddingVertical: 18,
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
  },
  emptySlotText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.mutedText,
  },
  slotFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
  },
  footerChipText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11.5,
    color: colors.inkSecondary,
  },
  footerChipSage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.sageTint,
  },
  footerChipSageText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.sage,
  },
});
