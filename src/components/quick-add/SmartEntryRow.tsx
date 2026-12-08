import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput as RNTextInput, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type SmartEntryRowProps = {
  /** Metni ayrıştırıp formu doldurur; hiçbir şey tanınmadıysa false döner. */
  onApply: (text: string) => boolean;
};

/**
 * "Yazarak ekle" satırı: "dün 250 TL market" → tutar, tarih, para birimi, hesap, not ve kategori
 * formda önceden dolar. Ayrıştırma tamamen cihazda yapılır; kayıt yine kullanıcının onayıyla olur.
 */
export function SmartEntryRow({ onApply }: SmartEntryRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [missed, setMissed] = useState(false);

  const apply = () => {
    const value = text.trim();
    if (!value) return;
    const ok = onApply(value);
    setMissed(!ok);
    if (ok) setText('');
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.row, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name="edit-3" size={17} color={colors.onSurfaceVariant} strokeWidth={1.9} />
        <RNTextInput
          accessibilityLabel={t('quickAdd.smartLabel')}
          accessibilityHint={t('quickAdd.smartHint')}
          placeholder={t('quickAdd.smartPlaceholder')}
          placeholderTextColor={colors.outline}
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (missed) setMissed(false);
          }}
          onSubmitEditing={apply}
          returnKeyType="done"
          maxLength={200}
          autoCorrect={false}
          style={[styles.input, { color: colors.onSurface }]}
        />
        {text.trim() ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('quickAdd.smartApply')}
            onPress={apply}
            hitSlop={8}
            style={({ pressed }) => [
              styles.apply,
              { backgroundColor: colors.primary },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={2.4} />
          </Pressable>
        ) : null}
      </View>
      {missed ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.hint}>
          {t('quickAdd.smartNothing')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    minHeight: 46,
    paddingLeft: spacing.md + 2,
    paddingRight: 6,
    borderRadius: radii.lg,
  },
  input: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontSize: 15,
    lineHeight: 20,
    paddingVertical: 10,
  },
  apply: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { paddingHorizontal: 4 },
  pressed: { opacity: 0.8 },
});
