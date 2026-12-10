import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AmountText } from '@/components/ui/AmountText';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { categoryLabel } from '@/lib/categories';
import { intlDateLocale, toISODate } from '@/lib/format';
import { radii } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Category, Locale, Transaction } from '@/types';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

export type TransactionItemProps = {
  transaction: Transaction;
  /** çağıran tarafça çözülmüş kategori (Part 5: DB-driven) */
  category?: Category;
  locale: Locale;
  /** verilirse satır tıklanabilir olur (→ düzenle/sil modal'ı) */
  onPress?: () => void;
  /**
   * 'row' (varsayılan): zeminsiz satır — gün kartı / ListGroup içinde kullanılır (ayırıcıları kap çizer).
   * 'card': kendi beyaz yuvarlak zemini olan tekil satır.
   */
  variant?: 'row' | 'card';
};

const TILE = 40;
const ROW_X = 16;
const ROW_GAP = 12;

/** Satırlar arası ayırıcının soldan girintisi (16 padding + 40 karo + 12 boşluk). */
export const TRANSACTION_ROW_INSET = ROW_X + TILE + ROW_GAP;

/**
 * Kayıt saati ("14:32"): yalnızca işlem, oluşturulduğu gün tarihlenmişse anlamlıdır
 * (geçmişe tarihlenen işlemde kayıt saati yanıltıcı olur → gösterilmez).
 */
function formatEntryTime(tx: Transaction, locale: Locale): string {
  // Tekrarlayan kuraldan üretilen işlemin "kayıt saati" sistemin işi oluşturduğu andır (ör. 03:05).
  if (!tx.createdAt || tx.recurringRuleId) return '';
  const created = new Date(tx.createdAt);
  if (Number.isNaN(created.getTime()) || toISODate(created) !== tx.date) return '';
  return new Intl.DateTimeFormat(intlDateLocale(locale), { hour: '2-digit', minute: '2-digit' }).format(created);
}

/**
 * İşlem satırı: 40'lık karo (gelir yeşil tint, gider yumuşak lime; tekrarlayan işlemde alt satırda
 * küçük "repeat" işareti) + başlık (not ya da kategori) + alt satır (kategori · saat) + 16/600 tutar
 * (gelir yeşil +, gider mürekkep −). Tarih gün başlığında durduğu için satırda tekrarlanmaz.
 */
function TransactionItemBase({ transaction, category, locale, onPress, variant = 'row' }: TransactionItemProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const income = transaction.kind === 'income';
  const categoryName = category ? categoryLabel(category, t) : '';
  const title = transaction.note ?? categoryName;
  const time = formatEntryTime(transaction, locale);
  const recurring = Boolean(transaction.recurringRuleId);
  // Alt satır: (not varsa) kategori · kayıt saati. Boş kalırsa tekrarlayan işlemde "Tekrarlayan",
  // diğerlerinde gelir/gider etiketi.
  const subtitle =
    [transaction.note ? categoryName : '', time].filter(Boolean).join(' · ') ||
    (recurring
      ? t('planning.recurring')
      : t(income ? 'transactions.filters.income' : 'transactions.filters.expense'));
  const amountColor = income ? colors.secondary : colors.onSurface;

  const containerStyle = [
    styles.row,
    variant === 'card' && [styles.card, { backgroundColor: colors.surfaceContainerLowest }],
  ];

  const inner = (
    <>
      <View style={styles.tile}>
        <CategoryIcon icon={category?.icon} category={category} size={TILE} />
      </View>
      <View style={styles.texts}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        <View style={styles.subRow}>
          {/* Tekrarlayan işlem: alt satırın başında küçük, soluk "repeat" işareti (karo üstünde
              koyu rozet listede kalabalık yapıyordu). */}
          {recurring ? (
            <Icon name="repeat" size={12} color={colors.onSurfaceVariant} strokeWidth={2.2} />
          ) : null}
          <Text numberOfLines={1} style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>
            {subtitle}
          </Text>
        </View>
      </View>
      <AmountText
        amount={income ? transaction.amount : -transaction.amount}
        currency={transaction.currency}
        locale={locale}
        size={15}
        weight="600"
        signed
        color={amountColor}
        dimColor={amountColor}
        shrinkToFit
        style={styles.amount}
      />
    </>
  );

  if (onPress) {
    return (
      <MotionPressable scaleTo={PRESS_SCALE.row}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [
          containerStyle,
          pressed && [styles.pressed, { backgroundColor: colors.surfaceContainerLow }],
        ]}
      >
        {inner}
      </MotionPressable>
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
    gap: ROW_GAP,
    paddingVertical: 10,
    paddingHorizontal: ROW_X,
    minHeight: 60,
  },
  card: {
    borderRadius: radii.xl - 4,
  },
  pressed: {
    opacity: 0.85,
  },
  tile: {
    width: TILE,
    height: TILE,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: 'Geist_500Medium',
    fontWeight: '500',
    fontSize: 15,
    lineHeight: 20,
  },
  subtitle: {
    flexShrink: 1,
    fontFamily: 'Geist_400Regular',
    fontWeight: '400',
    fontSize: 13,
    lineHeight: 17,
  },
  amount: {
    flexShrink: 0,
    maxWidth: '48%',
    textAlign: 'right',
  },
});
