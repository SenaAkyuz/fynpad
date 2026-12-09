import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type ReadOnlyFieldProps = {
  label?: string;
  value: string;
  /** Alanın altında küçük yardım metni. */
  hint?: string;
  containerStyle?: ViewStyle;
  testID?: string;
};

/**
 * Salt okunur değer alanı: `TextInput`'un devre dışı görünümüyle aynı (etiket, #F7F7F8 dolgu,
 * soluk metin, ipucu) ama native giriş alanı DEĞİL.
 *
 * Neden: RN Android'de `editable={false}` bir TextInput yine EditText'tir ve
 * `ReactEditText.onAttachedToWindow` onu seçilebilir yapar. Seçim olunca Android'in
 * TextClassifier'ı e-posta/telefon gibi değerler için "E-posta/Gmail" eylemi önerir ve
 * dokunuş mail yazma ekranını açar. Burada değer seçilemez, veri algılamasız düz metindir.
 */
export function ReadOnlyField({ label, value, hint, containerStyle, testID }: ReadOnlyFieldProps) {
  const { colors } = useTheme();
  const a11yLabel = [label, value].filter(Boolean).join(', ');

  return (
    <View
      style={[styles.container, containerStyle]}
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={a11yLabel}
      accessibilityHint={hint}
    >
      {label ? (
        <Text variant="labelMd" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          { backgroundColor: colors.surfaceContainerLow, borderColor: colors.surfaceContainerLow },
        ]}
      >
        <Text
          selectable={false}
          dataDetectorType="none"
          numberOfLines={1}
          ellipsizeMode="middle"
          style={[styles.value, { color: colors.outline }]}
        >
          {value}
        </Text>
      </View>
      {hint ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.below}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

// Ölçüler TextInput ile birebir (54pt, 16px köşe, 1.5 kenar, 16/400 metin) — iki alan alt alta
// durduğunda aynı görünsün.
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
  value: {
    flex: 1,
    fontFamily: 'Geist_400Regular',
    fontSize: 16,
    lineHeight: 22,
    paddingVertical: 14,
  },
  below: {
    marginTop: spacing.sm,
  },
});
