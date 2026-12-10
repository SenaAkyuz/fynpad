import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text as RNText, StyleSheet, TextInput } from 'react-native';
import Animated, {
  FadeIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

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

/**
 * Klavyeden gelen metni temizler: yalnız rakam ve tek ondalık ayraç kalır (harf, boşluk, eksi
 * yapıştırılsa da), ayraç dilin ayracına çevrilir ("12.5" → "12,5" TR), baştaki sıfırlar atılır
 * ("007" → "7", "0,5" kalır) ve tam kısım 12 haneyle sınırlanır.
 */
export function sanitizeAmountText(raw: string, sep: ',' | '.'): string {
  const s = raw.replace(/[^0-9.,]/g, '');
  const i = s.search(/[.,]/);
  const int = (i < 0 ? s : s.slice(0, i)).replace(/^0+(?=\d)/, '').slice(0, 12);
  if (i < 0) return int;
  return `${int || '0'}${sep}${s.slice(i + 1).replace(/[.,]/g, '')}`;
}

/**
 * Kayıtlı tutar → düzenlenebilir metin. Küsuratlı tutar para biriminin hane sayısıyla yazılır
 * (12.5 EUR → "12,50"; düzenleme ekranında "€12,5" görünmesin), tam tutar küsuratsız kalır ("12").
 */
export function amountToText(value: number, sep: ',' | '.', decimals: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  const text = Number.isInteger(value) || decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
  return text.replace('.', sep);
}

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
  const decimals = currencyDecimals(currency);
  const [text, setText] = useState(() => amountToText(value, sep, decimals));
  const [focused, setFocused] = useState(false);
  const reduceMotion = useReducedMotion();

  // Hareket: her tuşta rakamlar çok kısa "nefes alır" (1 → 1.04 → 1); imleç yavaşça yanıp söner.
  const pulse = useSharedValue(1);
  const bump = () => {
    if (reduceMotion) return;
    pulse.set(withSequence(withTiming(1.04, { duration: 70 }), withTiming(1, { duration: 140 })));
  };
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));
  const blink = useSharedValue(1);
  useEffect(() => {
    if (!focused || reduceMotion) {
      cancelAnimation(blink);
      blink.set(1);
      return;
    }
    blink.set(
      withRepeat(
        withSequence(
          withDelay(450, withTiming(0, { duration: 180 })),
          withDelay(250, withTiming(1, { duration: 180 }))
        ),
        -1
      )
    );
    return () => cancelAnimation(blink);
  }, [focused, reduceMotion, blink]);
  const caretStyle = useAnimatedStyle(() => ({ opacity: blink.get() }));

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
      setText(amountToText(safe, sep, decimals));
    }
  }, [value, sep, decimals]);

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
    // iOS, opaklığı 0 olan görünüme dokunuşu iletmez: gizli girdiye dokunmak klavyeyi açmazdı.
    // Bütün alan dokunulabilir; dokununca gizli girdi odaklanır (Android'de girdi zaten alır).
    <Pressable
      style={styles.wrap}
      onPress={() => inputRef.current?.focus()}
      accessible={false}
      importantForAccessibility="no"
    >
      <Animated.View
        style={[styles.row, pulseStyle]}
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
          // Giriş (FadeIn) dış katmanda, yanıp sönme iç katmanda: ikisi aynı opacity'yi ezmesin.
          <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(120)}>
            <Animated.View
              style={[
                styles.caret,
                caretStyle,
                { height: Math.round(size * 0.8), backgroundColor: hero ? colors.accent : colors.onSurface },
              ]}
            />
          </Animated.View>
        ) : null}
      </Animated.View>

      <TextInput maxFontSizeMultiplier={1.4}
        ref={inputRef}
        value={text}
        onChangeText={(raw) => {
          const next = limitDecimals(sanitizeAmountText(raw, sep), decimals);
          if (next !== textRef.current) bump();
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
    </Pressable>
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
