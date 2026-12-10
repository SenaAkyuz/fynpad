import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text as RNText, StyleSheet, TextInput, View } from 'react-native';

import { currencyDecimals, limitDecimals, roundForCurrency } from '@/lib/currencies';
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
  /** 'hero': mürekkep kart üstünde (kırık beyaz rakam, soluk ondalık). Varsayılan açık zemin. */
  tone?: 'default' | 'hero';
  /** Tutarın önündeki işaret ('−' gider / '+' gelir). */
  sign?: '+' | '−';
  /** İşaretin rengi (verilmezse soluk renk). */
  signColor?: string;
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
 * üstte görünmez (opacity 0) durur ve dokunma/klavye/erişilebilirliği o yönetir. Ekranda
 * YALNIZCA çizilen metin görünür. Odaktayken ince bir imleç çubuğu gösterilir.
 * keyboardType decimal-pad, validation pozitif > 0 (form şemasında).
 */
export function AmountInput({
  value,
  onChange,
  currency,
  locale,
  size = 52,
  tone = 'default',
  sign,
  signColor,
}: AmountInputProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const inputRef = useRef<TextInput>(null);
  const sep = locale === 'tr' ? ',' : '.';
  const [text, setText] = useState(value > 0 ? String(value).replace('.', sep) : '');
  const [focused, setFocused] = useState(false);
  const decimals = currencyDecimals(currency);

  // Küsuratsız para birimine geçilirse (ör. TRY → JPY) tutar tam sayıya yuvarlanır.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    if (decimals === 0 && value > 0 && !Number.isInteger(value)) {
      onChangeRef.current(roundForCurrency(value, currency));
    }
    // Yalnızca para birimi değişince.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency]);

  // Dışarıdan değişirse (form reset, hazır tutar seçimi) metni form değeriyle eşitle. Yalnızca
  // `value` prop'u gerçekten değiştiğinde ve metnin gösterdiği sayıdan farklıysa çalışır; kullanıcı
  // yazarken metin ile değer zaten aynı sayıdır ("12," → 12), bu yüzden yazım bozulmaz.
  const textRef = useRef(text);
  textRef.current = text;
  const lastValue = useRef(value);
  useEffect(() => {
    if (value === lastValue.current) return;
    lastValue.current = value;
    const safe = Number.isFinite(value) ? value : 0;
    if (parseAmount(textRef.current) !== safe) {
      setText(safe > 0 ? String(safe).replace('.', sep) : '');
    }
  }, [value, sep]);

  const hero = tone === 'hero';
  const empty = text.length === 0;
  // "842,5" → "842" + ",5" (ondalık kısım küçük ve soluk).
  const splitAt = text.search(/[.,]/);
  const intPart = empty ? '0' : splitAt >= 0 ? text.slice(0, splitAt) : text;
  const decPart =
    empty && decimals > 0 ? `${sep}00` : !empty && splitAt >= 0 ? text.slice(splitAt) : '';

  const strong = hero ? colors.offWhite : colors.onSurface;
  const dim = hero ? colors.onHeroVariant : colors.outline;
  const mainColor = empty ? dim : strong;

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
          {sign ? <RNText style={[styles.symbol, { color: signColor ?? dim }]}>{`${sign}`}</RNText> : null}
          <RNText style={[styles.symbol, { color: dim }]}>{currencySymbol(currency)}</RNText>
          {intPart}
          <RNText style={{ fontSize: Math.round(size * 0.62), letterSpacing: -0.5, color: dim }}>
            {decPart}
          </RNText>
        </RNText>
        {focused ? (
          <View
            style={[
              styles.caret,
              { height: Math.round(size * 0.8), backgroundColor: hero ? colors.accent : colors.onSurface },
            ]}
          />
        ) : null}
      </View>

      <TextInput
        ref={inputRef}
        value={text}
        onChangeText={(raw) => {
          const next = limitDecimals(raw, decimals);
          setText(next);
          onChange(parseAmount(next));
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType={decimals === 0 ? 'number-pad' : 'decimal-pad'}
        inputMode={decimals === 0 ? 'numeric' : 'decimal'}
        caretHidden
        contextMenuHidden
        selectionColor="transparent"
        underlineColorAndroid="transparent"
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
  // opacity 0: bazı Android sürümlerinde 'transparent' metin rengi yine çiziliyor ve görünen
  // tutarın arkasında küçük ikinci bir rakam olarak beliriyordu. opacity 0 ile girdinin metni,
  // seçim tutamakları ve alt çizgisi hiç çizilmez; dokunma/odak/klavye yine çalışır.
  hiddenInput: {
    opacity: 0,
    color: 'transparent',
    backgroundColor: 'transparent',
    fontSize: 16,
    textAlign: 'center',
    padding: 0,
  },
});
