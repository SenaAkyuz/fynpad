import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { SUPPORTED_CURRENCIES, suggestedCurrencies, symbolOf } from '@/lib/currencies';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

/** Türkçe/İngilizce büyük-küçük harf ve aksan duyarsız arama anahtarı. */
export function currencySearchKey(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i');
}

/** Arama: ISO kodu, yerel adı veya sembolü içeriyorsa eşleşir. */
export function matchCurrency(code: Currency, name: string, query: string): boolean {
  const q = currencySearchKey(query.trim());
  if (!q) return true;
  return (
    currencySearchKey(code).includes(q) ||
    currencySearchKey(name).includes(q) ||
    symbolOf(code).trim().toLocaleLowerCase('tr') === q
  );
}

type Row = { kind: 'header'; key: string; label: string } | { kind: 'item'; key: string; code: Currency };

/**
 * Uygulamanın TEK para birimi seçicisi: alttan açılan sayfa, üstte arama, "Önerilen" (ana para
 * birimi + yaygınlar) ve alfabetik tüm 30 para birimi. Formlar, Hızlı ekle ve Ayarlar bunu kullanır.
 */
export function CurrencyPicker({
  visible,
  value,
  title,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: Currency | null | undefined;
  title?: string;
  onSelect: (c: Currency) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  // Seçili satır: nötr zemin; seçimi lime onay işareti taşır (pastel lime tint kaldırıldı).
  const selectedBg = colors.surfaceContainerLow;
  const main = useMainCurrency();
  const [query, setQuery] = useState('');

  const rows = useMemo<Row[]>(() => {
    const name = (c: Currency) => t(`currencies.${c}`);
    const all = [...SUPPORTED_CURRENCIES].sort((a, b) => a.localeCompare(b));
    if (query.trim()) {
      return all
        .filter((c) => matchCurrency(c, name(c), query))
        .map((c) => ({ kind: 'item' as const, key: c, code: c }));
    }
    const suggested = suggestedCurrencies(main, value ?? null);
    return [
      { kind: 'header', key: 'h-suggested', label: t('currencies.suggested') },
      ...suggested.map((c) => ({ kind: 'item' as const, key: `s-${c}`, code: c })),
      { kind: 'header', key: 'h-all', label: t('currencies.allCurrencies') },
      ...all.map((c) => ({ kind: 'item' as const, key: c, code: c })),
    ];
  }, [query, main, value, t]);

  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      title={title ?? t('currencies.pickTitle')}
      onClose={close}
      height="82%"
      bodyStyle={styles.body}
    >
      <View style={[styles.search, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name="search" size={18} color={colors.onSurfaceVariant} strokeWidth={2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('currencies.searchPlaceholder')}
          placeholderTextColor={colors.onSurfaceVariant}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel={t('currencies.searchPlaceholder')}
          style={[styles.input, { color: colors.onSurface }]}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.clear')}
            hitSlop={8}
            onPress={() => setQuery('')}
          >
            <Icon name="x" size={16} color={colors.onSurfaceVariant} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.list}
        ListEmptyComponent={
          <Text variant="bodyMd" color="onSurfaceVariant" style={styles.empty}>
            {t('currencies.noMatch')}
          </Text>
        }
        renderItem={({ item }) => {
          if (item.kind === 'header') {
            return (
              <Text variant="labelSm" color="onSurfaceVariant" style={styles.sectionLabel}>
                {item.label}
              </Text>
            );
          }
          const active = item.code === value;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${item.code}, ${t(`currencies.${item.code}`)}`}
              onPress={() => {
                onSelect(item.code);
                close();
              }}
              style={({ pressed }) => [
                styles.row,
                active && { backgroundColor: selectedBg },
                pressed && !active && { backgroundColor: colors.surfaceContainer },
              ]}
            >
              <View
                style={[
                  styles.badge,
                  { backgroundColor: active ? colors.accent : colors.surfaceContainer },
                ]}
              >
                <Text
                  variant="labelMd"
                  style={{ color: active ? colors.onAccent : colors.onSurface }}
                  numberOfLines={1}
                >
                  {symbolOf(item.code).trim()}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text variant="titleSm">{item.code}</Text>
                <Text variant="caption" color="onSurfaceVariant" numberOfLines={1}>
                  {t(`currencies.${item.code}`)}
                </Text>
              </View>
              {item.code === main ? (
                <Text variant="labelSm" color="onSurfaceVariant">
                  {t('currencies.mainBadge')}
                </Text>
              ) : null}
              {active ? (
                <View style={[styles.check, { backgroundColor: colors.accent }]}>
                  <Icon name="check" size={14} color={colors.onAccent} strokeWidth={3} />
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  input: { flex: 1, fontFamily: 'Geist_400Regular', fontSize: 16, paddingVertical: 10 },
  list: { flex: 1 },
  sectionLabel: { paddingHorizontal: spacing.xs, paddingTop: 14, paddingBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: radii.lg,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { textAlign: 'center', paddingVertical: spacing.xl },
});
