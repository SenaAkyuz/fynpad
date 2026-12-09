import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { SUPPORTED_CURRENCIES, suggestedCurrencies, symbolOf } from '@/lib/currencies';
import { SCRIM, radii, spacing } from '@/theme/tokens';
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
  const insets = useSafeAreaInsets();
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
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={close}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surfaceContainerLowest, paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: colors.surfaceContainerHighest }]} />
          <View style={styles.header}>
            <Text variant="headlineMd" accessibilityRole="header" style={styles.flex} numberOfLines={1}>
              {title ?? t('currencies.pickTitle')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={4}
              onPress={close}
              style={({ pressed }) => [
                styles.close,
                { backgroundColor: colors.surfaceContainer },
                pressed && styles.pressed,
              ]}
            >
              <Icon name="x" size={20} color={colors.onSurface} strokeWidth={2} />
            </Pressable>
          </View>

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
                accessibilityLabel={t('common.clear', { defaultValue: 'Temizle' })}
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
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: SCRIM },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  sheet: {
    height: '82%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    gap: 12,
  },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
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
