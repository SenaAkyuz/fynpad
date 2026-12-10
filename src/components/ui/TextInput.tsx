import { forwardRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  StyleSheet,
  TextInput as RNTextInput,
  View,
  type TextInputProps as RNTextInputProps,
  type ViewStyle,
} from 'react-native';

import { ErrorText } from '@/components/ui/ErrorText';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type TextInputProps = Omit<RNTextInputProps, 'style'> & {
  label?: string;
  /** i18n ile çevrilmiş hata metni (varsa) */
  error?: string;
  /** Alanın altında küçük yardım metni (hata yoksa gösterilir). */
  hint?: string;
  /** sol slot */
  leftIcon?: ReactNode;
  /** sağ slot override (secureTextEntry verilmemişse) */
  rightIcon?: ReactNode;
  containerStyle?: ViewStyle;
  /**
   * Alan dolgusu. 'paper' (varsayılan): beyaz sheet/kart üstünde #F2F3F5. 'white': kâğıt sayfa
   * zemininde beyaz alan.
   */
  fill?: 'paper' | 'white';
};

/**
 * Alan (maket): üstte 14/500 etiket, 54pt kâğıt dolgu (#F2F3F5), kenarsız, 16px köşe. Odakta mürekkep
 * kenar, hatada kırmızı kenar; salt okunur alan #F7F7F8 + soluk metin. React Hook Form ile uyumlu (forwardRef).
 */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  {
    label,
    error,
    hint,
    leftIcon,
    rightIcon,
    secureTextEntry,
    editable = true,
    containerStyle,
    fill = 'paper',
    onFocus,
    onBlur,
    ...rest
  },
  ref
) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);

  const disabled = !editable;
  const fillColor = disabled
    ? colors.surfaceContainerLow
    : fill === 'white'
      ? colors.surfaceContainerLowest
      : colors.background;
  // Dinlenmede kenar dolguyla aynı renk (görünmez); odakta mürekkep, hatada kırmızı.
  const borderColor = error ? colors.error : focused ? colors.onSurface : fillColor;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text variant="labelMd" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          {
            backgroundColor: fillColor,
            borderColor,
          },
        ]}
      >
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
        <RNTextInput maxFontSizeMultiplier={1.4}
          ref={ref}
          editable={editable}
          secureTextEntry={hidden}
          placeholderTextColor={colors.outline}
          style={[styles.input, { color: disabled ? colors.outline : colors.onSurface }]}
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
            hitSlop={10}
            onPress={() => setHidden((h) => !h)}
            style={styles.rightIcon}
          >
            <Icon name={hidden ? 'eye' : 'eye-off'} size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        ) : rightIcon ? (
          <View style={styles.rightIcon}>{rightIcon}</View>
        ) : null}
      </View>
      {error ? (
        <ErrorText style={styles.below}>{error}</ErrorText>
      ) : hint ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.below}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    marginBottom: spacing.sm,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    paddingHorizontal: spacing.lg,
  },
  leftIcon: {
    marginRight: spacing.md,
  },
  input: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontSize: 16,
    paddingVertical: 14,
  },
  rightIcon: {
    marginLeft: spacing.md,
  },
  below: {
    marginTop: spacing.sm,
  },
});
