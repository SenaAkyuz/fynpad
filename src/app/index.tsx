import { Redirect } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Logo } from '@/components/ui/Logo';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Text } from '@/components/ui/Text';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { useRouter } from '@/lib/navigation';

/** Mockup genişliği (390 − 2×24): büyük rakam ve sparkline bu genişliğe göre ölçeklenir. */
const DESIGN_WIDTH = 342;
const MAX_WIDTH = 600;
const SPARK_POINTS: readonly (readonly [number, number])[] = [
  [0, 52],
  [38, 48],
  [76, 54],
  [114, 40],
  [152, 44],
  [190, 30],
  [228, 34],
  [266, 20],
  [304, 24],
  [336, 10],
];
const SPARK_D = SPARK_POINTS.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
const SPARK_LENGTH = SPARK_POINTS.reduce((sum, [x, y], i) => {
  if (i === 0) return 0;
  const [px, py] = SPARK_POINTS[i - 1];
  return sum + Math.hypot(x - px, y - py);
}, 0);

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Dekoratif demo rakamları (gerçek veri değil; ekran okuyucudan gizli). */
const DEMO = {
  tr: {
    whole: '24.580',
    decimals: ',40',
    income: '₺38.200',
    expense: '₺13.620',
    rate: '%64',
  },
  en: {
    whole: '24,580',
    decimals: '.40',
    income: '₺38,200',
    expense: '₺13,620',
    rate: '64%',
  },
} as const;

export default function WelcomeScreen() {
  const session = useAuthStore((s) => s.session);

  // Oturum açıksa Welcome'ı hiç gösterme, doğrudan dashboard'a.
  if (session) {
    return <Redirect href="/(tabs)/dashboard" />;
  }

  // Animasyon/ölçü hook'ları erken return'den sonra çağrılamaz → ayrı bileşen.
  return <WelcomeContent />;
}

function WelcomeContent() {
  useScreenStatusBar('light');
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const locale = useAppStore((s) => s.locale);
  const demo = locale === 'tr' ? DEMO.tr : DEMO.en;

  const compact = height < 740;
  const contentWidth = Math.min(width, MAX_WIDTH) - 48;
  const k = Math.min(1, contentWidth / DESIGN_WIDTH) * (compact ? 0.86 : 1);
  const bigSize = Math.round(76 * k);
  const sparkHeight = Math.round((compact ? 52 : 70) * Math.min(1, contentWidth / DESIGN_WIDTH));
  const headlineSize = compact ? 34 : 40;

  // Hero üstündeki ince çizgiler: onHeroVariant'ın düşük opaklıkları (her iki temada ink zemin).
  const hairline = `${colors.onHeroVariant}22`;
  const dashed = `${colors.onHeroVariant}33`;
  const outlineBorder = `${colors.onHeroVariant}55`;

  // Sparkline bir kez çizilerek gelir; reduce motion'da direkt tam görünür.
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(
      150,
      withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })
    );
  }, [reduceMotion, progress]);

  const pathProps = useAnimatedProps(() => ({
    strokeDashoffset: SPARK_LENGTH * (1 - progress.value),
  }));
  const dotProps = useAnimatedProps(() => ({
    opacity: progress.value > 0.97 ? 1 : 0,
  }));

  const rows: [string, string][] = [
    [t('dashboard.income'), demo.income],
    [t('dashboard.expense'), demo.expense],
    [t('welcome.savingsRate', { defaultValue: 'Birikim oranı' }), demo.rate],
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.hero }]}>
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + (compact ? 12 : 18),
            paddingBottom: insets.bottom + 24,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <OfflineBanner />
        <View style={styles.column}>
          <Logo tone="dark" size={22} />

          {/* Dekoratif bakiye kompozisyonu: ekran okuyucudan gizli. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text
              allowFontScaling={false}
              style={[
                styles.muted13,
                { color: colors.onHeroVariant, marginTop: compact ? 24 : 40 },
              ]}
            >
              {t('dashboard.totalBalance')}
            </Text>

            <View style={[styles.bigRow, { marginTop: 10 }]}>
              <RNText
                allowFontScaling={false}
                style={[
                  styles.bigCurrency,
                  {
                    color: colors.onHeroVariant,
                    fontSize: Math.round(30 * k),
                    lineHeight: Math.round(34 * k),
                    marginTop: Math.round(10 * k),
                    marginRight: 4,
                  },
                ]}
              >
                ₺
              </RNText>
              <RNText
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[
                  styles.bigNumber,
                  {
                    color: colors.offWhite,
                    fontSize: bigSize,
                    lineHeight: Math.round(bigSize * 1.05),
                    letterSpacing: -4 * k,
                  },
                ]}
              >
                {demo.whole}
                <RNText
                  style={{
                    fontSize: Math.round(34 * k),
                    letterSpacing: -1,
                    color: colors.onHeroVariant,
                    opacity: 0.6,
                  }}
                >
                  {demo.decimals}
                </RNText>
              </RNText>
            </View>

            <View style={{ marginTop: compact ? 14 : 22 }}>
              <Svg
                width={contentWidth}
                height={sparkHeight}
                viewBox="0 0 342 70"
                preserveAspectRatio="none"
              >
                <Line
                  x1={0}
                  y1={62}
                  x2={342}
                  y2={62}
                  stroke={dashed}
                  strokeWidth={1}
                  strokeDasharray="2 4"
                />
                <AnimatedPath
                  d={SPARK_D}
                  fill="none"
                  stroke={colors.accent}
                  strokeWidth={1.6}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={`${SPARK_LENGTH} ${SPARK_LENGTH}`}
                  animatedProps={pathProps}
                />
                <AnimatedCircle
                  cx={336}
                  cy={10}
                  r={3.5}
                  fill={colors.accent}
                  animatedProps={dotProps}
                />
              </Svg>
            </View>

            <View style={{ marginTop: 10 }}>
              {rows.map(([label, value], i) => (
                <View
                  key={label}
                  style={[
                    styles.statRow,
                    { paddingVertical: compact ? 10 : 12 },
                    i < rows.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: hairline,
                    },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    style={[styles.statLabel, { color: colors.onHeroVariant }]}
                  >
                    {label}
                  </Text>
                  <Text
                    allowFontScaling={false}
                    style={[styles.statValue, { color: colors.offWhite }]}
                  >
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View style={[styles.spacer, { minHeight: compact ? 28 : 40 }]} />

          <View style={styles.bottom}>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.2}
              style={[
                styles.headline,
                {
                  color: colors.offWhite,
                  fontSize: headlineSize,
                  lineHeight: headlineSize + 2,
                  letterSpacing: headlineSize * -0.045,
                },
              ]}
            >
              {t('welcome.headline', {
                defaultValue: 'Paran.\nPlanın.\nKontrol sende.',
              })}
            </Text>
            <Text
              style={[styles.subtitle, { color: colors.onHeroVariant }]}
              maxFontSizeMultiplier={1.3}
            >
              {t('welcome.subtitle')}
            </Text>

            <HeroButton
              label={t('welcome.signIn')}
              onPress={() => router.push('/(auth)/login')}
              bg={colors.offWhite}
              fg={colors.hero}
            />
            <HeroButton
              label={t('welcome.createAccount')}
              onPress={() => router.push('/(auth)/register')}
              bg="transparent"
              fg={colors.offWhite}
              border={outlineBorder}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/** Ink zemin üstü 56pt hap buton (kırık beyaz dolgu veya ince kenarlı şeffaf). */
function HeroButton({
  label,
  onPress,
  bg,
  fg,
  border,
}: {
  label: string;
  onPress: () => void;
  bg: string;
  fg: string;
  border?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.heroButton,
        { backgroundColor: bg },
        border ? { borderWidth: 1, borderColor: border } : null,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.heroButtonLabel, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: MAX_WIDTH - 48,
    alignSelf: 'center',
  },
  muted13: {
    fontFamily: 'Geist_400Regular',
    fontSize: 13,
    lineHeight: 18,
  },
  bigRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bigCurrency: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  bigNumber: {
    flexShrink: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statLabel: {
    fontFamily: 'Geist_400Regular',
    fontSize: 14,
    lineHeight: 20,
  },
  statValue: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  spacer: {
    flex: 1,
  },
  bottom: {
    gap: 10,
  },
  headline: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  subtitle: {
    fontFamily: 'Geist_400Regular',
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 18,
  },
  heroButton: {
    minHeight: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  heroButtonLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});
