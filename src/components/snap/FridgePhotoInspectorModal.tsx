import React, { useMemo, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Eye,
  EyeOff,
  ScanSearch,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react-native';
import { DetectedFridgeIngredient } from '../../types/models';
import { colors, fonts, radii, shadows, spacing } from '../../theme/tokens';
import { triggerLightHaptic, triggerSelectionHaptic } from '../../services/haptics';
import { Badge } from '../ui/Primitives';
import { FadeSlideIn } from '../ui/Motion';

interface FridgePhotoInspectorModalProps {
  visible: boolean;
  photoUri?: string;
  photoWidth?: number;
  photoHeight?: number;
  ingredients: DetectedFridgeIngredient[];
  initialSelectedIndex?: number | null;
  onClose: () => void;
  onRemoveIngredient: (name: string) => void;
}

const BOX_PALETTE = [
  '#2D6A4F',
  '#D96B43',
  '#0F766E',
  '#B45309',
  '#4F46E5',
  '#BE185D',
  '#15803D',
  '#C2410C',
];

export function FridgePhotoInspectorModal({
  visible,
  photoUri,
  photoWidth,
  photoHeight,
  ingredients,
  initialSelectedIndex = null,
  onClose,
  onRemoveIngredient,
}: FridgePhotoInspectorModalProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(
    initialSelectedIndex ?? (ingredients.length > 0 ? 0 : null)
  );
  const [showAllLabels, setShowAllLabels] = useState(true);
  const [stageLayout, setStageLayout] = useState({ width: 0, height: 0 });
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: photoWidth || 4,
    h: photoHeight || 3,
  });

  // Compute exact rendered image rectangle inside `resizeMode="contain"` container
  const imageRect = useMemo(() => {
    const cw = stageLayout.width;
    const ch = stageLayout.height;
    if (cw <= 0 || ch <= 0) return { x: 0, y: 0, width: 0, height: 0 };
    const iw = photoWidth || naturalSize.w || 4;
    const ih = photoHeight || naturalSize.h || 3;
    const containerRatio = cw / ch;
    const imgRatio = iw / ih;

    if (imgRatio > containerRatio) {
      const renderW = cw;
      const renderH = cw / imgRatio;
      return { x: 0, y: (ch - renderH) / 2, width: renderW, height: renderH };
    }
    const renderH = ch;
    const renderW = ch * imgRatio;
    return { x: (cw - renderW) / 2, y: 0, width: renderW, height: renderH };
  }, [stageLayout, photoWidth, photoHeight, naturalSize]);

  const activeItem =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < ingredients.length
      ? ingredients[selectedIdx]
      : null;

  const boxedCount = ingredients.filter((i) => Array.isArray(i.box2d) && i.box2d.length === 4).length;

  const handleStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStageLayout({ width, height });
  };

  if (!photoUri) return null;

  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            style={styles.iconCircle}
            accessibilityLabel="Close photo inspector"
          >
            <X size={20} color={colors.surface} />
          </Pressable>

          <View style={styles.titleWrap}>
            <View style={styles.titlePill}>
              <ScanSearch size={13} color={colors.emeraldBg} />
              <Text style={styles.titleText}>AI Fridge Vision Map</Text>
            </View>
            <Text style={styles.subtitleText}>
              {boxedCount > 0
                ? `Tap any box on the photo to inspect (${ingredients.length} items)`
                : `${ingredients.length} items detected · Tap chips below`}
            </Text>
          </View>

          <Pressable
            onPress={() => {
              triggerSelectionHaptic();
              setShowAllLabels((v) => !v);
            }}
            style={styles.iconCircle}
            accessibilityLabel={showAllLabels ? 'Hide all labels' : 'Show all labels'}
          >
            {showAllLabels ? (
              <Eye size={18} color={colors.surface} />
            ) : (
              <EyeOff size={18} color="rgba(255,255,255,0.65)" />
            )}
          </Pressable>
        </View>

        {/* Interactive Annotated Photo Stage */}
        <View style={styles.stage} onLayout={handleStageLayout}>
          <Image
            source={{ uri: photoUri }}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            onLoad={(e) => {
              const src = e.nativeEvent?.source;
              if (src?.width && src?.height) {
                setNaturalSize({ w: src.width, h: src.height });
              }
            }}
          />

          {/* Pixel-aligned Bounding Boxes Overlay */}
          {imageRect.width > 0 && imageRect.height > 0 ? (
            <View
              pointerEvents="box-none"
              style={{
                position: 'absolute',
                left: imageRect.x,
                top: imageRect.y,
                width: imageRect.width,
                height: imageRect.height,
              }}
            >
              {ingredients.map((item, idx) => {
                if (!item.box2d) return null;
                const [ymin, xmin, ymax, xmax] = item.box2d;
                const top = (ymin / 1000) * imageRect.height;
                const left = (xmin / 1000) * imageRect.width;
                const height = Math.max(26, ((ymax - ymin) / 1000) * imageRect.height);
                const width = Math.max(26, ((xmax - xmin) / 1000) * imageRect.width);
                const isSelected = selectedIdx === idx;
                const accent = BOX_PALETTE[idx % BOX_PALETTE.length];

                return (
                  <Pressable
                    key={`${item.name}-${idx}`}
                    onPress={() => {
                      triggerLightHaptic();
                      setSelectedIdx(idx);
                    }}
                    style={[
                      styles.bbox,
                      {
                        top,
                        left,
                        width,
                        height,
                        borderColor: isSelected ? '#FFFFFF' : accent,
                        borderWidth: isSelected ? 2.5 : 1.75,
                        backgroundColor: isSelected
                          ? 'rgba(45, 106, 79, 0.24)'
                          : 'rgba(15, 23, 18, 0.12)',
                        zIndex: isSelected ? 30 : 10,
                      },
                    ]}
                  >
                    {/* Numbered Pin / Compact Label Tag */}
                    <View
                      style={[
                        styles.pinTag,
                        {
                          backgroundColor: isSelected ? colors.terracotta : accent,
                          top: top < 24 ? 4 : -13,
                        },
                      ]}
                    >
                      <Text style={styles.pinNumber}>{idx + 1}</Text>
                      {showAllLabels || isSelected ? (
                        <Text style={styles.pinLabel} numberOfLines={1}>
                          {item.name}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        {/* Bottom Interactive Inspection Drawer */}
        <View style={styles.bottomSheet}>
          {activeItem ? (
            <FadeSlideIn key={`${activeItem.name}-${selectedIdx}`} duration={240} distance={8}>
              <View style={styles.calloutCard}>
                <View style={styles.calloutTop}>
                  <View
                    style={[
                      styles.calloutNumberDot,
                      {
                        backgroundColor:
                          BOX_PALETTE[(selectedIdx ?? 0) % BOX_PALETTE.length],
                      },
                    ]}
                  >
                    <Text style={styles.calloutNumberText}>{(selectedIdx ?? 0) + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.calloutTitle}>{capitalize(activeItem.name)}</Text>
                    <Text style={styles.calloutNote}>
                      {activeItem.notes
                        ? activeItem.notes
                        : activeItem.box2d
                        ? 'Spotted directly in your fridge photo by Gemini Vision.'
                        : 'Detected in your current ingredient list.'}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      triggerLightHaptic();
                      onRemoveIngredient(activeItem.name);
                      setSelectedIdx(null);
                    }}
                    style={styles.removeBtn}
                    accessibilityLabel={`Remove ${activeItem.name}`}
                  >
                    <Trash2 size={14} color={colors.terracottaDark} />
                  </Pressable>
                </View>

                <View style={styles.calloutMetaRow}>
                  <Badge
                    label={
                      activeItem.confidence === 'high' ? 'High AI confidence' : 'Medium confidence'
                    }
                    tone={activeItem.confidence === 'high' ? 'emerald' : 'amber'}
                    icon={<Sparkles size={10} color={colors.emeraldText} />}
                  />
                  {activeItem.quantityHint ? (
                    <Badge label={`Est. ${activeItem.quantityHint}`} tone="stone" />
                  ) : null}
                  {activeItem.box2d ? (
                    <Badge label="Located on photo" tone="sage" />
                  ) : null}
                </View>
              </View>
            </FadeSlideIn>
          ) : (
            <View style={styles.emptyCallout}>
              <Text style={styles.emptyCalloutText}>
                Tap any highlighted box on the photo or chip below to see what AI identified.
              </Text>
            </View>
          )}

          {/* Horizontal Scrollable Ingredient Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {ingredients.map((item, idx) => {
              const active = selectedIdx === idx;
              const accent = BOX_PALETTE[idx % BOX_PALETTE.length];
              return (
                <Pressable
                  key={`chip-${item.name}-${idx}`}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setSelectedIdx(idx);
                  }}
                  style={[
                    styles.itemChip,
                    active && {
                      backgroundColor: colors.sage,
                      borderColor: colors.sage,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.chipDot,
                      { backgroundColor: active ? colors.surface : accent },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipDotText,
                        { color: active ? colors.sage : colors.surface },
                      ]}
                    >
                      {idx + 1}
                    </Text>
                  </View>
                  <Text style={[styles.itemChipText, active && { color: colors.surface }]}>
                    {item.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function capitalize(str: string): string {
  return str.replace(/\b\w/g, (c) => c.toUpperCase());
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#111513',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    gap: 10,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  titlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(45, 106, 79, 0.45)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  titleText: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.surface,
  },
  subtitleText: {
    fontFamily: fonts.sans,
    fontSize: 11,
    color: 'rgba(255,255,255,0.72)',
    marginTop: 4,
  },
  stage: {
    flex: 1,
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: '#0A0D0B',
  },
  bbox: {
    position: 'absolute',
    borderRadius: 10,
  },
  pinTag: {
    position: 'absolute',
    left: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radii.pill,
    maxWidth: 145,
    ...shadows.card,
  },
  pinNumber: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    color: colors.surface,
  },
  pinLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 10.5,
    color: colors.surface,
    textTransform: 'capitalize',
  },
  bottomSheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  calloutCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
    ...shadows.card,
  },
  calloutTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
  },
  calloutNumberDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  calloutNumberText: {
    fontFamily: fonts.sansBold,
    fontSize: 12.5,
    color: colors.surface,
  },
  calloutTitle: {
    fontFamily: fonts.editorial,
    fontSize: 18,
    color: colors.ink,
  },
  calloutNote: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.inkSecondary,
    lineHeight: 18,
    marginTop: 2,
  },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.terracottaTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  emptyCallout: {
    marginHorizontal: spacing.lg,
    padding: 12,
    borderRadius: radii.md,
    backgroundColor: colors.sageTint,
  },
  emptyCalloutText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    color: colors.sageDark,
    textAlign: 'center',
  },
  chipRow: {
    paddingHorizontal: spacing.lg,
    gap: 8,
    paddingVertical: 4,
  },
  itemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingLeft: 5,
    paddingRight: 11,
    paddingVertical: 5,
  },
  chipDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipDotText: {
    fontFamily: fonts.sansBold,
    fontSize: 10.5,
  },
  itemChipText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    color: colors.ink,
    textTransform: 'capitalize',
  },
});
