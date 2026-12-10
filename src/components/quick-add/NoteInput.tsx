import { useTranslation } from 'react-i18next';
import { TextInput as RNTextInput, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { ErrorText } from '@/components/ui/ErrorText';
import { Icon } from '@/components/ui/Icon';
import { TextInput } from '@/components/ui/TextInput';
import { type ToneName } from '@/theme/tones';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type NoteInputProps = {
  value: string;
  onChange: (text: string) => void;
  error?: string;
  /**
   * true → beyaz bir grubun içinde ikonlu, kenarsız satır (Quick Add / işlem düzenleme).
   * false (varsayılan) → etiketli dolgulu alan.
   */
  inline?: boolean;
  /** Verilirse ikon, bu tonda küçük kare karo (34) içinde çizilir (canlı grup satırları). */
  tone?: ToneName;
};

/** Opsiyonel not (tek satır, max 200 karakter). */
export function NoteInput({ value, onChange, error, inline = false, tone }: NoteInputProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  if (!inline) {
    return (
      <TextInput maxFontSizeMultiplier={1.4}
        label={t('quickAdd.note')}
        placeholder={t('quickAdd.notePlaceholder')}
        value={value}
        onChangeText={onChange}
        maxLength={200}
        error={error}
      />
    );
  }

  return (
    <View>
      <View style={styles.row}>
        {tone ? (
          <CategoryIcon icon="file-text" tone={tone} size={34} shape="square" />
        ) : (
          <Icon name="file-text" size={18} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        )}
        <RNTextInput maxFontSizeMultiplier={1.4}
          accessibilityLabel={t('quickAdd.note')}
          placeholder={t('quickAdd.notePlaceholder')}
          placeholderTextColor={colors.outline}
          value={value}
          onChangeText={onChange}
          maxLength={200}
          returnKeyType="done"
          style={[styles.input, { color: colors.onSurface }]}
        />
      </View>
      {error ? <ErrorText style={styles.error}>{error}</ErrorText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
  },
  input: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontSize: 15,
    lineHeight: 20,
    paddingVertical: spacing.md,
  },
  error: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
