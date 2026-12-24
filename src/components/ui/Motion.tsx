import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
} from 'react-native';

/**
 * Smooth entrance animation (fade + subtle slide-up) that works reliably
 * at 60fps on Web (Vercel), iOS, and Android.
 */
export function FadeSlideIn({
  children,
  delay = 0,
  distance = 14,
  duration = 360,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(distance)).current;

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: duration + 40,
        delay,
        easing: Easing.out(Easing.back(1.1)),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, distance, duration, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * Tactile spring-animated pressable for cards, pills, and CTAs.
 */
export function SpringPressable({
  children,
  style,
  scaleTo = 0.97,
  onPressIn,
  onPressOut,
  ...rest
}: PressableProps & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn: PressableProps['onPressIn'] = (e) => {
    Animated.spring(scale, {
      toValue: scaleTo,
      speed: 38,
      bounciness: 4,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    onPressIn?.(e);
  };

  const handlePressOut: PressableProps['onPressOut'] = (e) => {
    Animated.spring(scale, {
      toValue: 1,
      speed: 24,
      bounciness: 8,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
    onPressOut?.(e);
  };

  return (
    <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut} {...rest}>
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * Smoothly animated horizontal progress bar.
 */
export function AnimatedProgressBar({
  progressPct,
  trackColor,
  fillColor,
  height = 7,
}: {
  progressPct: number;
  trackColor: string;
  fillColor: string;
  height?: number;
}) {
  const anim = useRef(new Animated.Value(Math.max(0, Math.min(100, progressPct)))).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: Math.max(0, Math.min(100, progressPct)),
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressPct, anim]);

  const widthInterpolated = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: trackColor,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: fillColor,
          width: widthInterpolated,
        }}
      />
    </Animated.View>
  );
}

/**
 * Subtle pop pulse wrapper triggered whenever `triggerKey` changes (e.g. checkbox check-off).
 */
export function PopPulse({
  triggerKey,
  children,
  style,
}: {
  triggerKey: string | number | boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 1.18,
        speed: 42,
        bounciness: 10,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(scale, {
        toValue: 1,
        speed: 28,
        bounciness: 8,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [triggerKey, scale]);

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
  );
}
