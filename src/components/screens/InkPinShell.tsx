import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text as RNText, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { Text } from '@/components/ui/Text';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Mürekkep zemin üstü hata/uyarı rengi (tasarım dili: on-ink negatif). */
export const INK_ERROR = '#FF8A7E';

/** Kısa ekran eşiği (iPhone SE / küçük Android): boşluklar ve başlık küçülür. */
export function useInkCompact(): boolean {
  const { height } = useWindowDimensions();
  return height < 760;
}

/**
 * Kilit / PIN kurulum ekranlarının ortak iskeleti (Welcome dili): tam ekran mürekkep, notch-safe,
 * dikeyde kaydırılabilir (küçük ekranda hiçbir şey kırpılmaz), 420 genişliğe sınırlı orta sütun.
 * Üstte logo satırı (sağ slot: avatar veya kapat butonu).
 */
export function InkPinShell({
  topRight,
  children,
  absolute = false,
}: {
  topRight?: ReactNode;
  children: ReactNode;
  /** Kilit ekranı route değil, overlay: tüm ekranı kaplar. */
  absolute?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const compact = useInkCompact();

  return (
    <View style={[absolute ? styles.absolute : styles.flex, { backgroundColor: colors.hero }]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + (compact ? 10 : 16),
            paddingBottom: insets.bottom + (compact ? 12 : 20),
          },
        ]}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.column}>
          <View style={styles.topBar}>
            <Logo tone="dark" size={20} />
            {topRight ?? <View style={styles.topRightPlaceholder} />}
          </View>
          {children}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * Büyük başlık + tek satırlık soluk alt metin (Welcome headline dili: 30–34/600, sıkı harf aralığı).
 * `accent` verilirse başlığın ikinci satırı lime yazılır (ör. kullanıcının adı).
 */
export function InkHeadline({
  title,
  accent,
  subtitle,
  subtitleTone = 'muted',
  centered = false,
}: {
  title: string;
  accent?: string;
  subtitle?: string | null;
  subtitleTone?: 'muted' | 'error';
  centered?: boolean;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = useInkCompact();
  const reduceMotion = useReducedMotion();
  const size = compact || width < 360 ? 30 : 34;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(220)}
      style={[styles.headlineWrap, centered && styles.centered]}
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.2}
        style={[
          styles.headline,
          {
            color: colors.offWhite,
            fontSize: size,
            lineHeight: size + 4,
            letterSpacing: size * -0.045,
          },
          centered && styles.centerText,
        ]}
      >
        {title}
        {accent ? (
          <RNText style={{ color: colors.accent }}>
            {'\n'}
            {accent}
          </RNText>
        ) : null}
      </Text>
      {subtitle ? (
        <Text
          maxFontSizeMultiplier={1.3}
          accessibilityLiveRegion={subtitleTone === 'error' ? 'polite' : undefined}
          style={[
            styles.subtitle,
            { color: subtitleTone === 'error' ? INK_ERROR : colors.onHeroVariant },
            centered && styles.centerText,
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/** Logo işaretiyle akraba 64pt lime kare amblem (ink ikon) — kurulum aşamalarının görseli. */
export function InkEmblem({ icon }: { icon: IconName }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.emblem, { backgroundColor: colors.accent }]}
    >
      <Icon name={icon} size={30} color={colors.onAccent} strokeWidth={2.2} />
    </View>
  );
}

/** Welcome satır listesi: ikon + metin, aralarda 1px heroContainer ayraç. */
export function InkFeatureRows({ rows }: { rows: { icon: IconName; label: string }[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.rows}>
      {rows.map((row, i) => (
        <View
          key={row.label}
          style={[
            styles.featureRow,
            i < rows.length - 1 && {
              borderBottomWidth: 1,
              borderBottomColor: colors.heroContainer,
            },
          ]}
        >
          <View style={[styles.featureIcon, { backgroundColor: colors.heroContainer }]}>
            <Icon name={row.icon} size={18} color={colors.accent} />
          </View>
          <Text style={[styles.featureLabel, { color: colors.offWhite }]} numberOfLines={2}>
            {row.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Welcome HeroButton: 56pt hap; birincil kırık beyaz dolgu, ikincil ince kenarlı şeffaf. */
export function InkButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary
          ? { backgroundColor: colors.offWhite }
          : { borderWidth: 1, borderColor: `${colors.onHeroVariant}55` },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[styles.buttonLabel, { color: primary ? colors.hero : colors.offWhite }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Mürekkep üstü sessiz metin butonu (ör. "PIN'imi unuttum"). */
export function InkTextButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={12}
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.textPressed]}
    >
      <Text style={[styles.textButtonLabel, { color: colors.onHeroVariant }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  absolute: { ...StyleSheet.absoluteFillObject },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topRightPlaceholder: {
    width: 44,
    height: 44,
  },
  headlineWrap: {
    gap: 10,
  },
  centered: {
    alignItems: 'center',
  },
  headline: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
  },
  centerText: {
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'Geist_400Regular',
    fontSize: 15,
    lineHeight: 22,
  },
  emblem: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rows: {
    marginTop: 4,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureLabel: {
    flex: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  button: {
    minHeight: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  buttonLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.45,
  },
  textButton: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  textPressed: {
    opacity: 0.6,
  },
  textButtonLabel: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
