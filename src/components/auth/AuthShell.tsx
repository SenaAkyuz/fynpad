import { StatusBar } from 'expo-status-bar';
import { createElement, useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Tablet: içerik sütunu üst genişliği (Screen varsayılanıyla aynı). */
const MAX_WIDTH = 600;

export type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

/**
 * Auth ekranları iskeleti: üstte mürekkep alan (status bar altına uzanır, her iki temada koyu)
 * + logo + büyük başlık; altında üst köşeleri 28 yuvarlatılmış beyaz/kâğıt sayfa.
 * Klavye: iOS'ta KeyboardAvoidingView (padding) + kaydırılabilir içerik.
 */
export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const titleSize = width < 360 ? 30 : 36;

  return (
    <View style={[styles.root, { backgroundColor: colors.hero }]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
        >
          <View style={{ paddingTop: insets.top }}>
            <OfflineBanner />
          </View>
          <View
            style={[
              styles.hero,
              styles.column,
              {
                paddingTop: compact ? spacing.lg : spacing.xl,
                paddingBottom: compact ? 28 : 36,
              },
            ]}
          >
            <Logo tone="dark" size={18} />
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.2}
              style={[
                styles.title,
                {
                  color: colors.onHero,
                  fontSize: titleSize,
                  lineHeight: titleSize + 4,
                  marginTop: compact ? 36 : 64,
                },
              ]}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text variant="bodyLg" style={[styles.subtitle, { color: colors.onHeroVariant }]}>
                {subtitle}
              </Text>
            ) : null}
          </View>

          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surfaceContainerLowest,
                paddingBottom: insets.bottom + spacing.xl,
              },
            ]}
          >
            <View style={[styles.column, styles.sheetContent]}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Form üstü bilgi/hata şeridi. info: açık lime zemin + koyu yeşil metin. */
export function FormBanner({ tone, message }: { tone: 'info' | 'error'; message: string }) {
  const { colors } = useTheme();
  if (!message) {
    return null;
  }
  const info = tone === 'info';
  const fg = info ? colors.onPrimaryContainer : colors.onErrorContainer;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={info ? undefined : 'alert'}
      style={[
        styles.banner,
        {
          backgroundColor: info ? colors.primaryContainer : colors.errorContainer,
        },
      ]}
    >
      <Icon name={info ? 'check' : 'alert-triangle'} size={16} color={fg} strokeWidth={2.5} />
      <Text variant="labelMd" style={[styles.bannerText, { color: fg }]}>
        {message}
      </Text>
    </View>
  );
}

/** "veya" ayıracı. */
export function OrDivider({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.divider}>
      <View style={[styles.dividerLine, { backgroundColor: colors.outlineVariant }]} />
      <Text variant="labelSm" color="onSurfaceVariant" style={styles.dividerLabel}>
        {label}
      </Text>
      <View style={[styles.dividerLine, { backgroundColor: colors.outlineVariant }]} />
    </View>
  );
}

/** Metin linki (mürekkep, lime değil). */
export function AuthLink({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      style={({ pressed }) => [pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Text variant="labelMd" color="onSurface" style={[styles.linkText, style]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** "Hesabın yok mu? Kayıt ol" satırı. */
export function AuthFooter({
  prompt,
  action,
  onPress,
}: {
  prompt: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.footer}>
      <Text variant="bodyMd" color="onSurfaceVariant">
        {prompt}{' '}
      </Text>
      <AuthLink label={action} onPress={onPress} style={styles.footerLink} />
    </View>
  );
}

/** Google "G" marka işareti (sabit marka renkleri). */
function GoogleMark({ size = 18 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

/**
 * Google OAuth butonu: şeffaf hap + ince kenar + marka işareti. Web'de href verilirse
 * (Button ile aynı şekilde) gerçek <a> render eder — popup engelleyicilere takılmasın.
 */
export function GoogleButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  href,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  href?: string;
}) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;
  const baseStyle = [
    styles.oauth,
    { borderColor: colors.outlineVariant },
    isDisabled && styles.disabled,
  ];

  if (Platform.OS === 'web' && href && !isDisabled) {
    return createElement(
      'a',
      {
        href,
        role: 'button',
        style: {
          ...StyleSheet.flatten(baseStyle),
          boxSizing: 'border-box',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'row',
          gap: 10,
          borderStyle: 'solid',
          textDecoration: 'none',
        },
      },
      createElement(GoogleMark),
      createElement(
        'span',
        {
          style: {
            color: colors.onSurface,
            fontSize: 16,
            fontWeight: 600,
            lineHeight: '24px',
          },
        },
        label
      )
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [...baseStyle, pressed && styles.pressed]}
    >
      {loading ? (
        <Spinner color={colors.onSurface} />
      ) : (
        <View style={styles.oauthContent}>
          <GoogleMark />
          <Text variant="labelMd" color="onSurface" style={styles.oauthLabel} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * 6 kutulu OTP girişi. Görünmez bir TextInput kutuların üstünde durur (yapıştırma, SMS/e-posta
 * otomatik doldurma, number-pad çalışır). Kod 6–10 hane olabildiği için 6'dan uzun girişte
 * kutu sayısı büyür.
 */
export function OtpCodeInput({
  label,
  value,
  onChangeText,
  onBlur,
  error,
  maxLength = 10,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  onBlur?: () => void;
  error?: string;
  maxLength?: number;
}) {
  const { colors } = useTheme();
  const inputRef = useRef<RNTextInput>(null);
  const [focused, setFocused] = useState(false);
  const digits = value.replace(/\D/g, '');
  const count = Math.min(maxLength, Math.max(6, digits.length));
  const activeIndex = Math.min(digits.length, count - 1);

  return (
    <View style={styles.otpWrap}>
      <Text variant="labelMd">{label}</Text>
      <View>
        <View
          style={styles.otpRow}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {Array.from({ length: count }).map((_, i) => {
            const isActive = focused && i === activeIndex;
            return (
              <View
                key={i}
                style={[
                  styles.otpBox,
                  {
                    backgroundColor: colors.surfaceContainer,
                    borderColor: error ? colors.error : isActive ? colors.onSurface : 'transparent',
                  },
                ]}
              >
                <Text
                  allowFontScaling={false}
                  style={[styles.otpDigit, { color: colors.onSurface }]}
                >
                  {digits[i] ?? ''}
                </Text>
              </View>
            );
          })}
        </View>
        <RNTextInput
          ref={inputRef}
          value={digits}
          onChangeText={(v) => onChangeText(v.replace(/\D/g, '').slice(0, maxLength))}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          keyboardType="number-pad"
          maxLength={maxLength}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          caretHidden
          contextMenuHidden={false}
          accessibilityLabel={label}
          style={styles.otpHiddenInput}
        />
      </View>
      {error ? (
        <Text variant="labelSm" color="error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
  },
  column: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
  },
  hero: {
    paddingHorizontal: spacing.xl,
  },
  title: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    letterSpacing: -1.4,
  },
  subtitle: {
    marginTop: spacing.sm,
    fontSize: 16,
    lineHeight: 23,
  },
  sheet: {
    flexGrow: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 28,
    paddingHorizontal: 20,
  },
  sheetContent: {
    gap: 18,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: spacing.md,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  bannerText: {
    flex: 1,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerLabel: {
    fontSize: 13,
  },
  linkText: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  footerLink: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 15,
    lineHeight: 22,
  },
  oauth: {
    minHeight: 56,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  oauthContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  oauthLabel: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.45,
  },
  otpWrap: {
    gap: 10,
  },
  otpRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  otpBox: {
    flex: 1,
    height: 60,
    borderRadius: radii.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigit: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 26,
    lineHeight: 32,
    fontVariant: ['tabular-nums'],
  },
  otpHiddenInput: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.015,
    color: 'transparent',
    fontSize: 1,
  },
});
