import { createElement, forwardRef, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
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
  type TextInputProps as RNTextInputProps,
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
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { KeyboardSpacer } from '@/components/ui/KeyboardSpacer';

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
  useScreenStatusBar('light');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  // Welcome headline dili: 34 (kısa/dar ekranda 30), sıkı harf aralığı, kırık beyaz.
  const titleSize = width < 360 || compact ? 30 : 34;

  return (
    <View style={[styles.root, { backgroundColor: colors.hero }]}>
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
                paddingTop: compact ? spacing.sm : spacing.lg,
                paddingBottom: compact ? 28 : 36,
              },
            ]}
          >
            <Logo tone="dark" size={20} />
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={1.2}
              style={[
                styles.title,
                {
                  color: colors.offWhite,
                  fontSize: titleSize,
                  lineHeight: titleSize + 4,
                  letterSpacing: titleSize * -0.045,
                  marginTop: compact ? 32 : 56,
                },
              ]}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, { color: colors.onHeroVariant }]}>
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
        {/* Android: klavye şifre alanını ve "Giriş yap"ı örtmesin (bkz. KeyboardSpacer). */}
        <KeyboardSpacer />
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * Form üstü bilgi/hata şeridi. info: nötr kâğıt zemin + mürekkep metin (lime yalnız marka/seçim);
 * error: hata konteyneri.
 */
export function FormBanner({ tone, message }: { tone: 'info' | 'error'; message: string }) {
  const { colors } = useTheme();
  if (!message) {
    return null;
  }
  const info = tone === 'info';
  const infoBg = colors.surfaceContainer;
  const fg = info ? colors.onSurface : colors.onErrorContainer;
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={info ? undefined : 'alert'}
      style={[
        styles.banner,
        {
          backgroundColor: info ? infoBg : colors.errorContainer,
        },
      ]}
    >
      <Icon name={info ? 'check' : 'alert-triangle'} size={16} color={fg} strokeWidth={2.5} />
      <Text style={[styles.bannerText, { color: fg }]}>
        {message}
      </Text>
    </View>
  );
}

export type AuthTextInputProps = RNTextInputProps & {
  label?: string;
  error?: string;
  hint?: string;
};

/**
 * Auth formu alanı (maket): üstte 14/500 etiket, 54 yükseklik, 16 köşe, kâğıt (#F2F3F5) dolgu,
 * kenarsız. Odakta mürekkep, hatada kırmızı ince kenar. Şifre alanında göz ikonu.
 */
export const AuthTextInput = forwardRef<RNTextInput, AuthTextInputProps>(function AuthTextInput(
  { label, error, hint, secureTextEntry, onFocus, onBlur, ...rest },
  ref
) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);
  const borderColor = error ? colors.error : focused ? colors.onSurface : 'transparent';

  return (
    <View style={styles.fieldWrap}>
      {label ? <Text variant="labelMd">{label}</Text> : null}
      <View style={[styles.field, { backgroundColor: colors.background, borderColor }]}>
        <RNTextInput maxFontSizeMultiplier={1.4}
          ref={ref}
          secureTextEntry={hidden}
          placeholderTextColor={colors.outline}
          style={[styles.fieldInput, { color: colors.onSurface }]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? t('common.showPassword') : t('common.hidePassword')}
            // 20pt ikon + 2×14 iç boşluk = 48pt dokunma alanı; negatif kenar boşluğu yerleşimi korur.
            style={styles.eyeHit}
            onPress={() => setHidden((h) => !h)}
          >
            <Icon name={hidden ? 'eye' : 'eye-off'} size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="labelSm" color="error" style={styles.fieldNote}>
          {error}
        </Text>
      ) : hint ? (
        <Text color="onSurfaceVariant" style={styles.fieldNote}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

/** Kayıt onay kutusu (maket): 22×22, 7 köşe; seçili mürekkep dolgu + lime tik. */
export function ConsentCheckbox({
  value,
  onValueChange,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={13}
      onPress={() => onValueChange(!value)}
      style={[
        styles.check,
        value
          ? { backgroundColor: colors.hero, borderColor: colors.hero }
          : { backgroundColor: 'transparent', borderColor: colors.outline },
      ]}
    >
      {value ? <Icon name="check" size={14} color={colors.accent} strokeWidth={3} /> : null}
    </Pressable>
  );
}

/** "veya" ayıracı. */
export function OrDivider({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.divider}>
      <View style={[styles.dividerLine, { backgroundColor: colors.surfaceContainerHigh }]} />
      <Text color="onSurfaceVariant" style={styles.dividerLabel}>
        {label}
      </Text>
      <View style={[styles.dividerLine, { backgroundColor: colors.surfaceContainerHigh }]} />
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
      // 20pt satır + 2×14 iç boşluk = 48pt dokunma alanı; negatif kenar boşluğu yerleşimi korur.
      hitSlop={{ left: 8, right: 8 }}
      style={({ pressed }) => [styles.linkHit, pressed && styles.pressed, disabled && styles.disabled]}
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
    { borderColor: colors.surfaceContainerHigh },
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

/** Supabase'in gönderdiği e-posta kodunun uzunluğu (Auth → Email OTP Length). */
export const EMAIL_OTP_LENGTH = 8;

/**
 * 8 kutulu OTP girişi. Görünmez bir TextInput kutuların üstünde durur (yapıştırma, SMS/e-posta
 * otomatik doldurma, number-pad çalışır). Doğrulama 6–10 haneyi kabul eder; daha uzun girişte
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
  const count = Math.min(maxLength, Math.max(EMAIL_OTP_LENGTH, digits.length));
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
        <RNTextInput maxFontSizeMultiplier={1.4}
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
  eyeHit: { padding: 14, margin: -14 },
  linkHit: { paddingVertical: 14, marginVertical: -14 },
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
  },
  subtitle: {
    marginTop: 10,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 15,
    lineHeight: 22,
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
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 14,
    lineHeight: 20,
  },
  fieldWrap: {
    width: '100%',
    gap: spacing.sm,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    gap: 10,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    paddingHorizontal: spacing.lg,
  },
  fieldInput: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontSize: 16,
    paddingVertical: 14,
  },
  fieldNote: {
    fontSize: 13,
    lineHeight: 18,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 18,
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
