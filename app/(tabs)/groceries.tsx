import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Home,
  Plus,
  RotateCcw,
  Share2,
  ShoppingBasket,
  Trash2,
} from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import {
  GROCERY_AISLE_ORDER,
  GroceryCategory,
  GroceryItem,
} from '../../src/types/models';
import { estimateGroceryItemColesAud, formatAud } from '../../src/data/colesPrices';
import { formatQuantity } from '../../src/domain/unitNormalizer';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from '../../src/services/haptics';
import {
  Badge,
  BottomSheetModal,
  EditorialButton,
  EmptyState,
} from '../../src/components/ui/Primitives';

const MANUAL_UNITS = ['whole', 'g', 'ml', 'cup', 'can', 'bunch', 'package'];

export default function GroceriesScreen() {
  const groceryItems = useVegeprepStore((s) => s.groceryItems);
  const userPreferences = useVegeprepStore((s) => s.userPreferences);
  const toggleGroceryChecked = useVegeprepStore((s) => s.toggleGroceryChecked);
  const toggleGroceryPantry = useVegeprepStore((s) => s.toggleGroceryPantry);
  const addManualGroceryItem = useVegeprepStore((s) => s.addManualGroceryItem);
  const removeManualGroceryItem = useVegeprepStore((s) => s.removeManualGroceryItem);
  const clearCheckedGroceries = useVegeprepStore((s) => s.clearCheckedGroceries);
  const updatePreferences = useVegeprepStore((s) => s.updatePreferences);

  const [collapsedAisles, setCollapsedAisles] = useState<Record<string, boolean>>({});
  const [expandedItemIds, setExpandedItemIds] = useState<Record<string, boolean>>({});
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemUnit, setItemUnit] = useState('whole');
  const [itemCategory, setItemCategory] = useState<GroceryCategory>('Produce');

  const visibleItems = useMemo(() => {
    if (!userPreferences.hidePantryStaplesInGroceries) return groceryItems;
    return groceryItems.filter((item) => item.isManualItem || !item.isPantryStaple);
  }, [groceryItems, userPreferences.hidePantryStaplesInGroceries]);

  const pricedItems = useMemo(() => {
    return visibleItems.map((item) => {
      const price = estimateGroceryItemColesAud(item);
      return { item, estimatedAud: price.estimatedAud, shelfLabel: price.shelfLabel };
    });
  }, [visibleItems]);

  const groupedByAisle = useMemo(() => {
    const groups: Array<{
      category: GroceryCategory;
      items: typeof pricedItems;
      aisleAud: number;
    }> = [];
    for (const category of GROCERY_AISLE_ORDER) {
      const items = pricedItems.filter((entry) => entry.item.category === category);
      if (items.length > 0) {
        const aisleAud = items.reduce(
          (sum, e) => (e.item.alreadyHaveInPantry ? sum : sum + e.estimatedAud),
          0
        );
        groups.push({ category, items, aisleAud });
      }
    }
    return groups;
  }, [pricedItems]);

  const stats = useMemo(() => {
    const total = pricedItems.length;
    const completed = pricedItems.filter(
      (e) => e.item.checked || e.item.alreadyHaveInPantry
    ).length;
    const totalColesAud = pricedItems.reduce(
      (sum, e) => (e.item.alreadyHaveInPantry ? sum : sum + e.estimatedAud),
      0
    );
    const remainingColesAud = pricedItems.reduce(
      (sum, e) => (e.item.checked || e.item.alreadyHaveInPantry ? sum : sum + e.estimatedAud),
      0
    );
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      total,
      completed,
      remaining: total - completed,
      pct,
      totalColesAud,
      remainingColesAud,
    };
  }, [pricedItems]);

  const handleShareList = async () => {
    const lines: string[] = [
      `vegeprep Weekly Coles List (~${formatAud(stats.remainingColesAud)} AUD est.)`,
      '',
    ];
    for (const group of groupedByAisle) {
      const toBuy = group.items.filter(
        (e) => !e.item.checked && !e.item.alreadyHaveInPantry
      );
      if (toBuy.length === 0) continue;
      lines.push(`— ${group.category} —`);
      for (const { item, estimatedAud } of toBuy) {
        lines.push(
          `• ${item.displayName}: ${formatQuantity(item.totalQuantity, item.unit)} (~${formatAud(estimatedAud)})`
        );
      }
      lines.push('');
    }
    try {
      await Share.share({ message: lines.join('\n') });
    } catch {
      // Ignore cancel
    }
  };

  const handleAddManual = () => {
    if (!itemName.trim()) return;
    addManualGroceryItem(
      itemName.trim(),
      Math.max(0.25, parseFloat(itemQty) || 1),
      itemUnit,
      itemCategory
    );
    triggerSuccessHaptic();
    setItemName('');
    setItemQty('1');
    setAddModalOpen(false);
  };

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
            <Text style={styles.kicker}>COLES AU ESTIMATE · AUTO-SYNCED</Text>
            <Text style={styles.pageTitle}>Groceries</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={handleShareList}
              style={styles.iconBtn}
              accessibilityLabel="Share grocery list"
            >
              <Share2 size={18} color={colors.ink} />
            </Pressable>
            <EditorialButton
              label="Add Item"
              variant="primary"
              compact
              icon={<Plus size={14} color={colors.surface} />}
              onPress={() => {
                triggerSelectionHaptic();
                setAddModalOpen(true);
              }}
            />
          </View>
        </View>

        {/* Coles Budget & Cart Progress Card */}
        <View style={styles.progressCard}>
          <View style={styles.colesHeroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.colesKicker}>EST. COLES CHECKOUT (AUD)</Text>
              <Text style={styles.colesTotal}>{formatAud(stats.totalColesAud)}</Text>
              <Text style={styles.progressSub}>
                {formatAud(stats.remainingColesAud)} left to buy · {stats.remaining} of{' '}
                {stats.total} items remaining
              </Text>
            </View>
            <View style={styles.pctBadge}>
              <Text style={styles.progressPct}>{stats.pct}%</Text>
              <Text style={styles.pctSub}>done</Text>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${stats.pct}%` }]} />
          </View>

          <Text style={styles.helperHint}>
            Tap any item to see which meals use it & its Coles shelf price. Tap “Have” if it’s
            already in your kitchen to subtract it from your total.
          </Text>

          <View style={styles.toolbarRow}>
            <Pressable
              onPress={() => {
                triggerSelectionHaptic();
                updatePreferences({
                  hidePantryStaplesInGroceries: !userPreferences.hidePantryStaplesInGroceries,
                });
              }}
              style={[
                styles.toolPill,
                userPreferences.hidePantryStaplesInGroceries && styles.toolPillActive,
              ]}
            >
              {userPreferences.hidePantryStaplesInGroceries ? (
                <EyeOff size={13} color={colors.sage} />
              ) : (
                <Eye size={13} color={colors.inkSecondary} />
              )}
              <Text
                style={[
                  styles.toolPillText,
                  userPreferences.hidePantryStaplesInGroceries && { color: colors.sage },
                ]}
              >
                {userPreferences.hidePantryStaplesInGroceries
                  ? 'Oils & Spices Hidden'
                  : 'Hide Oils & Spices'}
              </Text>
            </Pressable>

            {stats.completed > 0 ? (
              <Pressable
                onPress={() => {
                  triggerLightHaptic();
                  clearCheckedGroceries();
                }}
                style={styles.toolPill}
              >
                <RotateCcw size={13} color={colors.inkSecondary} />
                <Text style={styles.toolPillText}>Reset Checks</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Aisle Sections */}
        {groupedByAisle.length === 0 ? (
          <EmptyState
            icon={<ShoppingBasket size={24} color={colors.sage} />}
            title="Your Coles basket is empty"
            subtitle="All days are currently closed or no active meals are scheduled. Reopen a day on the Plan tab or add manual items."
            action={
              <EditorialButton
                label="Add Manual Item"
                icon={<Plus size={15} color={colors.surface} />}
                onPress={() => setAddModalOpen(true)}
              />
            }
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {groupedByAisle.map(({ category, items, aisleAud }) => {
              const collapsed = Boolean(collapsedAisles[category]);
              const remainingInAisle = items.filter(
                (e) => !e.item.checked && !e.item.alreadyHaveInPantry
              ).length;

              return (
                <View key={category} style={styles.aisleCard}>
                  <Pressable
                    onPress={() => {
                      triggerSelectionHaptic();
                      setCollapsedAisles((prev) => ({ ...prev, [category]: !prev[category] }));
                    }}
                    style={styles.aisleHeader}
                  >
                    <View style={styles.aisleHeaderLeft}>
                      {collapsed ? (
                        <ChevronRight size={17} color={colors.sage} />
                      ) : (
                        <ChevronDown size={17} color={colors.sage} />
                      )}
                      <Text style={styles.aisleTitle}>{category}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.aislePrice}>{formatAud(aisleAud)}</Text>
                      <Badge
                        label={remainingInAisle === 0 ? 'Done' : `${remainingInAisle} left`}
                        tone={remainingInAisle === 0 ? 'emerald' : 'stone'}
                      />
                    </View>
                  </Pressable>

                  {!collapsed ? (
                    <View style={styles.aisleList}>
                      {items.map(({ item, estimatedAud, shelfLabel }, idx) => {
                        const isDone = item.checked || item.alreadyHaveInPantry;
                        const expanded = Boolean(expandedItemIds[item.id]);

                        return (
                          <View
                            key={item.id}
                            style={[styles.itemWrap, idx > 0 && styles.itemDivider]}
                          >
                            <View style={styles.itemRow}>
                              <Pressable
                                onPress={() => {
                                  triggerLightHaptic();
                                  toggleGroceryChecked(item.id);
                                }}
                                style={[styles.checkbox, isDone && styles.checkboxChecked]}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: isDone }}
                              >
                                {isDone ? (
                                  <Check size={14} color={colors.surface} strokeWidth={3} />
                                ) : null}
                              </Pressable>

                              <Pressable
                                onPress={() =>
                                  setExpandedItemIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                style={styles.itemMain}
                              >
                                <View style={styles.itemTitleRow}>
                                  <Text
                                    style={[styles.itemName, isDone && styles.itemNameDone]}
                                    numberOfLines={1}
                                  >
                                    {item.displayName}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.itemPriceTag,
                                      item.alreadyHaveInPantry && styles.itemNameDone,
                                    ]}
                                  >
                                    ~{formatAud(estimatedAud)}
                                  </Text>
                                </View>
                                <Text style={styles.itemQty}>
                                  {formatQuantity(item.totalQuantity, item.unit)}
                                  {item.sourceRecipes.length > 0
                                    ? ` · ${item.sourceRecipes.length} ${
                                        item.sourceRecipes.length === 1 ? 'meal' : 'meals'
                                      }`
                                    : ' · Added manually'}
                                </Text>
                              </Pressable>

                              {item.isManualItem ? (
                                <Pressable
                                  onPress={() => {
                                    triggerLightHaptic();
                                    removeManualGroceryItem(item.id);
                                  }}
                                  style={styles.pantryBtn}
                                  accessibilityLabel="Remove manual item"
                                >
                                  <Trash2 size={15} color={colors.mutedText} />
                                </Pressable>
                              ) : (
                                <Pressable
                                  onPress={() => {
                                    triggerSelectionHaptic();
                                    toggleGroceryPantry(item.id);
                                  }}
                                  style={[
                                    styles.pantryBtn,
                                    item.alreadyHaveInPantry && styles.pantryBtnActive,
                                  ]}
                                  accessibilityLabel="Mark as already have at home"
                                >
                                  <Home
                                    size={13}
                                    color={
                                      item.alreadyHaveInPantry ? colors.sage : colors.mutedText
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.pantryBtnText,
                                      item.alreadyHaveInPantry && { color: colors.sage },
                                    ]}
                                  >
                                    {item.alreadyHaveInPantry ? 'At Home' : 'Have'}
                                  </Text>
                                </Pressable>
                              )}
                            </View>

                            {expanded ? (
                              <View style={styles.provenanceBox}>
                                <Text style={styles.shelfPriceLine}>Coles shelf ref: {shelfLabel}</Text>
                                {item.sourceRecipes.map((src, sIdx) => (
                                  <Text
                                    key={`${src.recipeId}-${src.dayOfWeek}-${sIdx}`}
                                    style={styles.provenanceLine}
                                  >
                                    • {src.dayOfWeek}: {src.recipeTitle} (
                                    {formatQuantity(src.quantityContribution, item.unit)})
                                  </Text>
                                ))}
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Add Manual Item Sheet */}
      <BottomSheetModal
        visible={addModalOpen}
        title="Add Grocery Item"
        subtitle="Manual items stay pinned even when your weekly plan changes."
        onClose={() => setAddModalOpen(false)}
      >
        <View style={{ gap: spacing.md }}>
          <View style={{ gap: 6 }}>
            <Text style={styles.formLabel}>Item Name</Text>
            <TextInput
              value={itemName}
              onChangeText={setItemName}
              placeholder="e.g., Oat Milk, Sourdough Loaf, Blueberries"
              placeholderTextColor={colors.mutedText}
              style={styles.input}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ width: 90, gap: 6 }}>
              <Text style={styles.formLabel}>Quantity</Text>
              <TextInput
                value={itemQty}
                onChangeText={setItemQty}
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.formLabel}>Unit</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {MANUAL_UNITS.map((u) => {
                  const active = itemUnit === u;
                  return (
                    <Pressable
                      key={u}
                      onPress={() => setItemUnit(u)}
                      style={[styles.unitChip, active && styles.unitChipActive]}
                    >
                      <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                        {u}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={styles.formLabel}>Aisle Category</Text>
            <View style={styles.catWrap}>
              {GROCERY_AISLE_ORDER.map((cat) => {
                const active = itemCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setItemCategory(cat)}
                    style={[styles.unitChip, active && styles.unitChipActive]}
                  >
                    <Text style={[styles.unitChipText, active && styles.unitChipTextActive]}>
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <EditorialButton
            label="Add to Grocery List"
            variant="primary"
            icon={<Plus size={16} color={colors.surface} />}
            disabled={!itemName.trim()}
            onPress={handleAddManual}
          />
        </View>
      </BottomSheetModal>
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
    gap: spacing.sm,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 11,
    ...shadows.card,
  },
  colesHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  colesKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: colors.emeraldText,
  },
  colesTotal: {
    fontFamily: fonts.editorial,
    fontSize: 28,
    color: colors.ink,
    marginTop: 1,
  },
  progressSub: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.mutedText,
    marginTop: 2,
  },
  pctBadge: {
    backgroundColor: colors.sageTint,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  progressPct: {
    fontFamily: fonts.sansBold,
    fontSize: 18,
    color: colors.sage,
  },
  pctSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 10.5,
    color: colors.sageDark,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.stoneLight,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: colors.sage,
  },
  helperHint: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    color: colors.mutedText,
    lineHeight: 16,
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toolPillActive: {
    backgroundColor: colors.sageTint,
    borderColor: colors.sageSoft,
  },
  toolPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  aisleCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  aisleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    backgroundColor: colors.surfaceWarm,
  },
  aisleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  aisleTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13.5,
    color: colors.ink,
  },
  aislePrice: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.emeraldText,
  },
  aisleList: {
    paddingHorizontal: spacing.md,
  },
  itemWrap: {
    paddingVertical: 12,
  },
  itemDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.sage,
    borderColor: colors.sage,
  },
  itemMain: {
    flex: 1,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  itemName: {
    flex: 1,
    fontFamily: fonts.sansSemi,
    fontSize: 14.5,
    color: colors.ink,
  },
  itemPriceTag: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.emeraldText,
  },
  itemNameDone: {
    color: colors.mutedText,
    textDecorationLine: 'line-through',
  },
  itemQty: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 2,
  },
  pantryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pantryBtnActive: {
    backgroundColor: colors.sageTint,
    borderColor: colors.sageSoft,
  },
  pantryBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    color: colors.mutedText,
  },
  provenanceBox: {
    marginTop: 10,
    marginLeft: 36,
    padding: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.canvas,
    borderLeftWidth: 2,
    borderLeftColor: colors.sageSoft,
    gap: 4,
  },
  shelfPriceLine: {
    fontFamily: fonts.sansBold,
    fontSize: 11.5,
    color: colors.emeraldText,
    marginBottom: 2,
  },
  provenanceLine: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  formLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    color: colors.ink,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.ink,
  },
  unitChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  unitChipActive: {
    backgroundColor: colors.sage,
    borderColor: colors.sage,
  },
  unitChipText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  unitChipTextActive: {
    fontFamily: fonts.sansSemi,
    color: colors.surface,
  },
  catWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
});
