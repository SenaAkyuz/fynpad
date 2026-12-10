import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { ListGroup } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useGoalInsights } from '@/hooks/useInsights';
import { useAppStore } from '@/stores/useAppStore';
import { useTheme } from '@/theme/useTheme';
import type { Insight, Locale } from '@/types';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/** Bu ekranın kendi rotası: buraya yönlenen öneri dokunulabilir çizilmez (aynı ekrana gitmez). */
const GOALS_ROUTE = '/(tabs)/goals';

type Tint = 'default' | 'warning' | 'positive';

type RowModel = {
  /** Satırın konusu: hedef adı ya da rakamın ne olduğu. */
  title: string;
  /** Rakamın neye göre olduğu (tarih, gereken tutar, kalan gün). */
  sub: string;
  subTint?: Tint;
  /** Sağdaki birincil rakam (biçimlenmiş). */
  figure?: string;
  figureTint?: Tint;
  /** Rakamın hemen altındaki kısa etiketi ("aylık gereken", "geride"). */
  caption?: string;
  captionTint?: Tint;
};

/**
 * Birikim önerileri: beyaz grupta kompakt anahtar–değer satırları. Solda konu + neye göre olduğu,
 * sağda tek rakam ve hemen altında rakamın etiketi; açıklama paragrafı yok. Renk yalnızca anlam
 * taşır (geride kırmızı). Bölüm başlığında sayı rozeti yok. Hiç öneri yoksa bölüm çizilmez.
 */
export function SavingsInsightsSection() {
  const { t } = useTranslation();
  const { insights } = useGoalInsights();

  if (insights.length === 0) return null;

  return (
    <ListGroup title={t('goals.savingsInsights.title')}>
      {insights.map((insight) => (
        <SuggestionRow key={insight.id} insight={insight} />
      ))}
    </ListGroup>
  );
}

/** Insight → satır içeriği. Bilinmeyen tür: başlık + kısa açıklama, rakamsız. */
function useRowModel(insight: Insight, locale: Locale): RowModel {
  const { t } = useTranslation();
  const tp = insight.titleParams ?? {};
  const dp = insight.descParams ?? {};
  const name = String(tp.name ?? '');

  switch (insight.kind) {
    case 'required_monthly_savings':
      return {
        title: name,
        sub: t('goals.savingsInsights.byDate', { date: dp.deadline, defaultValue: '{{date}} tarihine kadar' }),
        figure: String(dp.amount ?? ''),
        caption: t('goals.savingsInsights.monthlyNeeded', { defaultValue: 'aylık gereken' }),
      };
    case 'goal_deadline': {
      const pct = Number(dp.percent ?? 0);
      return {
        title: name,
        sub: t('goals.daysLeft', { count: Number(dp.days ?? 0) }),
        subTint: 'warning',
        figure: locale === 'tr' ? `%${pct}` : `${pct}%`,
        caption: t('goals.savingsInsights.progressShort', { defaultValue: 'birikti' }),
      };
    }
    case 'monthly_savings_check': {
      const behind = insight.severity === 'warning';
      const met = Number(dp.met) === 1;
      return {
        // Para birimi başına bir satır: başlık para birimini taşır, aynı başlık tekrarlanmaz.
        title: dp.currency
          ? t('goals.savingsInsights.thisMonthIn', { currency: dp.currency })
          : t('goals.savingsInsights.savedThisMonth', { defaultValue: 'Bu ay biriken' }),
        // Solda eklenen ve gereken tek cümlede; sağda okunacak tek rakam: karşılandıysa eklenen
        // tutar, değilse EKSİK tutar (küçük alt etikette değil, ana rakam olarak).
        sub: t('goals.savingsInsights.addedOfRequired', { actual: dp.actual, required: dp.required }),
        figure: String((met ? dp.actual : dp.missing) ?? ''),
        figureTint: !met && behind ? 'warning' : 'default',
        caption: met ? t('goals.savingsInsights.met') : t('goals.savingsInsights.shortLabel'),
        captionTint: met ? 'positive' : behind ? 'warning' : 'default',
      };
    }
    default:
      return {
        title: t(insight.titleKey, insight.titleParams),
        sub: t(insight.descKey, insight.descParams),
      };
  }
}

/** Biçimlenmiş tutarda ondalık kısmı (ve sondaki sembolü) soluk çizmek için böler. */
function splitDecimals(text: string, locale: Locale): [string, string] {
  const sep = locale === 'tr' ? ',' : '.';
  const idx = text.lastIndexOf(sep);
  if (idx <= 0 || !/\d/.test(text.slice(idx + 1, idx + 2))) return [text, ''];
  return [text.slice(0, idx), text.slice(idx)];
}

function SuggestionRow({ insight }: { insight: Insight }) {
  const { colors } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const m = useRowModel(insight, locale);
  const hasAction = !!insight.actionTarget && insight.actionTarget !== GOALS_ROUTE;

  const tint = (v: Tint | undefined, fallback: string) =>
    v === 'warning' ? colors.tertiary : v === 'positive' ? colors.secondary : fallback;

  const [head, tail] = m.figure ? splitDecimals(m.figure, locale) : ['', ''];
  const figureColor = tint(m.figureTint, colors.onSurface);

  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole={hasAction ? 'button' : undefined}
      accessibilityLabel={[m.title, m.figure, m.caption, m.sub].filter(Boolean).join(', ')}
      disabled={!hasAction}
      onPress={() => {
        if (hasAction) router.push(insight.actionTarget as never);
      }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceContainerLow }]}
    >
      <View style={styles.left}>
        <Text style={[styles.title, { color: colors.onSurface }]} numberOfLines={m.figure ? 1 : 2}>
          {m.title}
        </Text>
        <Text style={[styles.sub, { color: tint(m.subTint, colors.onSurfaceVariant) }]} numberOfLines={2}>
          {m.sub}
        </Text>
      </View>

      {m.figure ? (
        <View style={styles.right}>
          <Text
            style={[styles.figure, { color: figureColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            maxFontSizeMultiplier={1.3}
          >
            {head}
            {tail ? (
              <Text style={{ color: m.figureTint && m.figureTint !== 'default' ? figureColor : colors.onSurfaceVariant }}>
                {tail}
              </Text>
            ) : null}
          </Text>
          {m.caption ? (
            <Text
              style={[styles.caption, { color: tint(m.captionTint, colors.onSurfaceVariant) }]}
              numberOfLines={1}
            >
              {m.caption}
            </Text>
          ) : null}
        </View>
      ) : null}

      {hasAction ? <Icon name="chevron-right" size={18} color={colors.outline} /> : null}
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  left: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: 'Geist_500Medium', fontWeight: '500', fontSize: 15, lineHeight: 20 },
  sub: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
  right: { alignItems: 'flex-end', maxWidth: '50%', gap: 1 },
  figure: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  caption: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 12, lineHeight: 16, textAlign: 'right' },
});
