import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import {
  BookmarkPlus,
  CalendarPlus,
  Camera,
  Check,
  Image as ImageIcon,
  KeyRound,
  Leaf,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../src/theme/tokens';
import { useVegeprepStore } from '../../src/store/useVegeprepStore';
import { DetectedFridgeIngredient, Recipe } from '../../src/types/models';
import { resolveRecipeImageSource } from '../../src/data/recipeImages';
import { estimateRecipeCostAud, formatAud } from '../../src/data/colesPrices';
import {
  analyzeFridgePhotoAndSuggestRecipes,
  isLiveGeminiConfigured,
  SAMPLE_FRIDGE_PRESETS,
} from '../../src/services/geminiService';
import { checkTextIsVegetarian } from '../../src/domain/vegetarianGuard';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/services/haptics';
import { Badge, EditorialButton } from '../../src/components/ui/Primitives';
import { ScheduleRecipeSheet } from '../../src/components/recipes/RecipeModals';
import { GeminiSetupModal } from '../../src/components/ai/GeminiSetupModal';

export default function SnapFridgeScreen() {
  const router = useRouter();
  const cameraRef = useRef<CameraView | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const recipes = useVegeprepStore((s) => s.recipes);
  const weeklyPlan = useVegeprepStore((s) => s.weeklyPlan);
  const userPreferences = useVegeprepStore((s) => s.userPreferences);
  const lastFridgeScan = useVegeprepStore((s) => s.lastFridgeScan);
  const geminiApiKey = useVegeprepStore((s) => s.geminiApiKey);
  const setLastFridgeScan = useVegeprepStore((s) => s.setLastFridgeScan);
  const saveAiRecipe = useVegeprepStore((s) => s.saveAiRecipe);
  const assignRecipeToSlot = useVegeprepStore((s) => s.assignRecipeToSlot);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [customIngredient, setCustomIngredient] = useState('');
  const [guardWarning, setGuardWarning] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [recipeToSchedule, setRecipeToSchedule] = useState<Recipe | null>(null);
  const [apiSetupOpen, setApiSetupOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const liveAiReady = Boolean(geminiApiKey) || isLiveGeminiConfigured();

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  };

  const runAnalysis = async (params: {
    base64Image?: string;
    mimeType?: string;
    photoUri?: string;
    manualIngredients?: DetectedFridgeIngredient[];
  }) => {
    setAnalyzing(true);
    setGuardWarning(null);
    try {
      const result = await analyzeFridgePhotoAndSuggestRecipes({
        ...params,
        preferences: userPreferences,
        existingRecipes: recipes,
      });
      setLastFridgeScan(result);
      triggerSuccessHaptic();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleOpenCamera = async () => {
    if (Platform.OS === 'web') {
      await handlePickFromLibrary();
      return;
    }
    if (!cameraPermission?.granted) {
      const perm = await requestCameraPermission();
      if (!perm.granted) {
        showToast('Camera permission needed — you can pick a photo from Library instead.');
        return;
      }
    }
    setCameraOpen(true);
  };

  const handleSnapPhoto = async () => {
    if (!cameraRef.current) return;
    try {
      triggerLightHaptic();
      const photo = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.72,
      });
      setCameraOpen(false);
      if (photo) {
        await runAnalysis({
          base64Image: photo.base64 ?? undefined,
          mimeType: 'image/jpeg',
          photoUri: photo.uri,
        });
      }
    } catch {
      setCameraOpen(false);
      showToast('Could not capture photo — try picking from your library.');
    }
  };

  const handlePickFromLibrary = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.72,
        base64: true,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        await runAnalysis({
          base64Image: asset.base64 ?? undefined,
          mimeType: asset.mimeType ?? 'image/jpeg',
          photoUri: asset.uri,
        });
      }
    } catch {
      showToast('Could not open photo library.');
    }
  };

  const handleAddCustomIngredient = async () => {
    const trimmed = customIngredient.trim();
    if (!trimmed) return;
    const violations = checkTextIsVegetarian(trimmed);
    if (violations.length > 0) {
      setGuardWarning(`Skipped "${trimmed}" — vegeprep is 100% vegetarian.`);
      return;
    }
    setGuardWarning(null);
    setCustomIngredient('');
    const current = lastFridgeScan?.detectedIngredients ?? [];
    const updated: DetectedFridgeIngredient[] = [
      ...current,
      { name: trimmed.toLowerCase(), confidence: 'high' },
    ];
    await runAnalysis({
      manualIngredients: updated,
      photoUri: lastFridgeScan?.photoUri,
    });
  };

  const handleRemoveIngredient = async (nameToRemove: string) => {
    if (!lastFridgeScan) return;
    const updated = lastFridgeScan.detectedIngredients.filter((i) => i.name !== nameToRemove);
    if (updated.length === 0) {
      setLastFridgeScan(null);
      return;
    }
    await runAnalysis({
      manualIngredients: updated,
      photoUri: lastFridgeScan.photoUri,
    });
  };

  if (cameraOpen && Platform.OS !== 'web') {
    return (
      <View style={styles.cameraFullscreen}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
        <SafeAreaView style={styles.cameraOverlay} edges={['top', 'bottom']}>
          <View style={styles.cameraTopBar}>
            <Pressable onPress={() => setCameraOpen(false)} style={styles.cameraCloseBtn}>
              <X size={20} color={colors.surface} />
            </Pressable>
            <View style={styles.cameraPill}>
              <Leaf size={13} color={colors.emeraldBg} />
              <Text style={styles.cameraPillText}>Point at open fridge or counter</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>
          <View style={styles.cameraBottomBar}>
            <Pressable onPress={handleSnapPhoto} style={styles.shutterOuter}>
              <View style={styles.shutterInner} />
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerBlock}>
          <View style={styles.kickerRow}>
            <Sparkles size={14} color={colors.sage} />
            <Text style={styles.kicker}>
              {liveAiReady
                ? 'GEMINI VISION + NANO BANANA ACTIVE'
                : 'SMART FRIDGE DISCOVERY · 100% VEGETARIAN'}
            </Text>
          </View>
          <Text style={styles.pageTitle}>Snap Your Fridge</Text>
          <Text style={styles.subtitle}>
            Take a photo of your fridge or tap a sample below to find vegetarian dishes using what
            you already have.
          </Text>
        </View>

        {/* 1-Tap Gemini & Nano Banana API Setup Card */}
        <Pressable
          onPress={() => {
            triggerSelectionHaptic();
            setApiSetupOpen(true);
          }}
          style={({ pressed }) => [
            styles.apiBannerCard,
            liveAiReady && styles.apiBannerCardLive,
            pressed && { opacity: 0.88 },
          ]}
        >
          <View style={styles.apiBannerIcon}>
            <KeyRound size={17} color={liveAiReady ? colors.sage : colors.terracottaDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.apiBannerTitle}>
              {liveAiReady
                ? 'Gemini Vision & Nano Banana Connected'
                : 'Connect Gemini & Nano Banana API'}
            </Text>
            <Text style={styles.apiBannerSub}>
              {liveAiReady
                ? 'Live photo scanning & AI dish photography are active · Tap to manage'
                : 'Tap to add your free Google AI Studio key for live fridge vision & dish photos'}
            </Text>
          </View>
          <Badge label={liveAiReady ? 'Live' : 'Setup'} tone={liveAiReady ? 'emerald' : 'terracotta'} />
        </Pressable>

        {/* Hero Capture Card */}
        <View style={styles.captureCard}>
          {lastFridgeScan?.photoUri ? (
            <Image source={{ uri: lastFridgeScan.photoUri }} style={styles.capturedPreview} />
          ) : (
            <View style={styles.captureVisual}>
              <View style={styles.captureIconRing}>
                <Camera size={32} color={colors.sage} />
              </View>
              <Text style={styles.captureHeading}>Zero food waste, zero guesswork</Text>
              <Text style={styles.captureSub}>
                Detects produce, tofu, eggs, dairy, herbs & grains. Automatically ignores any
                non-vegetarian items.
              </Text>
            </View>
          )}

          <View style={styles.captureActions}>
            <EditorialButton
              label={Platform.OS === 'web' ? 'Upload Fridge Photo' : 'Take Fridge Photo'}
              variant="primary"
              icon={<Camera size={16} color={colors.surface} />}
              onPress={handleOpenCamera}
              style={{ flex: 1 }}
            />
            <EditorialButton
              label="Library"
              variant="secondary"
              icon={<ImageIcon size={16} color={colors.ink} />}
              onPress={handlePickFromLibrary}
            />
          </View>
        </View>

        {/* Instant Sample Fridge Presets */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionLabel}>OR TRY A SAMPLE FRIDGE SCAN</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingRight: spacing.lg }}
          >
            {SAMPLE_FRIDGE_PRESETS.map((preset) => (
              <Pressable
                key={preset.id}
                onPress={() => {
                  triggerSelectionHaptic();
                  void runAnalysis({ manualIngredients: preset.ingredients });
                }}
                style={({ pressed }) => [styles.presetCard, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.presetTitle}>{preset.label}</Text>
                <Text style={styles.presetSub} numberOfLines={2}>
                  {preset.subtitle}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Loading State */}
        {analyzing ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="large" color={colors.sage} />
            <Text style={styles.loadingTitle}>Identifying vegetarian ingredients...</Text>
            <Text style={styles.loadingSub}>
              Matching high-variety dishes & checking your dietary preferences
            </Text>
          </View>
        ) : null}

        {toast ? (
          <View style={styles.toastBanner}>
            <Check size={15} color={colors.sage} />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}

        {/* Scan Results */}
        {!analyzing && lastFridgeScan ? (
          <View style={{ gap: spacing.lg }}>
            {lastFridgeScan.notice ? (
              <View style={styles.noticeCard}>
                <Text style={styles.noticeText}>{lastFridgeScan.notice}</Text>
              </View>
            ) : null}

            {/* Detected Ingredients Editor */}
            <View style={styles.detectedCard}>
              <View style={styles.detectedHeader}>
                <Text style={styles.detectedTitle}>
                  Detected Vegetarian Ingredients ({lastFridgeScan.detectedIngredients.length})
                </Text>
                <Pressable
                  onPress={() => setLastFridgeScan(null)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <RefreshCw size={13} color={colors.mutedText} />
                  <Text style={styles.resetText}>Clear</Text>
                </Pressable>
              </View>

              <View style={styles.chipWrap}>
                {lastFridgeScan.detectedIngredients.map((item) => (
                  <View key={item.name} style={styles.ingChip}>
                    <Text style={styles.ingChipText}>
                      {item.name}
                      {item.quantityHint ? ` · ${item.quantityHint}` : ''}
                    </Text>
                    <Pressable
                      onPress={() => void handleRemoveIngredient(item.name)}
                      hitSlop={6}
                    >
                      <X size={13} color={colors.sageDark} />
                    </Pressable>
                  </View>
                ))}
              </View>

              <View style={styles.addIngRow}>
                <TextInput
                  value={customIngredient}
                  onChangeText={setCustomIngredient}
                  onSubmitEditing={() => void handleAddCustomIngredient()}
                  placeholder="Add an ingredient (e.g., broccoli, paneer)..."
                  placeholderTextColor={colors.mutedText}
                  style={styles.addIngInput}
                />
                <Pressable
                  onPress={() => void handleAddCustomIngredient()}
                  style={styles.addIngBtn}
                >
                  <Plus size={18} color={colors.surface} />
                </Pressable>
              </View>
              {guardWarning ? <Text style={styles.guardWarning}>{guardWarning}</Text> : null}
            </View>

            {/* Suggested Vegetarian Recipes */}
            <View style={{ gap: spacing.md }}>
              <Text style={styles.resultsHeading}>Recommended Strictly Vegetarian Dishes</Text>
              {lastFridgeScan.suggestedRecipes.map((item) => {
                const { recipe, matchedIngredients, missingCoreIngredients, matchPercentage } = item;
                const isAlreadyInLibrary =
                  recipes.some((r) => r.id === recipe.id) || savedIds[recipe.id];

                return (
                  <View key={recipe.id} style={styles.suggestionCard}>
                    <Pressable
                      onPress={() => {
                        if (!isAlreadyInLibrary) {
                          saveAiRecipe(recipe);
                          setSavedIds((prev) => ({ ...prev, [recipe.id]: true }));
                        }
                        router.push(`/recipe/${recipe.id}`);
                      }}
                    >
                      <Image
                        source={resolveRecipeImageSource(recipe.imageUrl)}
                        style={styles.suggestionPhoto}
                      />
                    </Pressable>

                    <View style={styles.suggestionBody}>
                      <View style={styles.suggestionTopRow}>
                        <Badge label={`${matchPercentage}% Match`} tone="emerald" />
                        <Badge label={recipe.cuisine} tone="sage" />
                        <Badge
                          label={`~${formatAud(estimateRecipeCostAud(recipe).perServingAud)}/serv`}
                          tone="stone"
                        />
                      </View>

                      <Text style={styles.suggestionTitle}>{recipe.title}</Text>
                      <Text style={styles.suggestionDesc}>{recipe.description}</Text>

                      {matchedIngredients.length > 0 ? (
                        <Text style={styles.matchList}>
                          <Text style={styles.matchListBold}>Uses from fridge: </Text>
                          {matchedIngredients.join(', ')}
                        </Text>
                      ) : null}

                      {missingCoreIngredients.length > 0 ? (
                        <Text style={styles.missingList}>
                          <Text style={styles.missingListBold}>Need to grab: </Text>
                          {missingCoreIngredients.join(', ')}
                        </Text>
                      ) : null}

                      <View style={styles.suggestionActions}>
                        <EditorialButton
                          label={isAlreadyInLibrary ? 'Saved' : 'Save Recipe'}
                          variant={isAlreadyInLibrary ? 'stone' : 'secondary'}
                          compact
                          icon={
                            isAlreadyInLibrary ? (
                              <Check size={14} color={colors.sage} />
                            ) : (
                              <BookmarkPlus size={14} color={colors.ink} />
                            )
                          }
                          onPress={() => {
                            if (!isAlreadyInLibrary) {
                              saveAiRecipe(recipe);
                              setSavedIds((prev) => ({ ...prev, [recipe.id]: true }));
                              triggerSuccessHaptic();
                              showToast(`Saved "${recipe.title}" to Recipes`);
                            }
                          }}
                          style={{ flex: 1 }}
                        />
                        <EditorialButton
                          label="Add to Plan"
                          variant="primary"
                          compact
                          icon={<CalendarPlus size={14} color={colors.surface} />}
                          onPress={() => {
                            if (!isAlreadyInLibrary) {
                              saveAiRecipe(recipe);
                              setSavedIds((prev) => ({ ...prev, [recipe.id]: true }));
                            }
                            setRecipeToSchedule(recipe);
                          }}
                          style={{ flex: 1.2 }}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <ScheduleRecipeSheet
        visible={Boolean(recipeToSchedule)}
        recipe={recipeToSchedule}
        plan={weeklyPlan}
        onClose={() => setRecipeToSchedule(null)}
        onSelectSlot={(slotId) => {
          if (!recipeToSchedule) return;
          assignRecipeToSlot(slotId, recipeToSchedule.id);
          triggerSuccessHaptic();
          showToast(`Scheduled "${recipeToSchedule.title}" · Coles groceries synced`);
        }}
      />

      <GeminiSetupModal visible={apiSetupOpen} onClose={() => setApiSetupOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  apiBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: colors.terracottaTint,
    borderWidth: 1,
    borderColor: colors.terracottaBorder,
    borderRadius: radii.lg,
    padding: 13,
  },
  apiBannerCardLive: {
    backgroundColor: colors.sageTint,
    borderColor: colors.sageSoft,
  },
  apiBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  apiBannerTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13.5,
    color: colors.ink,
  },
  apiBannerSub: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    color: colors.inkSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 42,
    gap: spacing.lg,
  },
  headerBlock: {
    gap: 4,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  captureCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  captureVisual: {
    alignItems: 'center',
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    paddingVertical: 26,
    paddingHorizontal: spacing.lg,
    gap: 8,
  },
  captureIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.sageTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  captureHeading: {
    fontFamily: fonts.editorialSemi,
    fontSize: 18,
    color: colors.ink,
    textAlign: 'center',
  },
  captureSub: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.mutedText,
    textAlign: 'center',
    lineHeight: 18,
  },
  capturedPreview: {
    width: '100%',
    height: 190,
    borderRadius: radii.lg,
    backgroundColor: colors.stone,
  },
  captureActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: colors.mutedText,
  },
  presetCard: {
    width: 220,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    gap: 4,
  },
  presetTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 13.5,
    color: colors.ink,
  },
  presetSub: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    lineHeight: 17,
  },
  loadingCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
    gap: 10,
  },
  loadingTitle: {
    fontFamily: fonts.editorialSemi,
    fontSize: 18,
    color: colors.ink,
  },
  loadingSub: {
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.mutedText,
    textAlign: 'center',
  },
  toastBanner: {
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
    fontSize: 12.5,
    color: colors.sageDark,
    flex: 1,
  },
  noticeCard: {
    backgroundColor: colors.amberBg,
    borderRadius: radii.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  noticeText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.amberText,
    lineHeight: 17,
  },
  detectedCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  detectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detectedTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 13.5,
    color: colors.ink,
  },
  resetText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: colors.mutedText,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  ingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.sageTint,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  ingChipText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.sageDark,
  },
  addIngRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  addIngInput: {
    flex: 1,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: fonts.sans,
    fontSize: 13.5,
    color: colors.ink,
  },
  addIngBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardWarning: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.dangerText,
  },
  resultsHeading: {
    fontFamily: fonts.editorial,
    fontSize: 21,
    color: colors.ink,
  },
  suggestionCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  suggestionPhoto: {
    width: '100%',
    aspectRatio: 4 / 2.5,
    backgroundColor: colors.stone,
  },
  suggestionBody: {
    padding: spacing.lg,
    gap: 8,
  },
  suggestionTopRow: {
    flexDirection: 'row',
    gap: 8,
  },
  suggestionTitle: {
    fontFamily: fonts.editorial,
    fontSize: 19,
    color: colors.ink,
  },
  suggestionDesc: {
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkSecondary,
  },
  matchList: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.sageDark,
    lineHeight: 18,
  },
  matchListBold: {
    fontFamily: fonts.sansBold,
  },
  missingList: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.mutedText,
    lineHeight: 18,
  },
  missingListBold: {
    fontFamily: fonts.sansSemi,
    color: colors.inkSecondary,
  },
  suggestionActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: 6,
  },
  cameraFullscreen: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  cameraTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cameraCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  cameraPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    color: colors.surface,
  },
  cameraBottomBar: {
    alignItems: 'center',
    paddingBottom: 20,
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.surface,
  },
});
