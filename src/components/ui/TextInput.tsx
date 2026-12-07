import { forwardRef, useState, type ReactNode } from 'react';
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
};

/**
 * Alan: üstte etiket, beyaz dolgu + ince kenar (kâğıt ve beyaz zeminde okunur), 16px köşe. Odakta mürekkep kenar,
 * hatada kırmızı kenar. React Hook Form ile uyumlu (forwardRef).
 */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { label, error, hint, leftIcon, rightIcon, secureTextEntry, editable = true, containerStyle, onFocus, onBlur, ...rest },
  ref
) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);

  const borderColor = error ? colors.error : focused ? colors.onSurface : colors.outlineVariant;
  const disabled = !editable;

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
            backgroundColor: disabled ? colors.surfaceContainer : colors.surfaceContainerLowest,
            borderColor,
          },
        ]}
      >
        {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
        <RNTextInput
          ref={ref}
          editable={editable}
          secureTextEntry={hidden}
          placeholderTextColor={colors.outline}
          style={[styles.input, { color: disabled ? colors.onSurfaceVariant : colors.onSurface }]}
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
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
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
