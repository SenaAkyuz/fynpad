import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, TextInput as RNTextInput, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { InfoButton } from '@/components/ui/InfoButton';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type SmartEntryRowProps = {
  /** Metni ayrıştırıp formu doldurur; hiçbir şey tanınmadıysa false döner. */
  onApply: (text: string) => boolean;
  /** Fiş tara (cihaz içi OCR). Verilmezse düğme görünmez. */
  onScan?: () => void;
  scanning?: boolean;
  /** Sesle ekle (cihaz içi tanıma). Verilmezse düğme görünmez. */
  onVoice?: () => void;
  listening?: boolean;
  /** Dinlerken tanınan metin (salt okunur gösterilir). */
  liveText?: string | null;
  /** Cihaz içi tanıma yok: mikrofon soluk görünür, dokununca kısa bilgi balonu açılır. */
  voiceUnavailable?: boolean;
  /**
   * İsteğe bağlı kontrollü metin: ekran yazılmış ama uygulanmamış metni bilir; "Kaydet"e
   * basılınca önce onu uygular (kullanıcı ayrıca ✓'ye basmak zorunda kalmaz).
   */
  value?: string;
  onChangeValue?: (text: string) => void;
};

/**
 * "Yazarak ekle" satırı: "dün 250 TL market" → tutar, tarih, para birimi, hesap, not ve kategori
 * formda önceden dolar. Ayrıştırma tamamen cihazda yapılır; kayıt yine kullanıcının onayıyla olur.
 */
export function SmartEntryRow({
  onApply,
  onScan,
  scanning,
  onVoice,
  listening,
  liveText,
  voiceUnavailable,
  value: controlled,
  onChangeValue,
}: SmartEntryRowProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [own, setOwn] = useState('');
  const text = controlled ?? own;
  const setText = (v: string) => {
    if (onChangeValue) onChangeValue(v);
    else setOwn(v);
  };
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
        <RNTextInput maxFontSizeMultiplier={1.4}
          accessibilityLabel={t('quickAdd.smartLabel')}
          accessibilityHint={t('quickAdd.smartHint')}
          placeholder={t(listening ? 'quickAdd.voiceListening' : 'quickAdd.smartPlaceholder')}
          placeholderTextColor={colors.outline}
          value={listening ? (liveText ?? '') : text}
          editable={!listening}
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
        {text.trim() && !listening ? (
          <MotionPressable scaleTo={PRESS_SCALE.icon}
            accessibilityRole="button"
            accessibilityLabel={t('quickAdd.smartApply')}
            onPress={apply}
            hitSlop={8}
            style={({ pressed }) => [
              styles.apply,
              { backgroundColor: colors.accent },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="check" size={16} color={colors.onAccent} strokeWidth={2.4} />
          </MotionPressable>
        ) : (
          <>
            {onVoice && voiceUnavailable ? (
              <InfoButton
                icon="mic"
                size={18}
                title={t('quickAdd.voice')}
                body={t(Platform.OS === 'ios' ? 'quickAdd.voice_unsupported_ios' : 'quickAdd.voice_unsupported')}
                color={colors.outline}
                style={styles.apply}
              />
            ) : onVoice ? (
              <RoundAction
                icon={listening ? 'square' : 'mic'}
                label={t(listening ? 'quickAdd.voiceStop' : 'quickAdd.voice')}
                onPress={onVoice}
                active={listening}
              />
            ) : null}
            {onScan ? (
              scanning ? (
                <View style={styles.apply}>
                  <Spinner />
                </View>
              ) : (
                <RoundAction icon="scan-text" label={t('quickAdd.receipt')} onPress={onScan} />
              )
            ) : null}
          </>
        )}
      </View>
      {missed ? (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.hint}>
          {t('quickAdd.smartNothing')}
        </Text>
      ) : null}
    </View>
  );
}

function RoundAction({
  icon,
  label,
  onPress,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <MotionPressable scaleTo={PRESS_SCALE.icon}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active ? { selected: true } : undefined}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.apply,
        active ? { backgroundColor: colors.accent } : null,
        pressed && styles.pressed,
      ]}
    >
      <Icon
        name={icon}
        size={18}
        color={active ? colors.onAccent : colors.onSurfaceVariant}
        strokeWidth={1.9}
      />
    </MotionPressable>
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
