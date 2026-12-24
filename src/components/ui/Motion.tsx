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

/**
 * Glowing emerald AI Vision laser scan overlay that glides smoothly across a fridge photo
 * while Gemini analyzes ingredients.
 */
export function ScanLaserOverlay({ height = 230 }: { height?: number }) {
  const sweep = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loopSweep = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    const loopGlow = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(glow, {
          toValue: 0.4,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loopSweep.start();
    loopGlow.start();
    return () => {
      loopSweep.stop();
      loopGlow.stop();
    };
  }, [sweep, glow]);

  const translateY = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [12, Math.max(40, height - 16)],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: 'rgba(18, 36, 27, 0.28)',
      }}
    >
      {/* Corner AI reticles */}
      <Animated.View
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          width: 24,
          height: 24,
          borderTopWidth: 3,
          borderLeftWidth: 3,
          borderColor: '#A7F3D0',
          borderTopLeftRadius: 6,
          opacity: glow,
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          width: 24,
          height: 24,
          borderTopWidth: 3,
          borderRightWidth: 3,
          borderColor: '#A7F3D0',
          borderTopRightRadius: 6,
          opacity: glow,
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          width: 24,
          height: 24,
          borderBottomWidth: 3,
          borderLeftWidth: 3,
          borderColor: '#A7F3D0',
          borderBottomLeftRadius: 6,
          opacity: glow,
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          bottom: 12,
          right: 12,
          width: 24,
          height: 24,
          borderBottomWidth: 3,
          borderRightWidth: 3,
          borderColor: '#A7F3D0',
          borderBottomRightRadius: 6,
          opacity: glow,
        }}
      />
      {/* Sweeping scanner beam */}
      <Animated.View
        style={{
          position: 'absolute',
          left: 10,
          right: 10,
          height: 3,
          borderRadius: 2,
          backgroundColor: '#6EE7B7',
          shadowColor: '#34D399',
          shadowOpacity: 0.95,
          shadowRadius: 12,
          transform: [{ translateY }],
        }}
      />
    </Animated.View>
  );
}

/**
 * Gentle breathing scale pulse for live AI / tap-to-inspect pills.
 */
export function PulseBeacon({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.045,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <Animated.View style={[style, { transform: [{ scale: pulse }] }]}>{children}</Animated.View>
  );
}

