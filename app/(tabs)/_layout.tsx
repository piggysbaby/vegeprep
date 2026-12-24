import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Camera,
  ShoppingBasket,
} from 'lucide-react-native';
import { colors, fonts, shadows } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import { triggerSelectionHaptic } from '../../src/services/haptics';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const groceryItems = useVegeprepStore((s) => s.groceryItems);
  const hidePantry = useVegeprepStore((s) => s.userPreferences.hidePantryStaplesInGroceries);

  const remainingGroceries = groceryItems.filter((item) => {
    if (hidePantry && item.isPantryStaple && !item.isManualItem) return false;
    return !item.checked && !item.alreadyHaveInPantry;
  }).length;

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 10 : 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: colors.sage,
        tabBarInactiveTintColor: colors.mutedText,
        tabBarStyle: {
          backgroundColor: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.90)' : colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 66 + bottomPad,
          paddingTop: 7,
          paddingBottom: bottomPad,
          ...(Platform.OS === 'web'
            ? ({
                backdropFilter: 'blur(18px) saturate(160%)',
                WebkitBackdropFilter: 'blur(18px) saturate(160%)',
                boxShadow: '0 -8px 24px rgba(30, 32, 29, 0.05)',
              } as object)
            : shadows.card),
        },
        tabBarLabelStyle: {
          fontFamily: fonts.sansSemi,
          fontSize: 11,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Plan',
          tabBarIcon: ({ color, focused }) => (
            <CalendarDays size={22} color={color} strokeWidth={focused ? 2.3 : 1.9} />
          ),
        }}
      />
      <Tabs.Screen
        name="recipes"
        options={{
          title: 'Recipes',
          tabBarIcon: ({ color, focused }) => (
            <BookOpen size={22} color={color} strokeWidth={focused ? 2.3 : 1.9} />
          ),
        }}
      />
      <Tabs.Screen
        name="snap"
        options={{
          title: 'Snap Fridge',
          tabBarLabel: () => null,
          tabBarButton: (props) => {
            const focused = props.accessibilityState?.selected;
            return (
              <View style={styles.centerSlot}>
                <Pressable
                  onPress={(e) => {
                    triggerSelectionHaptic();
                    props.onPress?.(e);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Snap Fridge"
                  style={({ pressed }) => [
                    styles.fabButton,
                    focused && styles.fabButtonActive,
                    pressed && { transform: [{ scale: 0.95 }] },
                  ]}
                >
                  <Camera size={24} color={colors.surface} strokeWidth={2.2} />
                </Pressable>
                <Text style={[styles.fabLabel, focused && styles.fabLabelActive]}>
                  Snap Fridge
                </Text>
              </View>
            );
          },
        }}
      />
      <Tabs.Screen
        name="groceries"
        options={{
          title: 'Groceries',
          tabBarIcon: ({ color, focused }) => (
            <View>
              <ShoppingBasket size={22} color={color} strokeWidth={focused ? 2.3 : 1.9} />
              {remainingGroceries > 0 ? (
                <View style={styles.badgeDot}>
                  <Text style={styles.badgeDotText}>
                    {remainingGroceries > 99 ? '99' : remainingGroceries}
                  </Text>
                </View>
              ) : null}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
          tabBarIcon: ({ color, focused }) => (
            <BarChart3 size={22} color={color} strokeWidth={focused ? 2.3 : 1.9} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  centerSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    borderWidth: 4,
    borderColor: colors.canvas,
    ...shadows.fab,
  },
  fabButtonActive: {
    backgroundColor: colors.terracotta,
  },
  fabLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 10.5,
    color: colors.sage,
    marginTop: 2,
  },
  fabLabelActive: {
    color: colors.terracottaDark,
  },
  badgeDot: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.terracotta,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  badgeDotText: {
    fontFamily: fonts.sansBold,
    fontSize: 9.5,
    color: colors.surface,
  },
});
