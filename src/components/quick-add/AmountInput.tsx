import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text as RNText, StyleSheet, TextInput, View } from 'react-native';

import { currencySymbol } from '@/lib/format';
import { spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency, Locale } from '@/types';

export type AmountInputProps = {
  value: number;
  onChange: (value: number) => void;
  currency: Currency;
  locale: Locale;
  /** Ana rakam boyutu (varsayılan 52). Uzun tutarlarda otomatik küçülür. */
  size?: number;
};

/** Metin → sayı. Hem ',' hem '.' ondalık ayraç kabul; geçersiz → 0. */
function parseAmount(text: string): number {
  const normalized = text.replace(/[^0-9.,]/g, '').replace(',', '.');
  const n = Number.parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Büyük ortalanmış tutar girişi: soluk para sembolü + Geist 600 rakamlar + küçük soluk ondalık.
 *
 * Görünen metin ayrı çizilir (ondalığı küçük/soluk gösterebilmek için); gerçek <TextInput />
 * üstte şeffaf durur ve dokunma/klavye/erişilebilirliği o yönetir. Odaktayken ince bir imleç
 * çubuğu gösterilir. keyboardType decimal-pad, validation pozitif > 0 (form şemasında).
 */
export function AmountInput({ value, onChange, currency, locale, size = 52 }: AmountInputProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const inputRef = useRef<TextInput>(null);
  const [text, setText] = useState(value > 0 ? String(value) : '');
  const [focused, setFocused] = useState(false);

  // Dışarıdan sıfırlanırsa (form reset) input'u da temizle.
  useEffect(() => {
    if (value === 0 && parseAmount(text) !== 0) {
      setText('');
    }
  }, [value, text]);

  const sep = locale === 'tr' ? ',' : '.';
  const empty = text.length === 0;
  // "842,5" → "842" + ",5" (ondalık kısım küçük ve soluk).
  const splitAt = text.search(/[.,]/);
  const intPart = empty ? '0' : splitAt >= 0 ? text.slice(0, splitAt) : text;
  const decPart = empty ? `${sep}00` : splitAt >= 0 ? text.slice(splitAt) : '';

  const mainColor = empty ? colors.outline : colors.onSurface;

  return (
    <View style={styles.wrap}>
      <View
        style={styles.row}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        pointerEvents="none"
      >
        <RNText
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.5}
          maxFontSizeMultiplier={1.15}
          style={[
            styles.amount,
            {
              fontSize: size,
              lineHeight: Math.round(size * 1.15),
              letterSpacing: -size * 0.04,
              color: mainColor,
            },
          ]}
        >
          <RNText style={[styles.symbol, { color: colors.outline }]}>{currencySymbol(currency)}</RNText>
          {intPart}
          <RNText style={{ fontSize: Math.round(size * 0.62), letterSpacing: -0.5, color: colors.outline }}>
            {decPart}
          </RNText>
        </RNText>
        {focused ? (
          <View
            style={[styles.caret, { height: Math.round(size * 0.8), backgroundColor: colors.onSurface }]}
          />
        ) : null}
      </View>

      <TextInput
        ref={inputRef}
        value={text}
        onChangeText={(next) => {
          setText(next);
          onChange(parseAmount(next));
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="decimal-pad"
        inputMode="decimal"
        caretHidden
        selectionColor="transparent"
        accessibilityLabel={t('quickAdd.amount')}
        accessibilityValue={{ text: empty ? t('quickAdd.amountPlaceholder') : `${text} ${currency}` }}
        style={[StyleSheet.absoluteFill, styles.hiddenInput]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '100%',
    gap: 2,
  },
  amount: {
    flexShrink: 1,
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  symbol: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
  },
  caret: {
    width: 2,
    borderRadius: 1,
  },
  hiddenInput: {
    color: 'transparent',
    fontSize: 16,
    textAlign: 'center',
    padding: 0,
  },
});
