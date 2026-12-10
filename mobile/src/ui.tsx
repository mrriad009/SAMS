import { Children, Fragment, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Reanimated, {
  Easing,
  Extrapolation,
  FadeInDown,
  interpolate,
  LinearTransition,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, useTheme } from './theme';
import { useOnline } from './offline';
import { API_URL } from './api';

export type IconName = keyof typeof Feather.glyphMap;

// 4/8 spacing rhythm and one radius scale shared by every screen.
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 } as const;

let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduceMotion = v));
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (reduceMotion = v));

export const tap = () => void Haptics.selectionAsync().catch(() => undefined);
export const success = () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);

/** Pressable that settles to 97% on press, on the UI thread. A transform, so nothing around it moves. */
export function Pressy({ style, children, scaleTo = 0.97, ...props }: PressableProps & { style?: ViewStyle | ViewStyle[]; scaleTo?: number; children: ReactNode }) {
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  // sizing belongs on the outer Pressable, or flex and % widths resolve against a shrink-wrapped box
  const { flex, flexGrow, flexShrink, flexBasis, width, alignSelf, margin, marginTop, marginBottom, marginHorizontal, ...inner } = (StyleSheet.flatten(style) ?? {}) as ViewStyle;
  const outer = { flex, flexGrow, flexShrink, flexBasis, width, alignSelf, margin, marginTop, marginBottom, marginHorizontal };
  return (
    <Pressable
      {...props}
      style={outer}
      pressRetentionOffset={16}
      onPressIn={(e) => ((scale.value = withTiming(scaleTo, { duration: 120, easing: ease })), props.onPressIn?.(e))}
      onPressOut={(e) => ((scale.value = withTiming(1, { duration: 160, easing: ease })), props.onPressOut?.(e))}
    >
      <Reanimated.View style={[inner, (flex != null || flexGrow != null || width != null) && { flexGrow: 1 }, pressed]}>{children}</Reanimated.View>
    </Pressable>
  );
}

// Strong ease-out for anything entering; mobile UI motion stays under 300ms.
export const ease = Easing.bezier(0.23, 1, 0.32, 1);
export const easeInOut = Easing.bezier(0.77, 0, 0.175, 1);
/** Fade and a short rise, staggered by position; the phone's reduce-motion setting turns it off. */
export const enter = (i = 0, delayMs?: number) =>
  // screens open tens of times a day, so the entrance stays near the edge of notice
  FadeInDown.duration(150)
    .delay(delayMs ?? Math.min(i, 6) * 25)
    .easing(ease)
    .withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] })
    .reduceMotion(ReduceMotion.System);
export const settle = LinearTransition.duration(220).easing(easeInOut).reduceMotion(ReduceMotion.System);

/** Counts up to a number once, like the website's stat figures. */
export function useCountUp(target: number, duration = 700) {
  // a screen opened many times a day shows its numbers at once; only a change tweens
  const [n, setN] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduceMotion || target === from.current) return setN(target);
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const k = 1 - Math.pow(1 - t, 3);
      setN(Math.round(a + (target - a) * k));
      if (t < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return n;
}

export function FadeIn({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: ViewStyle }) {
  return (
    <Reanimated.View entering={enter(0, delay)} style={style}>
      {children}
    </Reanimated.View>
  );
}

// Local dev servers hand out localhost photo links; the Android emulator reaches the host as 10.0.2.2.
const photoUrl = (url: string) => (API_URL.includes('10.0.2.2') ? url.replace('://localhost', '://10.0.2.2') : url);

export function initialsOf(name?: string | null) {
  return (name ?? '?')
    .split(' ')
    .filter((w) => w && !/^(md|mst|sk)\.?$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/** Profile photo, or initials on a soft brand circle when there is none. */
export function Avatar({ name, url, size = 44, ring }: { name?: string | null; url?: string | null; size?: number; ring?: boolean }) {
  const c = useTheme();
  const [failed, setFailed] = useState(false);
  const frame: ViewStyle = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden', borderWidth: ring ? 2 : 0, borderColor: c.surface };
  return url && !failed ? (
    <View style={frame} accessibilityLabel={`${name ?? 'Profile'} photo`} accessible>
      <Image source={{ uri: photoUrl(url) }} style={{ width: '100%', height: '100%' }} onError={() => setFailed(true)} />
    </View>
  ) : (
    <View style={[frame, { backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }]} accessible accessibilityLabel={name ?? 'Profile'}>
      <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.36, color: c.primary }}>{initialsOf(name)}</Text>
    </View>
  );
}

/** App mark: graduation cap with an attendance tick, the same drawing as the launcher icon. */
export function Logo({ size = 44 }: { size?: number }) {
  const c = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 64 64">
        <Path d="M32 12 L60 24 L32 36 L4 24 Z" fill="#fff" />
        <Path d="M15 30 V41 C15 41 22 48 32 48 C34 48 36 47.7 37.8 47.2" stroke="#fff" strokeWidth={5} fill="none" strokeLinecap="round" />
        <Circle cx={48} cy={46} r={11} fill="#fff" />
        <Path d="M43 46 L46.5 49.5 L53 42.5" stroke={c.primary} strokeWidth={3.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

export function BrandMark() {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessible accessibilityLabel="SAMS">
      <Logo size={40} />
      <Text style={{ fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.3, color: c.text }}>SAMS</Text>
    </View>
  );
}

/** The soft blue sky the web app uses behind every page. */
export function Backdrop({ children }: { children: ReactNode }) {
  const c = useTheme();
  return (
    // one neutral surface: colour belongs to the content, not a wash behind it
    <View style={{ flex: 1, backgroundColor: c.bg }}>{children}</View>
  );
}

// Fragments are opened up so each piece gets its own entrance and the list's spacing.
const flatten = (nodes: ReactNode, prefix = ''): [string, ReactNode][] =>
  Children.toArray(nodes).flatMap((n, i): [string, ReactNode][] => {
    const key = prefix + (isValidElement(n) && n.key != null ? n.key : i);
    return isValidElement(n) && n.type === Fragment ? flatten((n as ReactElement<{ children?: ReactNode }>).props.children, key) : [[key, n]];
  });

export function Screen({
  title,
  eyebrow,
  right,
  children,
  refreshing,
  onRefresh,
  footer,
  header,
}: {
  /** replaces the title block, e.g. the home greeting with a profile photo */
  header?: ReactNode;
  title?: string;
  eyebrow?: string;
  right?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** pinned above the tab bar, e.g. a save action that must stay reachable */
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const [footerHeight, setFooterHeight] = useState(0);
  const online = useOnline();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  // the large title drifts up and fades as it scrolls away; the compact bar takes over
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 56], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [-80, 0, 80], [12, 0, -14], Extrapolation.CLAMP) }],
  }));
  const barStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [24, 64], [0, 1], Extrapolation.CLAMP) }));
  const barTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [44, 72], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [44, 72], [6, 0], Extrapolation.CLAMP) }],
  }));
  const top = online ? insets.top : 0;
  const head = header ?? (title ? (
    <Reanimated.View style={[s.header, titleStyle]}>
      <View style={{ flex: 1 }}>
        {!!eyebrow && <Text style={[s.eyebrow, { color: c.muted }]}>{eyebrow}</Text>}
        <Text accessibilityRole="header" style={[s.title, { color: c.text }]} numberOfLines={2}>
          {title}
        </Text>
      </View>
      {right}
    </Reanimated.View>
  ) : null);
  return (
    <Backdrop>
      <OfflineBanner top={insets.top} />
      <Reanimated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: top + space.lg, paddingBottom: space.xxxl + footerHeight, paddingHorizontal: space.xl, gap: space.lg }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} progressViewOffset={top} /> : undefined}
      >
        {head && <Reanimated.View entering={enter(0)}>{head}</Reanimated.View>}
        {flatten(children).map(([key, child], i) =>
          // FadeIn children already animate themselves
          isValidElement(child) && child.type === FadeIn ? (
            child
          ) : (
            <Reanimated.View key={key} entering={enter(i + 1)} layout={settle}>
              {child}
            </Reanimated.View>
          )
        )}
      </Reanimated.ScrollView>
      {online && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
          {/* keeps scrolled content from running under the clock and battery icons */}
          <View style={{ height: insets.top, backgroundColor: c.bg }} />
          {!!title && (
            <Reanimated.View style={[s.bar, { backgroundColor: c.bg, borderBottomColor: c.border }, barStyle]}>
              <Reanimated.Text numberOfLines={1} style={[{ fontFamily: fonts.displaySemi, fontSize: 17, letterSpacing: -0.2, color: c.text }, barTitleStyle]}>
                {title}
              </Reanimated.Text>
            </Reanimated.View>
          )}
        </View>
      )}
      {footer && (
        <Reanimated.View
          entering={enter(3)}
          onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
          style={[s.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}
        >
          {footer}
        </Reanimated.View>
      )}
    </Backdrop>
  );
}

export function OfflineBanner({ top = 0 }: { top?: number }) {
  const online = useOnline();
  const c = useTheme();
  if (online) return null;
  return (
    <View style={[s.banner, { paddingTop: top + 6, backgroundColor: c.ink }]} accessibilityRole="alert">
      <StatusBar style={c.dark ? 'dark' : 'light'} />
      <Feather name="wifi-off" size={13} color={c.onInk} />
      <Text style={[s.bannerText, { color: c.onInk }]}>Offline · showing saved data</Text>
    </View>
  );
}

export function Card({ children, style, onPress, label }: { children: ReactNode; style?: ViewStyle; onPress?: () => void; label?: string }) {
  const c = useTheme();
  const box: ViewStyle[] = [s.card, { backgroundColor: c.surface, borderColor: c.border, shadowColor: c.dark ? '#000' : '#0B1020' }, style ?? {}];
  return onPress ? (
    <Pressy onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={box} scaleTo={0.98}>
      {children}
    </Pressy>
  ) : (
    <View style={box}>{children}</View>
  );
}

export function H2({ children, style, action }: { children: ReactNode; style?: TextStyle; action?: ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
      <Text accessibilityRole="header" style={[{ fontFamily: fonts.displaySemi, fontSize: 18, letterSpacing: -0.2, color: c.text }, style]}>
        {children}
      </Text>
      {action}
    </View>
  );
}

export function Muted({ children, style, lines }: { children: ReactNode; style?: TextStyle; lines?: number }) {
  const c = useTheme();
  return (
    <Text numberOfLines={lines} style={[{ fontFamily: fonts.regular, fontSize: 14, color: c.muted, lineHeight: 20 }, style]}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  icon,
  haptic,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'outline' | 'ghost' | 'brand';
  icon?: IconName;
  haptic?: boolean;
}) {
  const c = useTheme();
  const off = disabled || loading;
  // a filled button that cannot be pressed yet turns a quiet grey instead of a muddy see-through black
  const muted = disabled && !loading && (variant === 'primary' || variant === 'brand');
  const bg = muted ? c.track : { primary: c.ink, brand: c.primary, outline: c.surface, ghost: 'transparent' }[variant];
  const fg = muted ? c.faint : variant === 'primary' ? c.onInk : variant === 'brand' ? '#fff' : c.text;
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      onPress={() => {
        if (haptic) tap();
        onPress();
      }}
      disabled={off}
      style={[s.button, { backgroundColor: bg, borderColor: variant === 'outline' ? c.border : 'transparent', opacity: off && !muted ? 0.45 : 1 }]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Feather name={icon} size={18} color={fg} accessibilityElementsHidden importantForAccessibility="no" />}
          <Text style={[s.buttonText, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressy>
  );
}

export function Field({ label, icon, error, hint, right, ...props }: TextInputProps & { label: string; icon?: IconName; error?: string; hint?: string; right?: ReactNode }) {
  const c = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.sm - 2 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.text }}>{label}</Text>
      <View style={[s.field, { backgroundColor: c.surfaceAlt, borderColor: error ? c.danger : focused ? c.primary : c.border }]}>
        {icon && <Feather name={icon} size={18} color={focused ? c.primary : c.faint} accessibilityElementsHidden importantForAccessibility="no" />}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.faint}
          selectionColor={c.primary}
          onFocus={(e) => (setFocused(true), props.onFocus?.(e))}
          onBlur={(e) => (setFocused(false), props.onBlur?.(e))}
          style={{ flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 16, color: c.text, paddingVertical: 14 }}
          {...props}
        />
        {right}
      </View>
      {!!error ? (
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.medium, fontSize: 12, color: c.danger }}>
          {error}
        </Text>
      ) : !!hint ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: c.muted }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Badge({ label, color, style, icon }: { label: string; color: string; style?: ViewStyle; icon?: IconName }) {
  return (
    <View style={[s.badge, { backgroundColor: color + '1F' }, style]}>
      {icon && <Feather name={icon} size={12} color={color} />}
      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color }}>{label}</Text>
    </View>
  );
}

/** Tinted circle behind an icon, for list rows and empty states. */
/** Icons take the text color; meaning lives in the label and status dots, not in tinted bubbles. */
export function IconBubble({ icon, size = 40 }: { icon: IconName; size?: number }) {
  const c = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.track, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={Math.round(size * 0.45)} color={c.text} accessibilityElementsHidden importantForAccessibility="no" />
    </View>
  );
}

const ArcCircle = Reanimated.createAnimatedComponent(Circle);

export function Ring({ value, color, size = 156, label }: { value: number; color: string; size?: number; label?: string }) {
  const c = useTheme();
  const stroke = 12;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const shown = useCountUp(value, 800);
  const p = useSharedValue(Math.min(Math.max(value, 0), 100));
  useEffect(() => {
    p.value = reduceMotion ? value : withTiming(Math.min(Math.max(value, 0), 100), { duration: 800, easing: ease });
  }, [p, value]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value / 100) }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`${value} percent ${label ?? ''}`}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.track} strokeWidth={stroke} fill="none" />
        {value > 0 && <ArcCircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${len}`} animatedProps={arc} />}
      </Svg>
      <Text style={{ fontFamily: fonts.display, fontSize: size * 0.24, letterSpacing: -1, color: c.text, fontVariant: ['tabular-nums'] }}>{shown}%</Text>
      {!!label && <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.muted, marginTop: -2 }}>{label}</Text>}
    </View>
  );
}

export function Bar({ value, color }: { value: number; color: string }) {
  const c = useTheme();
  const w = useSharedValue(Math.max(0, Math.min(value, 100)));
  useEffect(() => {
    const v = Math.max(0, Math.min(value, 100));
    w.value = reduceMotion ? v : withTiming(v, { duration: 600, easing: ease });
  }, [w, value]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
      <Reanimated.View style={[{ height: '100%', backgroundColor: color, borderRadius: 3 }, fill]} />
    </View>
  );
}

export function Empty({ icon, title, text }: { icon: IconName; title?: string; text: string }) {
  const c = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxxl, gap: space.md }}>
      <IconBubble icon={icon} size={48} />
      {!!title && <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{title}</Text>}
      <Muted style={{ textAlign: 'center', maxWidth: 280 }}>{text}</Muted>
    </Card>
  );
}

/** Shown when a load failed, so an error never looks like "you have nothing". */
export function LoadError({ onRetry, what = 'this' }: { onRetry: () => void; what?: string }) {
  const c = useTheme();
  const online = useOnline();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.md }}>
      <IconBubble icon={online ? 'alert-circle' : 'wifi-off'} size={48} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{online ? `Could not load ${what}` : 'You are offline'}</Text>
      <Muted style={{ textAlign: 'center', maxWidth: 280 }}>{online ? 'Something went wrong on our side. Try again in a moment.' : 'Connect to the internet to load it for the first time.'}</Muted>
      {online && <Button label="Try again" variant="outline" icon="refresh-cw" onPress={onRetry} />}
    </Card>
  );
}

/** Content-shaped placeholder while the first load is in flight. */
export function Skeleton({ height = 18, width = '100%', radius: r = 8, style }: { height?: number; width?: number | `${number}%`; radius?: number; style?: ViewStyle }) {
  const c = useTheme();
  const pulse = useSharedValue(reduceMotion ? 0.8 : 0.55);
  useEffect(() => {
    if (!reduceMotion) pulse.value = withRepeat(withTiming(1, { duration: 700, easing: easeInOut }), -1, true);
  }, [pulse]);
  const fade = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return <Reanimated.View style={[{ height, width, borderRadius: r, backgroundColor: c.track }, fade, style]} />;
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <Card style={{ gap: space.md }}>
      <Skeleton height={20} width="45%" />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={14} width={i === lines - 1 ? '60%' : '100%'} />
      ))}
    </Card>
  );
}

export function Loading() {
  const c = useTheme();
  return (
    <View style={{ paddingVertical: 40 }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

export function Chip({ label, active, onPress, count }: { label: string; active?: boolean; onPress: () => void; count?: number }) {
  const c = useTheme();
  return (
    <Pressy
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      style={[s.chip, { backgroundColor: active ? c.ink : c.surface, borderColor: active ? c.ink : c.border }]}
    >
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: active ? c.onInk : c.text }}>{label}</Text>
      {!!count && (
        <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? c.onInk : c.primary }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: active ? c.ink : '#fff', fontVariant: ['tabular-nums'] }}>{count}</Text>
        </View>
      )}
    </Pressy>
  );
}

/** Grouped list in the style of system settings: rows share one card, hairline dividers between. */
export function ListGroup({ children, title }: { children: ReactNode; title?: string }) {
  const c = useTheme();
  const rows = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={{ gap: space.sm }}>
      {!!title && <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.muted, marginLeft: space.xs }}>{title}</Text>}
      <View style={[s.card, { padding: 0, backgroundColor: c.surface, borderColor: c.border, shadowColor: c.dark ? '#000' : '#0B1020', overflow: 'hidden' }]}>
        {rows.map((row, i) => (
          <View key={i} style={i ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.divider } : undefined}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

export function ListRow({ icon, label, value, onPress, tint, destructive }: { icon: IconName; label: string; value?: string | null; onPress?: () => void; tint?: string; destructive?: boolean }) {
  const c = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 56 }}>
      <IconBubble icon={icon} size={32} />
      <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: destructive ? c.danger : c.text }}>{label}</Text>
      {!!value && (
        <Text numberOfLines={2} style={{ maxWidth: '55%', textAlign: 'right', fontFamily: fonts.regular, fontSize: 14, color: c.muted }}>
          {value}
        </Text>
      )}
      {onPress && <Feather name="chevron-right" size={18} color={c.faint} accessibilityElementsHidden importantForAccessibility="no" />}
    </View>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} android_ripple={{ color: c.divider }} style={({ pressed }) => pressed && { backgroundColor: c.surfaceAlt }}>
      {body}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={value ? `${label}, ${value}` : label}>
      {body}
    </View>
  );
}

/** Round icon button for screen headers; `dot` marks something unread. */
export function HeaderButton({ icon, label, onPress, dot, solid }: { icon: IconName; label: string; onPress: () => void; dot?: boolean; solid?: boolean }) {
  const c = useTheme();
  // fixed box: in a header row aligned to the title's baseline the button would otherwise stretch into an oval
  return (
    <View style={{ width: 44, height: 44 }}>
      <Pressy
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flex: 1, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? c.ink : c.surface, borderWidth: solid ? 0 : 1, borderColor: c.border }}
    >
      <Feather name={icon} size={19} color={solid ? c.onInk : c.text} />
      {dot && <View style={{ position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: c.danger, borderWidth: 2, borderColor: c.surface }} />}
      </Pressy>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginBottom: space.xs },
  eyebrow: { fontFamily: fonts.medium, fontSize: 13, marginBottom: 4 },
  bar: { height: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 64 },
  title: { fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.8, lineHeight: 36 },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingBottom: 6 },
  bannerText: { fontFamily: fonts.medium, fontSize: 12 },
  card: {
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xl,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 16,
    // Android elevation smears at the edges while a parent fades in; the hairline border separates cards there
    elevation: 0,
  },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: space.md, gap: space.sm },
  button: { minHeight: 52, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  buttonText: { fontFamily: fonts.semibold, fontSize: 15 },
  field: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: space.lg },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.lg },
});
