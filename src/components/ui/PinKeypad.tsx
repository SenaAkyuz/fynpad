import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/useTheme';

export type PinKeypadProps = {
  onDigit: (d: string) => void;
  onDelete: () => void;
  /** verilirse 4. satırın sol tuşu biyometrik tetikler */
  onBiometric?: () => void;
  disabled?: boolean;
  /** 'dark': mürekkep zemin (kilit ekranı) koyu tuşlar. 'light': kâğıt zemin beyaz tuşlar. */
  tone?: 'light' | 'dark';
  /** Erişilebilirlik etiketleri (i18n çağıran tarafta). */
  deleteLabel?: string;
  biometricLabel?: string;
};

const GAP = 10;

/**
 * 4×3 PIN keypad: 3 kolonlu ızgara, 64pt yükseklik (kısa ekranda 56), 20 köşe.
 * Her basışta light haptic. 4. satır: [bio?][0][del].
 */
export function PinKeypad({
  onDigit,
  onDelete,
  onBiometric,
  disabled = false,
  tone = 'light',
  deleteLabel,
  biometricLabel,
}: PinKeypadProps) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const keyHeight = height < 700 ? 56 : 64;
  const dark = tone === 'dark';
  const fg = dark ? colors.onHero : colors.onSurface;
  const rows = ['123', '456', '789'];

  const press = (fn: () => void) => () => {
    if (disabled) {
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    fn();
  };

  const digitKey = (d: string) => (
    <KeyButton
      key={d}
      label={d}
      height={keyHeight}
      tone={tone}
      onPress={press(() => onDigit(d))}
      disabled={disabled}
    >
      <Text allowFontScaling={false} style={[styles.digit, { color: fg }]}>
        {d}
      </Text>
    </KeyButton>
  );

  return (
    <View style={[styles.grid, disabled && styles.gridDisabled]}>
      {rows.map((row) => (
        <View key={row} style={styles.row}>
          {row.split('').map(digitKey)}
        </View>
      ))}
      <View style={styles.row}>
        {onBiometric ? (
          <KeyButton
            label={biometricLabel}
            height={keyHeight}
            tone={tone}
            onPress={press(onBiometric)}
            disabled={disabled}
            ghost
          >
            <Icon name="scan-face" size={26} color={dark ? colors.accent : colors.onSurface} />
          </KeyButton>
        ) : (
          <View style={[styles.key, { height: keyHeight }]} />
        )}
        {digitKey('0')}
        <KeyButton
          label={deleteLabel}
          height={keyHeight}
          tone={tone}
          onPress={press(onDelete)}
          disabled={disabled}
          ghost
        >
          <Icon name="delete" size={24} color={fg} />
        </KeyButton>
      </View>
    </View>
  );
}

function KeyButton({
  children,
  onPress,
  disabled,
  height,
  tone,
  label,
  ghost = false,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled: boolean;
  height: number;
  tone: 'light' | 'dark';
  label?: string;
  /** ghost = arka plansız (bio / delete tuşları) */
  ghost?: boolean;
}) {
  const { colors } = useTheme();
  const bg = tone === 'dark' ? colors.heroContainer : colors.surfaceContainerLowest;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        { height },
        !ghost && { backgroundColor: bg },
        pressed && styles.pressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    gap: GAP,
  },
  gridDisabled: {
    opacity: 0.5,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  key: {
    flex: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.97 }],
  },
  digit: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 26,
    lineHeight: 32,
    fontVariant: ['tabular-nums'],
  },
});
