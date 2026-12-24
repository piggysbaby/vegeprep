import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MessageCircleQuestion, Send, Sparkles } from 'lucide-react-native';
import { colors, fonts, radii, shadows, spacing } from '../../theme/tokens';
import { Recipe, UserPreferences } from '../../types/models';
import {
  askAiAboutRecipe,
  isLiveGeminiConfigured,
  RecipeQaMessage,
} from '../../services/geminiService';
import { triggerLightHaptic, triggerSelectionHaptic } from '../../services/haptics';
import { Badge } from '../ui/Primitives';

const QUICK_QUESTIONS = [
  'What substitutions can I use?',
  'How much oil is needed?',
  'Can I make this vegan?',
  'Can I freeze or meal-prep this?',
  'Air fryer or quicker shortcut?',
  'Coles budget tips?',
];

export function RecipeQaSection({
  recipe,
  scaledServings,
  preferences,
  onOpenApiSetup,
}: {
  recipe: Recipe;
  scaledServings: number;
  preferences: UserPreferences;
  onOpenApiSetup: () => void;
}) {
  const [messages, setMessages] = useState<RecipeQaMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const isLive = isLiveGeminiConfigured();

  const handleAsk = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    triggerLightHaptic();
    const userMsg: RecipeQaMessage = { role: 'user', text: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await askAiAboutRecipe({
        recipe,
        scaledServings,
        question: trimmed,
        history: nextHistory,
        preferences,
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.iconCircle}>
            <MessageCircleQuestion size={17} color={colors.sage} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Ask AI About This Recipe</Text>
            <Text style={styles.subtitle}>
              Swaps, oil amounts, dietary tweaks & shortcuts for {scaledServings} servings
            </Text>
          </View>
        </View>
        <Pressable onPress={onOpenApiSetup}>
          <Badge
            label={isLive ? 'Gemini Live' : 'Connect AI'}
            tone={isLive ? 'emerald' : 'amber'}
            icon={<Sparkles size={10} color={isLive ? colors.emeraldText : colors.amberText} />}
          />
        </Pressable>
      </View>

      {/* 1-tap quick question chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {QUICK_QUESTIONS.map((q) => (
          <Pressable
            key={q}
            onPress={() => {
              triggerSelectionHaptic();
              void handleAsk(q);
            }}
            style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.quickChipText}>{q}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Conversation messages */}
      {messages.length > 0 ? (
        <View style={styles.chatBox}>
          {messages.map((msg, idx) => (
            <View
              key={idx}
              style={[
                styles.bubble,
                msg.role === 'user' ? styles.userBubble : styles.aiBubble,
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  msg.role === 'user' ? styles.userBubbleText : styles.aiBubbleText,
                ]}
              >
                {msg.text}
              </Text>
            </View>
          ))}
          {loading ? (
            <View style={[styles.bubble, styles.aiBubble, { flexDirection: 'row', gap: 8 }]}>
              <ActivityIndicator size="small" color={colors.sage} />
              <Text style={styles.aiBubbleText}>Checking recipe details...</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Custom question input */}
      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => void handleAsk(input)}
          placeholder="Ask anything (e.g. can I use olive oil instead?)"
          placeholderTextColor={colors.mutedText}
          style={styles.input}
        />
        <Pressable
          onPress={() => void handleAsk(input)}
          disabled={!input.trim() || loading}
          style={[
            styles.sendBtn,
            (!input.trim() || loading) && { opacity: 0.45 },
          ]}
          accessibilityLabel="Send recipe question"
        >
          <Send size={16} color={colors.surface} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.sageSoft,
    padding: spacing.lg,
    gap: 12,
    ...shadows.card,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.sageTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.editorialSemi,
    fontSize: 17.5,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: 12,
    color: colors.mutedText,
    marginTop: 1,
  },
  chipRow: {
    gap: 7,
    paddingRight: spacing.sm,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  quickChipText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  chatBox: {
    gap: 8,
    paddingTop: 2,
  },
  bubble: {
    maxWidth: '92%',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radii.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: colors.sage,
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleText: {
    fontFamily: fonts.sans,
    fontSize: 13.5,
    lineHeight: 20,
  },
  userBubbleText: {
    color: colors.surface,
    fontFamily: fonts.sansMedium,
  },
  aiBubbleText: {
    color: colors.ink,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: fonts.sans,
    fontSize: 13.5,
    color: colors.ink,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
