import { Platform } from 'react-native';

export const colors = {
  // Core Canvas & Surfaces
  canvas: '#FAF9F6', // Warm Alabaster
  surface: '#FFFFFF', // Pure White
  surfaceWarm: '#F5F3EE',
  border: '#ECEAE4', // Subtle soft border
  borderStrong: '#DDD9CF',

  // Primary & Secondary Editorial Accents
  sage: '#2D6A4F', // Deep Sage / Basil Green
  sageDark: '#1E4D38',
  sageTint: '#E8F3EC',
  sageSoft: '#D1E7DA',

  terracotta: '#D96B43', // Roasted Tomato / Terracotta
  terracottaDark: '#B8522E',
  terracottaTint: '#FCEEE8',
  terracottaBorder: '#F4CEBE',

  // Muted / Skipped States
  stone: '#E5E2DC',
  stoneLight: '#F0EEE9',
  mutedText: '#7A7872',

  // Typography
  ink: '#1E201D', // Deep Charcoal
  inkSecondary: '#4F524C',
  inkTertiary: '#7A7872',

  // Semantic Badges
  emeraldBg: '#E6F5EC',
  emeraldText: '#1D6B44',
  amberBg: '#FEF3DC',
  amberText: '#9A5B0B',
  plumBg: '#F3ECF8',
  plumText: '#623B82',
  dangerBg: '#FDECEB',
  dangerText: '#B4322B',
  gold: '#E3A018',
} as const;

export const fonts = {
  editorial: Platform.select({
    ios: 'PlayfairDisplay_700Bold',
    android: 'PlayfairDisplay_700Bold',
    default: 'PlayfairDisplay_700Bold, Georgia, serif',
  }),
  editorialSemi: Platform.select({
    ios: 'PlayfairDisplay_600SemiBold',
    android: 'PlayfairDisplay_600SemiBold',
    default: 'PlayfairDisplay_600SemiBold, Georgia, serif',
  }),
  sans: Platform.select({
    ios: 'PlusJakartaSans_400Regular',
    android: 'PlusJakartaSans_400Regular',
    default: 'PlusJakartaSans_400Regular, -apple-system, BlinkMacSystemFont, sans-serif',
  }),
  sansMedium: Platform.select({
    ios: 'PlusJakartaSans_500Medium',
    android: 'PlusJakartaSans_500Medium',
    default: 'PlusJakartaSans_500Medium, -apple-system, BlinkMacSystemFont, sans-serif',
  }),
  sansSemi: Platform.select({
    ios: 'PlusJakartaSans_600SemiBold',
    android: 'PlusJakartaSans_600SemiBold',
    default: 'PlusJakartaSans_600SemiBold, -apple-system, BlinkMacSystemFont, sans-serif',
  }),
  sansBold: Platform.select({
    ios: 'PlusJakartaSans_700Bold',
    android: 'PlusJakartaSans_700Bold',
    default: 'PlusJakartaSans_700Bold, -apple-system, BlinkMacSystemFont, sans-serif',
  }),
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#1E201D',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.05,
      shadowRadius: 10,
    },
    android: {
      elevation: 2,
    },
    default: {
      boxShadow: '0px 3px 12px rgba(30, 32, 29, 0.05)',
    },
  }),
  fab: Platform.select({
    ios: {
      shadowColor: '#2D6A4F',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 12,
    },
    android: {
      elevation: 8,
    },
    default: {
      boxShadow: '0px 6px 18px rgba(45, 106, 79, 0.30)',
    },
  }),
} as const;
