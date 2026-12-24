import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CalendarPlus, Sparkles } from 'lucide-react-native';
import { colors, fonts, radii, spacing } from '../../theme/tokens';
import {
  Recipe,
  SUPPORTED_CUISINES,
  UserPreferences,
  WeeklyMealPlan,
} from '../../types/models';
import {
  generateVegetarianRecipeOnDemand,
  isLiveGeminiConfigured,
} from '../../services/geminiService';
import { triggerSelectionHaptic, triggerSuccessHaptic } from '../../services/haptics';
import { Badge, BottomSheetModal, EditorialButton } from '../ui/Primitives';

export function AiChefSheet({
  visible,
  preferences,
  onClose,
  onRecipeGenerated,
}: {
  visible: boolean;
  preferences: UserPreferences;
  onClose: () => void;
  onRecipeGenerated: (recipe: Recipe) => void;
}) {
  const [craving, setCraving] = useState('');
  const [cuisine, setCuisine] = useState<string>('Mediterranean');
  const [maxMinutes, setMaxMinutes] = useState<number>(30);
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const { recipe } = await generateVegetarianRecipeOnDemand({
        craving,
        cuisine,
        maxMinutes,
        preferences,
      });
      triggerSuccessHaptic();
      onRecipeGenerated(recipe);
      setCraving('');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="AI Vegetarian Chef"
      subtitle={
        isLiveGeminiConfigured()
          ? 'Powered by Gemini Helium + Nano Banana photography · 100% Vegetarian enforced'
          : 'Chef-curated offline generator · Add EXPO_PUBLIC_GEMINI_API_KEY for live Gemini AI'
      }
      onClose={onClose}
    >
      <View style={styles.fieldBlock}>
        <Text style={styles.label}>What are you craving?</Text>
        <TextInput
          value={craving}
          onChangeText={setCraving}
          placeholder="e.g., smoky roasted cauliflower tacos, high-protein lentil curry..."
          placeholderTextColor={colors.mutedText}
          style={styles.input}
        />
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.label}>Global Cuisine</Text>
        <View style={styles.chipWrap}>
          {SUPPORTED_CUISINES.map((c) => {
            const active = cuisine === c;
            return (
              <Pressable
                key={c}
                onPress={() => {
                  triggerSelectionHaptic();
                  setCuisine(c);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.fieldBlock}>
        <Text style={styles.label}>Time Budget</Text>
        <View style={styles.chipWrap}>
          {[20, 30, 45].map((mins) => {
            const active = maxMinutes === mins;
            return (
              <Pressable
                key={mins}
                onPress={() => {
                  triggerSelectionHaptic();
                  setMaxMinutes(mins);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  Under {mins} min
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.safetyNotice}>
        <Badge label="100% Vegetarian Guard Active" tone="emerald" />
        <Text style={styles.safetyText}>
          Automatically enforces zero meat, fish, poultry, animal broths, or gelatin plus your{' '}
          {preferences.dietaryMode} preferences.
        </Text>
      </View>

      <EditorialButton
        label={loading ? 'Crafting Vegetarian Recipe...' : 'Generate Recipe'}
        variant="primary"
        disabled={loading}
        icon={
          loading ? (
            <ActivityIndicator size="small" color={colors.surface} />
          ) : (
            <Sparkles size={16} color={colors.surface} />
          )
        }
        onPress={handleGenerate}
      />
    </BottomSheetModal>
  );
}

export function ScheduleRecipeSheet({
  visible,
  recipe,
  plan,
  onClose,
  onSelectSlot,
}: {
  visible: boolean;
  recipe: Recipe | null;
  plan: WeeklyMealPlan;
  onClose: () => void;
  onSelectSlot: (slotId: string) => void;
}) {
  if (!recipe) return null;

  return (
    <BottomSheetModal
      visible={visible}
      title="Schedule into Week"
      subtitle={`${recipe.title} · Groceries recalculate immediately`}
      onClose={onClose}
    >
      <View style={{ gap: spacing.sm }}>
        {plan.days.map((day) => (
          <View key={day.date} style={styles.dayRow}>
            <View style={styles.dayHeader}>
              <Text style={styles.dayTitle}>
                {day.dayOfWeek} · {day.date.slice(5)}
              </Text>
              {day.isDayClosed ? <Badge label="Closed" tone="stone" /> : null}
            </View>
            <View style={styles.slotBtnRow}>
              {day.slots.map((slot) => (
                <Pressable
                  key={slot.id}
                  onPress={() => {
                    triggerSuccessHaptic();
                    onSelectSlot(slot.id);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.slotPickBtn,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <CalendarPlus size={13} color={colors.sage} />
                  <Text style={styles.slotPickText}>
                    {slot.mealType.charAt(0).toUpperCase() + slot.mealType.slice(1)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  fieldBlock: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    color: colors.ink,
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
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  chipActive: {
    backgroundColor: colors.sage,
    borderColor: colors.sage,
  },
  chipText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    color: colors.inkSecondary,
  },
  chipTextActive: {
    fontFamily: fonts.sansSemi,
    color: colors.surface,
  },
  safetyNotice: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.md,
    padding: 12,
    gap: 6,
    alignItems: 'flex-start',
  },
  safetyText: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.inkSecondary,
    lineHeight: 17,
  },
  dayRow: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 12,
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 13.5,
    color: colors.ink,
  },
  slotBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.sageTint,
  },
  slotPickText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.sage,
  },
});
