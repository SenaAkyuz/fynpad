import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatTransactionDate } from '@/lib/format';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale, Transaction } from '@/types';

export type TransactionItemProps = {
  transaction: Transaction;
  /** çağıran tarafça çözülmüş kategori (Part 5: DB-driven) */
  category?: Category;
  locale: Locale;
  /** verilirse satır tıklanabilir olur (→ düzenle/sil modal'ı) */
  onPress?: () => void;
  /**
   * 'row' (varsayılan): zeminsiz satır — ListGroup içinde kullanılır (ayırıcıları grup çizer).
   * 'card': kendi beyaz yuvarlak zemini olan tekil satır.
   */
  variant?: 'row' | 'card';
};

/** Satırlar arası ayırıcının soldan girintisi (16 padding + 40 ikon + 14 boşluk). */
export const TRANSACTION_ROW_INSET = 70;

/**
 * İşlem satırı: nötr yuvarlak ikon + başlık (not) + alt satır (kategori, tarih) + tutar.
 * Gelir yeşil (+), gider mürekkep (−). onPress verilirse satır Pressable olur.
 */
function TransactionItemBase({ transaction, category, locale, onPress, variant = 'row' }: TransactionItemProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const income = transaction.kind === 'income';
  const categoryName = category ? t(category.name) : '';
  const title = transaction.note ?? categoryName;
  const subtitle = [categoryName, formatTransactionDate(transaction.date, locale)].filter(Boolean).join(', ');
  const amountColor = income ? colors.secondary : colors.onSurface;

  const containerStyle = [
    styles.row,
    variant === 'card' && [styles.card, { backgroundColor: colors.surfaceContainerLowest }],
  ];

  const inner = (
    <>
      <View style={[styles.iconBox, { backgroundColor: colors.surfaceContainer }]}>
        <Icon name={(category?.icon as IconName) ?? 'more-horizontal'} size={19} color={colors.onSurface} />
      </View>
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
            {title}
          </Text>
          {/* Tekrarlayan işlem etiketi (brief: sabit/değişken ayırt edilebilsin). */}
          {transaction.recurringRuleId ? (
            <Icon name="repeat" size={13} color={colors.onSurfaceVariant} />
          ) : null}
        </View>
        <Text numberOfLines={1} style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>
          {subtitle}
        </Text>
      </View>
      <AmountText
        amount={income ? transaction.amount : -transaction.amount}
        currency={transaction.currency}
        locale={locale}
        size={15}
        signed
        color={amountColor}
        dimColor={amountColor}
      />
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [containerStyle, pressed && { backgroundColor: colors.surfaceContainerLow }]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={containerStyle}>{inner}</View>;
}

/**
 * memo: uzun listelerde (SectionList) parent yeniden render olduğunda, prop'ları değişmeyen
 * satırların yeniden render edilmesini önler. transaction/category referansları React Query
 * cache'inden stabil geldiği için etkili olur.
 */
export const TransactionItem = memo(TransactionItemBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    minHeight: 64,
  },
  card: {
    borderRadius: radii.xl - 4,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    flexShrink: 1,
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  subtitle: {
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 17,
  },
});
