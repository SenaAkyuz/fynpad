import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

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
  /** Biyometrik tuş ikonu: 'face' (Face ID / yüz) veya 'fingerprint'. Varsayılan 'face'. */
  biometricKind?: 'face' | 'fingerprint';
  /** Tuş çapı (pt). Verilmezse ekran yüksekliği/genişliğine göre 56–76 arası seçilir. */
  keySize?: number;
};

/** Lucide "fingerprint" (ikon setinde yok; yalnızca bu tuş için satır içi). */
const FINGERPRINT_PATHS =
  '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/>' +
  '<path d="M14 13.12c0 2.38 0 6.38-1 8.88"/>' +
  '<path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/>' +
  '<path d="M2 12a10 10 0 0 1 18-6"/>' +
  '<path d="M2 16h.01"/>' +
  '<path d="M21.8 16c.2-2 .131-5.354 0-6"/>' +
  '<path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/>' +
  '<path d="M8.65 22c.21-.66.45-1.32.57-2"/>' +
  '<path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>';

/**
 * Ekrana göre tuş çapı: uzun ekranda 76, kısa ekranda (iPhone SE ~667) 60'a iner; dar ekranda
 * (320) 3 tuş + 2 aralık sütuna sığacak şekilde sınırlanır. Hiçbir boyda kırpılmaz.
 */
export function usePinKeySize(override?: number): number {
  const { width, height } = useWindowDimensions();
  if (override) return override;
  const byHeight = height < 640 ? 56 : height < 700 ? 60 : height < 780 ? 68 : height < 860 ? 72 : 76;
  // Sütun: min(ekran, 420) − 2×24 yan boşluk; 3 tuş + 2 × (0.36·çap) aralık.
  const byWidth = Math.floor((Math.min(width, 420) - 48) / 3.72);
  return Math.max(52, Math.min(byHeight, byWidth));
}

/**
 * 4×3 PIN keypad: yuvarlak tuşlar (çap 56–76, ekrana göre), rakamlar 28/500. Her basışta light
 * haptic. 4. satır: [bio?][0][sil]. Biyometri ve sil tuşları zeminsiz; basılınca dolgu görünür.
 */
export function PinKeypad({
  onDigit,
  onDelete,
  onBiometric,
  disabled = false,
  tone = 'light',
  deleteLabel,
  biometricLabel,
  biometricKind = 'face',
  keySize,
}: PinKeypadProps) {
  const { colors } = useTheme();
  const size = usePinKeySize(keySize);
  const colGap = Math.round(size * 0.36);
  const rowGap = Math.round(size * 0.2);
  const digitSize = Math.round(size * 0.37);
  const dark = tone === 'dark';
  const fg = dark ? colors.offWhite : colors.onSurface;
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
      size={size}
      tone={tone}
      onPress={press(() => onDigit(d))}
      disabled={disabled}
    >
      <Text
        allowFontScaling={false}
        style={[styles.digit, { color: fg, fontSize: digitSize, lineHeight: digitSize + 6 }]}
      >
        {d}
      </Text>
    </KeyButton>
  );

  const bioColor = dark ? colors.accent : colors.onSurface;
  const iconSize = Math.round(size * 0.36);

  return (
    <View style={[styles.grid, { gap: rowGap }, disabled && styles.gridDisabled]}>
      {rows.map((row) => (
        <View key={row} style={[styles.row, { gap: colGap }]}>
          {row.split('').map(digitKey)}
        </View>
      ))}
      <View style={[styles.row, { gap: colGap }]}>
        {onBiometric ? (
          <KeyButton
            label={biometricLabel}
            size={size}
            tone={tone}
            onPress={press(onBiometric)}
            disabled={disabled}
            ghost
          >
            {biometricKind === 'fingerprint' ? (
              <SvgXml
                xml={
                  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
                  `stroke="${bioColor}" stroke-width="1.9" stroke-linecap="round" ` +
                  `stroke-linejoin="round">${FINGERPRINT_PATHS}</svg>`
                }
                width={iconSize}
                height={iconSize}
              />
            ) : (
              <Icon name="scan-face" size={iconSize} color={bioColor} />
            )}
          </KeyButton>
        ) : (
          <View style={{ width: size, height: size }} />
        )}
        {digitKey('0')}
        <KeyButton
          label={deleteLabel}
          size={size}
          tone={tone}
          onPress={press(onDelete)}
          disabled={disabled}
          ghost
        >
          <Icon name="delete" size={Math.round(size * 0.33)} color={fg} />
        </KeyButton>
      </View>
    </View>
  );
}

function KeyButton({
  children,
  onPress,
  disabled,
  size,
  tone,
  label,
  ghost = false,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled: boolean;
  size: number;
  tone: 'light' | 'dark';
  label?: string;
  /** ghost = arka plansız (bio / delete tuşları); basılıyken dolgu görünür */
  ghost?: boolean;
}) {
  const { colors } = useTheme();
  const bg = tone === 'dark' ? colors.heroContainer : colors.surfaceContainerLowest;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        { width: size, height: size, borderRadius: size / 2 },
        (!ghost || pressed) && { backgroundColor: bg },
        pressed && (ghost ? styles.ghostPressed : styles.pressed),
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: {
    alignSelf: 'center',
  },
  gridDisabled: {
    opacity: 0.4,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  key: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
    transform: [{ scale: 0.94 }],
  },
  ghostPressed: {
    transform: [{ scale: 0.94 }],
  },
  digit: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
