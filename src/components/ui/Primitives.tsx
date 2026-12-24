import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { X } from 'lucide-react-native';
import { colors, fonts, radii, spacing } from '../../theme/tokens';

export type BadgeTone = 'sage' | 'terracotta' | 'emerald' | 'amber' | 'stone' | 'plum' | 'danger';

const BADGE_PALETTE: Record<BadgeTone, { bg: string; text: string; border?: string }> = {
  sage: { bg: colors.sageTint, text: colors.sage },
  terracotta: { bg: colors.terracottaTint, text: colors.terracottaDark, border: colors.terracottaBorder },
  emerald: { bg: colors.emeraldBg, text: colors.emeraldText },
  amber: { bg: colors.amberBg, text: colors.amberText },
  stone: { bg: colors.stone, text: colors.mutedText },
  plum: { bg: colors.plumBg, text: colors.plumText },
  danger: { bg: colors.dangerBg, text: colors.dangerText },
};

export function Badge({
  label,
  tone = 'sage',
  icon,
  style,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: React.ReactNode;
  style?: ViewStyle;
}) {
  const palette = BADGE_PALETTE[tone];
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border ?? 'transparent',
          borderWidth: palette.border ? 1 : 0,
        },
        style,
      ]}
    >
      {icon}
      <Text style={[styles.badgeText, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function EditorialButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'terracotta' | 'ghost' | 'stone';
  icon?: React.ReactNode;
  disabled?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const variantStyles = {
    primary: { bg: colors.sage, text: colors.surface, border: colors.sage },
    terracotta: { bg: colors.terracotta, text: colors.surface, border: colors.terracotta },
    secondary: { bg: colors.surface, text: colors.ink, border: colors.borderStrong },
    stone: { bg: colors.stoneLight, text: colors.inkSecondary, border: colors.border },
    ghost: { bg: 'transparent', text: colors.sage, border: 'transparent' },
  }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: variantStyles.bg,
          borderColor: variantStyles.border,
          opacity: disabled ? 0.5 : pressed ? 0.86 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text
        style={[
          styles.buttonText,
          compact && styles.buttonTextCompact,
          { color: variantStyles.text },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function BottomSheetModal({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={styles.modalBackdropTap} onPress={onClose} />
        <View style={styles.sheetContainer}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1, paddingRight: spacing.sm }}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeIconBtn}
              accessibilityLabel="Close sheet"
            >
              <X size={18} color={colors.inkSecondary} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={styles.sheetScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.emptyBox}>
      <View style={styles.emptyIconCircle}>{icon}</View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
      {action ? <View style={{ marginTop: spacing.md }}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  badgeText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    letterSpacing: 0.15,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  buttonCompact: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  buttonText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
  buttonTextCompact: {
    fontSize: 12.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(30, 32, 29, 0.42)',
    justifyContent: 'flex-end',
  },
  modalBackdropTap: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
    paddingTop: 10,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sheetTitle: {
    fontFamily: fonts.editorial,
    fontSize: 21,
    color: colors.ink,
  },
  sheetSubtitle: {
    fontFamily: fonts.sans,
    fontSize: 13,
    color: colors.mutedText,
    marginTop: 2,
  },
  closeIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    maxHeight: 540,
  },
  sheetScrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xxl,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.sageTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontFamily: fonts.editorial,
    fontSize: 19,
    color: colors.ink,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: fonts.sans,
    fontSize: 13.5,
    color: colors.mutedText,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
