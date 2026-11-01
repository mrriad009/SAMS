import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useTheme } from '../src/theme';
import { Backdrop, Badge, BrandMark, Button, Card, FadeIn, IconBubble, Muted, OfflineBanner, Ring, space, type IconName } from '../src/ui';

const FEATURES: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: 'maximize', title: 'Check in with a scan', text: 'Scan the code your teacher shows and you are marked present.' },
  { icon: 'trending-up', title: 'Know where you stand', text: 'See every course, and how many classes keep you above the line.' },
  { icon: 'wifi-off', title: 'Works without signal', text: 'Class reps can take attendance offline. It syncs on its own later.' },
];

/** First screen for anyone not signed in: what SAMS is, then sign in or look someone up. */
export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = useTheme();

  return (
    <Backdrop>
      <OfflineBanner top={insets.top} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space.lg, paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.xxl }}>
        <BrandMark />

        <FadeIn style={{ gap: space.md, marginTop: space.sm }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 38, lineHeight: 42, letterSpacing: -1.4, color: c.text }}>
            Attendance,{'\n'}without the{'\n'}
            <Text style={{ color: c.primary }}>paperwork.</Text>
          </Text>
          <Muted style={{ fontSize: 16, lineHeight: 24 }}>Your classes, attendance and leave in one place, for students and class reps.</Muted>
        </FadeIn>

        {/* a quiet preview of the real home screen, not decoration for its own sake */}
        <FadeIn delay={80}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <Ring value={86} color={c.success} size={92} />
            <View style={{ flex: 1, gap: space.sm }}>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>CSE 4203 · 2:10 PM</Text>
              <Badge label="Checked in by QR" color={c.success} icon="check" />
              <Muted style={{ fontSize: 13 }}>You can miss 2 more classes and stay at 75%.</Muted>
            </View>
          </Card>
        </FadeIn>

        <View style={{ gap: space.lg }}>
          {FEATURES.map((f, i) => (
            <FadeIn key={f.title} delay={140 + i * 50} style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
              <IconBubble icon={f.icon} color={c.primary} size={40} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: c.text }}>{f.title}</Text>
                <Muted>{f.text}</Muted>
              </View>
            </FadeIn>
          ))}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, paddingBottom: insets.bottom + space.lg, gap: space.sm }}>
        <Button label="Sign in" icon="log-in" onPress={() => router.push('/login')} />
        <Button label="Look up a student" variant="ghost" icon="search" onPress={() => router.push('/lookup')} />
      </View>
    </Backdrop>
  );
}
