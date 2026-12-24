import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CheckCircle2, ExternalLink, KeyRound, Sparkles, Trash2 } from 'lucide-react-native';
import { colors, fonts, radii, spacing } from '../../theme/tokens';
import { useVegeprepStore } from '../../store/useVegeprepStore';
import {
  getGeminiKeySource,
  isLiveGeminiConfigured,
  testGeminiConnection,
} from '../../services/geminiService';
import { triggerLightHaptic, triggerSuccessHaptic } from '../../services/haptics';
import { Badge, BottomSheetModal, EditorialButton } from '../ui/Primitives';

export function GeminiSetupModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const savedKey = useVegeprepStore((s) => s.geminiApiKey);
  const setGeminiApiKey = useVegeprepStore((s) => s.setGeminiApiKey);

  const [draftKey, setDraftKey] = useState(savedKey);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  React.useEffect(() => {
    if (visible) {
      setDraftKey(savedKey);
      setStatus(null);
    }
  }, [visible, savedKey]);

  const keySource = getGeminiKeySource();
  const isLive = isLiveGeminiConfigured();

  const handleTestAndSave = async () => {
    const cleaned = draftKey.trim();
    if (!cleaned) {
      setStatus({ ok: false, message: 'Paste your Gemini API key from Google AI Studio first.' });
      return;
    }
    setTesting(true);
    setStatus(null);
    try {
      const result = await testGeminiConnection(cleaned);
      setStatus(result);
      if (result.ok) {
        setGeminiApiKey(cleaned);
        triggerSuccessHaptic();
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Connect Gemini & Nano Banana"
      subtitle="Unlock live fridge photo scanning, AI dish photography & open-ended recipe Q&A"
      onClose={onClose}
    >
      {/* Current Status */}
      <View style={styles.statusBanner}>
        <Badge
          label={
            isLive
              ? keySource === 'env'
                ? 'Active via Vercel Env'
                : 'Active on This Device'
              : 'Smart Offline Mode'
          }
          tone={isLive ? 'emerald' : 'amber'}
          icon={<Sparkles size={11} color={isLive ? colors.emeraldText : colors.amberText} />}
        />
        <Text style={styles.statusBody}>
          {isLive
            ? 'Live Gemini Helium (vision & recipe chat) and Nano Banana 2.1 (dish photos) are ready!'
            : 'The app already works offline with 105+ recipes. Add a free Google AI Studio key below to turn on live camera vision & Nano Banana dish photos.'}
        </Text>
      </View>

      {/* Easy 3-step phone instructions */}
      <View style={styles.stepsCard}>
        <Text style={styles.stepsTitle}>Quick 1-minute setup (works on your phone):</Text>
        <Text style={styles.stepLine}>1. Tap the button below to open Google AI Studio.</Text>
        <Text style={styles.stepLine}>2. Tap “Create API key” and copy the key.</Text>
        <Text style={styles.stepLine}>
          3. Paste it here and tap “Test & Save” (stored privately on your phone only).
        </Text>
        <Pressable
          onPress={() => void Linking.openURL('https://aistudio.google.com/apikey')}
          style={styles.linkBtn}
        >
          <ExternalLink size={14} color={colors.sage} />
          <Text style={styles.linkBtnText}>Get Free Key at Google AI Studio</Text>
        </Pressable>
      </View>

      {/* API Key Input */}
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Gemini API Key</Text>
        <View style={styles.inputRow}>
          <KeyRound size={16} color={colors.mutedText} />
          <TextInput
            value={draftKey}
            onChangeText={setDraftKey}
            placeholder="AIzaSy..."
            placeholderTextColor={colors.mutedText}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            style={styles.input}
          />
        </View>
      </View>

      {status ? (
        <View style={[styles.feedbackBox, status.ok ? styles.feedbackOk : styles.feedbackErr]}>
          <CheckCircle2
            size={15}
            color={status.ok ? colors.emeraldText : colors.dangerText}
          />
          <Text
            style={[
              styles.feedbackText,
              { color: status.ok ? colors.emeraldText : colors.dangerText },
            ]}
          >
            {status.message}
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {savedKey ? (
          <EditorialButton
            label="Remove"
            variant="stone"
            icon={<Trash2 size={14} color={colors.inkSecondary} />}
            onPress={() => {
              triggerLightHaptic();
              setGeminiApiKey('');
              setDraftKey('');
              setStatus({ ok: true, message: 'Key removed from this device.' });
            }}
          />
        ) : null}
        <EditorialButton
          label={testing ? 'Testing Connection...' : 'Test & Save Key'}
          variant="primary"
          disabled={testing}
          icon={
            testing ? (
              <ActivityIndicator size="small" color={colors.surface} />
            ) : (
              <Sparkles size={15} color={colors.surface} />
            )
          }
          onPress={() => void handleTestAndSave()}
          style={{ flex: 1 }}
        />
      </View>

      <Text style={styles.vercelTip}>
        Sharing with your sister? Add EXPO_PUBLIC_GEMINI_API_KEY in Vercel → Project Settings →
        Environment Variables and redeploy so both phones get live AI automatically!
      </Text>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  statusBanner: {
    backgroundColor: colors.surfaceWarm,
    borderRadius: radii.md,
    padding: 13,
    gap: 8,
    alignItems: 'flex-start',
  },
  statusBody: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.inkSecondary,
  },
  stepsCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 6,
  },
  stepsTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    color: colors.ink,
    marginBottom: 2,
  },
  stepLine: {
    fontFamily: fonts.sans,
    fontSize: 12.5,
    color: colors.inkSecondary,
    lineHeight: 18,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.sageTint,
  },
  linkBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    color: colors.sage,
  },
  label: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    color: colors.ink,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  input: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    color: colors.ink,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: radii.md,
  },
  feedbackOk: {
    backgroundColor: colors.emeraldBg,
  },
  feedbackErr: {
    backgroundColor: colors.dangerBg,
  },
  feedbackText: {
    flex: 1,
    fontFamily: fonts.sansSemi,
    fontSize: 12.5,
    lineHeight: 18,
  },
  vercelTip: {
    fontFamily: fonts.sans,
    fontSize: 11.5,
    color: colors.mutedText,
    lineHeight: 17,
  },
});
