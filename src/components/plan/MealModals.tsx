import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  ArrowRightLeft,
  CalendarOff,
  Check,
  ChefHat,
  ExternalLink,
  Link2,
  Repeat,
  RotateCcw,
  Search,
  Star,
  Unlink,
  UtensilsCrossed,
} from 'lucide-react-native';
import { colors, fonts, radii, spacing } from '../../theme/tokens';
import { MealSlot, Recipe, WeeklyMealPlan } from '../../types/models';
import { resolveRecipeImageSource } from '../../data/recipeImages';
import {
  getEligibleParentCookSlots,
  getNextEligibleLeftoverTarget,
} from '../../domain/leftoverEngine';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../services/haptics';
import { Badge, BottomSheetModal, EditorialButton } from '../ui/Primitives';

const CLOSE_REASONS = [
  'Eating out',
  'Traveling',
  'Dinner with friends',
  'Takeout / Flex night',
  'Fasting / Light day',
];

export function CloseDaySheet({
  visible,
  dayLabel,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  dayLabel: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [selectedReason, setSelectedReason] = useState(CLOSE_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  return (
    <BottomSheetModal
      visible={visible}
      title={`Close ${dayLabel}?`}
      subtitle="All meals on this day will be skipped and immediately removed from your grocery list. Linked leftovers automatically rebalance."
      onClose={onClose}
    >
      <View style={styles.chipWrap}>
        {CLOSE_REASONS.map((reason) => {
          const active = selectedReason === reason && !customReason;
          return (
            <Pressable
              key={reason}
              onPress={() => {
                triggerSelectionHaptic();
                setSelectedReason(reason);
                setCustomReason('');
              }}
              style={[styles.reasonChip, active && styles.reasonChipActive]}
            >
              <Text style={[styles.reasonChipText, active && styles.reasonChipTextActive]}>
                {reason}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        value={customReason}
        onChangeText={setCustomReason}
        placeholder="Or type a custom note (optional)..."
        placeholderTextColor={colors.mutedText}
        style={styles.input}
      />

      <View style={styles.rowGap}>
        <EditorialButton label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <EditorialButton
          label="Close Day"
          variant="terracotta"
          icon={<CalendarOff size={16} color={colors.surface} />}
          onPress={() => {
            triggerLightHaptic();
            onConfirm(customReason.trim() || selectedReason);
            onClose();
          }}
          style={{ flex: 1.4 }}
        />
      </View>
    </BottomSheetModal>
  );
}

export function RatingSheet({
  visible,
  slot,
  recipe,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  slot: MealSlot | null;
  recipe: Recipe | undefined;
  onClose: () => void;
  onSubmit: (
    status: 'rated' | 'did_not_eat',
    rating?: 1 | 2 | 3 | 4 | 5,
    notes?: string
  ) => void;
}) {
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(
    (slot?.feedback?.rating as 1 | 2 | 3 | 4 | 5 | undefined) ?? 5
  );
  const [notes, setNotes] = useState(slot?.feedback?.notes ?? '');

  React.useEffect(() => {
    if (visible) {
      setRating((slot?.feedback?.rating as 1 | 2 | 3 | 4 | 5 | undefined) ?? 5);
      setNotes(slot?.feedback?.notes ?? '');
    }
  }, [visible, slot]);

  if (!slot || !recipe) return null;

  const ratingLabels: Record<number, string> = {
    1: 'Not for me — plan rarely',
    2: 'Okay — needs tweaking',
    3: 'Solid everyday meal',
    4: 'Delicious — cook again soon',
    5: 'Absolute favorite — weekly staple!',
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="How was this meal?"
      subtitle={`${recipe.title} · ${slot.dayOfWeek} ${slot.mealType}`}
      onClose={onClose}
    >
      <View style={styles.starRow}>
        {([1, 2, 3, 4, 5] as const).map((starVal) => {
          const filled = starVal <= rating;
          return (
            <Pressable
              key={starVal}
              onPress={() => {
                triggerSelectionHaptic();
                setRating(starVal);
              }}
              style={styles.starTap}
              accessibilityLabel={`Rate ${starVal} stars`}
            >
              <Star
                size={34}
                color={filled ? colors.terracotta : colors.borderStrong}
                fill={filled ? colors.terracotta : 'transparent'}
              />
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.ratingCaption}>{ratingLabels[rating]}</Text>

      <TextInput
        value={notes}
        onChangeText={setNotes}
        placeholder="Quick kitchen note (e.g., extra lime, more chili)..."
        placeholderTextColor={colors.mutedText}
        style={styles.input}
      />

      <EditorialButton
        label={`Save ${rating}-Star Rating`}
        variant="primary"
        icon={<Check size={16} color={colors.surface} />}
        onPress={() => {
          triggerSuccessHaptic();
          onSubmit('rated', rating, notes);
          onClose();
        }}
      />

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerLabel}>or</Text>
        <View style={styles.dividerLine} />
      </View>

      <Pressable
        onPress={() => {
          triggerLightHaptic();
          onSubmit('did_not_eat', undefined, notes || 'Plans changed');
          onClose();
        }}
        style={styles.didNotEatCard}
      >
        <UtensilsCrossed size={18} color={colors.inkSecondary} />
        <View style={{ flex: 1 }}>
          <Text style={styles.didNotEatTitle}>Mark as “Didn’t Eat”</Text>
          <Text style={styles.didNotEatSubtitle}>
            Tracked separately — never penalizes this recipe’s star rating or future suggestions.
          </Text>
        </View>
      </Pressable>
    </BottomSheetModal>
  );
}

export function SlotActionsSheet({
  visible,
  slot,
  plan,
  recipes,
  onClose,
  onOpenRecipe,
  onSwapRecipe,
  onLinkAsLeftover,
  onScheduleNextDayLeftover,
  onDetachLeftover,
  onToggleSkip,
  onOpenRating,
}: {
  visible: boolean;
  slot: MealSlot | null;
  plan: WeeklyMealPlan;
  recipes: Recipe[];
  onClose: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onSwapRecipe: (slotId: string, recipeId: string) => void;
  onLinkAsLeftover: (targetSlotId: string, parentCookSlotId: string) => void;
  onScheduleNextDayLeftover: (cookSlotId: string) => void;
  onDetachLeftover: (slotId: string) => void;
  onToggleSkip: (slotId: string) => void;
  onOpenRating: (slot: MealSlot) => void;
}) {
  const [mode, setMode] = useState<'actions' | 'swap' | 'link'>('actions');
  const [search, setSearch] = useState('');

  React.useEffect(() => {
    if (visible) {
      setMode('actions');
      setSearch('');
    }
  }, [visible, slot?.id]);

  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const currentRecipe = slot?.recipeId ? recipeMap.get(slot.recipeId) : undefined;

  const eligibleParents = useMemo(() => {
    if (!slot) return [];
    return getEligibleParentCookSlots(plan, slot.id, recipeMap);
  }, [plan, slot, recipeMap]);

  const nextLeftoverTarget = useMemo(() => {
    if (!slot || slot.isLeftover || slot.status === 'skipped') return null;
    return getNextEligibleLeftoverTarget(plan, slot.id, recipeMap);
  }, [plan, slot, recipeMap]);

  const filteredSwapRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipes.filter((r) => {
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.tags.some((t) => t.includes(q))
      );
    });
  }, [recipes, search]);

  if (!slot) return null;

  const mealLabel = `${slot.dayOfWeek} · ${slot.mealType.charAt(0).toUpperCase() + slot.mealType.slice(1)}`;

  return (
    <BottomSheetModal
      visible={visible}
      title={
        mode === 'swap'
          ? 'Swap Dish'
          : mode === 'link'
            ? 'Link as Leftover'
            : currentRecipe?.title ?? mealLabel
      }
      subtitle={
        mode === 'actions'
          ? `${mealLabel} · ${slot.isLeftover ? 'Linked Leftover Slot' : `Cook ${slot.batchServingsToCook}x batch`}`
          : mealLabel
      }
      onClose={onClose}
    >
      {mode === 'actions' ? (
        <View style={{ gap: spacing.sm }}>
          {currentRecipe ? (
            <ActionRow
              icon={<ExternalLink size={18} color={colors.sage} />}
              title="Open Full Recipe & Cook Mode"
              subtitle={`${currentRecipe.prepTimeMinutes + currentRecipe.cookTimeMinutes} min · ${currentRecipe.nutritionPerServing.proteinGrams}g protein`}
              onPress={() => {
                onClose();
                onOpenRecipe(currentRecipe.id);
              }}
            />
          ) : null}

          <ActionRow
            icon={<ArrowRightLeft size={18} color={colors.sage} />}
            title="Swap Dish"
            subtitle="Pick another vegetarian dish — groceries update immediately"
            onPress={() => {
              triggerSelectionHaptic();
              setMode('swap');
            }}
          />

          {!slot.isLeftover && slot.status === 'planned' && nextLeftoverTarget ? (
            <ActionRow
              icon={<Repeat size={18} color={colors.terracotta} />}
              title={`Batch-Cook for ${nextLeftoverTarget.dayOfWeek} ${nextLeftoverTarget.mealType}`}
              subtitle="Cook once (+1 serving), eat twice with zero extra prep"
              accent="terracotta"
              onPress={() => {
                triggerSuccessHaptic();
                onScheduleNextDayLeftover(slot.id);
                onClose();
              }}
            />
          ) : null}

          {!slot.isLeftover && eligibleParents.length > 0 ? (
            <ActionRow
              icon={<Link2 size={18} color={colors.terracotta} />}
              title="Make This a Leftover Slot"
              subtitle={`Link to one of ${eligibleParents.length} earlier cook slots`}
              accent="terracotta"
              onPress={() => {
                triggerSelectionHaptic();
                setMode('link');
              }}
            />
          ) : null}

          {slot.isLeftover ? (
            <ActionRow
              icon={<Unlink size={18} color={colors.inkSecondary} />}
              title="Cook Fresh Instead (Unlink Leftover)"
              subtitle="Turns this slot into its own fresh cook session"
              onPress={() => {
                triggerLightHaptic();
                onDetachLeftover(slot.id);
                onClose();
              }}
            />
          ) : null}

          {slot.status === 'planned' && currentRecipe ? (
            <ActionRow
              icon={<Star size={18} color={colors.terracotta} />}
              title={slot.feedback ? 'Update Rating / Didn’t Eat' : 'Rate Meal or Mark “Didn’t Eat”'}
              subtitle="Teach your planner what you love without penalizing skipped meals"
              onPress={() => {
                onClose();
                onOpenRating(slot);
              }}
            />
          ) : null}

          <ActionRow
            icon={
              slot.status === 'skipped' ? (
                <RotateCcw size={18} color={colors.sage} />
              ) : (
                <CalendarOff size={18} color={colors.mutedText} />
              )
            }
            title={slot.status === 'skipped' ? 'Restore This Meal' : 'Skip This Meal'}
            subtitle={
              slot.status === 'skipped'
                ? 'Re-add ingredients back to your grocery list'
                : 'Remove from grocery list & auto-rebalance any leftovers'
            }
            onPress={() => {
              triggerLightHaptic();
              onToggleSkip(slot.id);
              onClose();
            }}
          />
        </View>
      ) : null}

      {mode === 'swap' ? (
        <View style={{ gap: spacing.md }}>
          <View style={styles.searchBar}>
            <Search size={16} color={colors.mutedText} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search cuisines, ingredients, dishes..."
              placeholderTextColor={colors.mutedText}
              style={styles.searchInput}
            />
          </View>
          {filteredSwapRecipes.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => {
                triggerSuccessHaptic();
                onSwapRecipe(slot.id, r.id);
                onClose();
              }}
              style={styles.swapRow}
            >
              <Image source={resolveRecipeImageSource(r.imageUrl)} style={styles.swapThumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.swapTitle} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text style={styles.swapMeta}>
                  {r.cuisine} · {r.prepTimeMinutes + r.cookTimeMinutes}m · {r.nutritionPerServing.proteinGrams}g protein
                </Text>
              </View>
              {r.id === slot.recipeId ? <Badge label="Current" tone="sage" /> : null}
            </Pressable>
          ))}
          <EditorialButton label="Back" variant="secondary" onPress={() => setMode('actions')} />
        </View>
      ) : null}

      {mode === 'link' ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.linkIntro}>
            Choose an earlier leftover-friendly meal within its safe fridge shelf life:
          </Text>
          {eligibleParents.map(({ slot: parentSlot, recipe, dayDelta }) => (
            <Pressable
              key={parentSlot.id}
              onPress={() => {
                triggerSuccessHaptic();
                onLinkAsLeftover(slot.id, parentSlot.id);
                onClose();
              }}
              style={styles.swapRow}
            >
              <Image source={resolveRecipeImageSource(recipe.imageUrl)} style={styles.swapThumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.swapTitle} numberOfLines={1}>
                  {recipe.title}
                </Text>
                <Text style={styles.swapMeta}>
                  Cooked {parentSlot.dayOfWeek} {parentSlot.mealType} ({dayDelta === 0 ? 'earlier today' : `${dayDelta}d prior`}) · Keeps {recipe.maxLeftoverDays}d
                </Text>
              </View>
              <Badge label={`Reheat ${recipe.leftoverFriendlyScore}/5`} tone="terracotta" />
            </Pressable>
          ))}
          <EditorialButton label="Back" variant="secondary" onPress={() => setMode('actions')} />
        </View>
      ) : null}
    </BottomSheetModal>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  accent,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  accent?: 'terracotta';
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        accent === 'terracotta' && styles.actionRowTerracotta,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.actionIconBox}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  reasonChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  reasonChipActive: {
    backgroundColor: colors.terracottaTint,
    borderColor: colors.terracotta,
  },
  reasonChipText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  reasonChipTextActive: {
    fontFamily: fonts.sansSemi,
    color: colors.terracottaDark,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.ink,
  },
  rowGap: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: spacing.sm,
  },
  starTap: {
    padding: 4,
  },
  ratingCaption: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    color: colors.terracottaDark,
    textAlign: 'center',
    marginBottom: 4,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerLabel: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.mutedText,
  },
  didNotEatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.stoneLight,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  didNotEatTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    color: colors.ink,
  },
  didNotEatSubtitle: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 2,
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 13,
  },
  actionRowTerracotta: {
    backgroundColor: colors.terracottaTint,
    borderColor: colors.terracottaBorder,
  },
  actionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    color: colors.ink,
  },
  actionSubtitle: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 2,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.ink,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 10,
  },
  swapThumb: {
    width: 52,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.stone,
  },
  swapTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    color: colors.ink,
  },
  swapMeta: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 2,
  },
  linkIntro: {
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.inkSecondary,
    lineHeight: 19,
  },
});
