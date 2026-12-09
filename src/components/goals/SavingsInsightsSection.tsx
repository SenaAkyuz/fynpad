import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/ListGroup';
import { Text } from '@/components/ui/Text';
import { useGoalInsights } from '@/hooks/useInsights';
import { useAppStore } from '@/stores/useAppStore';
import { getTone, type ToneName } from '@/theme/tones';
import { useTheme } from '@/theme/useTheme';
import type { Insight, Locale } from '@/types';
import { useRouter } from '@/lib/navigation';

/** HeroScreen kâğıt sayfası: yatay 16 boşluk, en fazla 600 genişlik. */
const SHEET_PADDING = 16;
const MAX_WIDTH = 600;
const CARD_GAP = 12;

/**
 * Birikim önerileri (tur 4): yatay, kaydırınca oturan (snap) kartlar. Her kartta ton karosu ikon,
 * büyük bir rakam (aylık tutar / yüzde / bu ayki birikim), tek satır başlık ve tek kısa satır.
 * Yeşil = yolunda, sky (yumuşak lime) = öneri, coral = uyarı. Hiç öneri yoksa bölüm çizilmez.
 */
export function SavingsInsightsSection() {
  const { t } = useTranslation();
  const { insights } = useGoalInsights();
  const { width } = useWindowDimensions();

  if (insights.length === 0) return null;

  const sheetWidth = Math.min(width, MAX_WIDTH);
  const single = insights.length === 1;
  // Tek kartta tam genişlik; birden fazlasında bir sonraki kart kenardan görünür (kaydırma ipucu).
  const cardWidth = single
    ? sheetWidth - SHEET_PADDING * 2
    : Math.min(260, Math.round((sheetWidth - SHEET_PADDING * 2) * 0.76));

  return (
    <View style={styles.section}>
      <SectionTitle
        title={t('goals.savingsInsights.title')}
        meta={insights.length > 1 ? String(insights.length) : undefined}
      />
      <ScrollView
        horizontal
        scrollEnabled={!single}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardWidth + CARD_GAP}
        snapToAlignment="start"
        disableIntervalMomentum
        style={styles.bleed}
        contentContainerStyle={styles.scrollContent}
      >
        {insights.map((insight) => (
          <SuggestionCard key={insight.id} insight={insight} width={cardWidth} />
        ))}
      </ScrollView>
    </View>
  );
}

type CardModel = {
  tone: ToneName;
  icon: IconName;
  /** Büyük rakam (biçimlenmiş metin). */
  figure?: string;
  /** Rakamın yanındaki küçük birim (ör. "/ay"). */
  unit?: string;
  headline: string;
  line: string;
};

/** Insight → kısa kart içeriği. Bilinmeyen tür: başlık + açıklama (2 satır sınırlı). */
function useCardModel(insight: Insight, locale: Locale): CardModel {
  const { t } = useTranslation();
  const tp = insight.titleParams ?? {};
  const dp = insight.descParams ?? {};
  const name = String(tp.name ?? '');

  switch (insight.kind) {
    case 'required_monthly_savings':
      return {
        tone: 'neutral',
        icon: 'trending-up',
        figure: String(dp.amount ?? ''),
        unit: t('goals.savingsInsights.perMonth', { defaultValue: '/ay' }),
        headline: name,
        line: t('goals.savingsInsights.byDate', { date: dp.deadline, defaultValue: '{{date}} tarihine kadar' }),
      };
    case 'goal_deadline': {
      const pct = Number(dp.percent ?? 0);
      return {
        tone: 'coral',
        icon: 'target',
        figure: locale === 'tr' ? `%${pct}` : `${pct}%`,
        headline: name,
        line: t('goals.daysLeft', { count: Number(dp.days ?? 0) }),
      };
    }
    case 'monthly_savings_check': {
      const positive = insight.severity !== 'warning';
      return {
        tone: positive ? 'green' : 'coral',
        icon: positive ? 'check' : 'alert-triangle',
        figure: String(dp.actual ?? ''),
        headline: positive
          ? t('goals.savingsInsights.onTrack', { defaultValue: 'Bu ay yolundasın' })
          : t('goals.savingsInsights.behind', { defaultValue: 'Bu ay biraz geridesin' }),
        line: t('goals.savingsInsights.required', {
          amount: dp.required,
          defaultValue: 'Gereken {{amount}}',
        }),
      };
    }
    default:
      return {
        tone: insight.severity === 'warning' ? 'coral' : 'neutral',
        icon: (insight.iconName ?? 'activity') as IconName,
        headline: t(insight.titleKey, insight.titleParams),
        line: t(insight.descKey, insight.descParams),
      };
  }
}

/** Biçimlenmiş tutarda ondalık kısmı (ve sondaki sembolü) soluk/küçük çizer — AmountText dili. */
function splitDecimals(text: string, locale: Locale): [string, string] {
  const sep = locale === 'tr' ? ',' : '.';
  const idx = text.lastIndexOf(sep);
  if (idx <= 0 || !/\d/.test(text.slice(idx + 1, idx + 2))) return [text, ''];
  return [text.slice(0, idx), text.slice(idx)];
}

/** Tek öneri kartı: nötr zemin, ikon karosu, büyük rakam, başlık + tek satır. actionTarget → dokunulur. */
function SuggestionCard({ insight, width }: { insight: Insight; width: number }) {
  const { colors, resolved } = useTheme();
  const router = useRouter();
  const locale = useAppStore((s) => s.locale);
  const dark = resolved === 'dark';
  const model = useCardModel(insight, locale);
  const tone = getTone(model.tone, dark);
  const hasAction = !!insight.actionTarget;

  const onPress = () => {
    if (insight.actionTarget) {
      router.push(insight.actionTarget as never);
    }
  };

  const [head, tail] = model.figure ? splitDecimals(model.figure, locale) : ['', ''];
  // Kart nötr yüzey, karo nötr; renk yalnızca anlam taşır (uyarı kırmızı, yolunda yeşil).
  const tileBg = colors.surfaceContainer;
  const accent = tone.name === 'neutral' ? colors.onSurfaceVariant : tone.fg;
  const iconColor = tone.name === 'neutral' ? colors.onSurface : tone.fg;

  return (
    <Pressable
      accessibilityRole={hasAction ? 'button' : undefined}
      accessibilityLabel={[model.headline, model.figure, model.line].filter(Boolean).join(', ')}
      disabled={!hasAction}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { width, backgroundColor: colors.surfaceContainerLowest },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.iconTile, { backgroundColor: tileBg }]}>
          <Icon name={model.icon} size={18} color={iconColor} strokeWidth={2.2} />
        </View>
        {hasAction ? (
          <View style={[styles.arrow, { backgroundColor: tileBg }]}>
            <Icon name="arrow-up-right" size={15} color={colors.onSurface} strokeWidth={2} />
          </View>
        ) : null}
      </View>

      {model.figure ? (
        <Text
          style={[styles.figure, { color: colors.onSurface }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          maxFontSizeMultiplier={1.15}
        >
          {head}
          {tail ? <Text style={[styles.figureTail, { color: accent }]}>{tail}</Text> : null}
          {model.unit ? <Text style={[styles.figureUnit, { color: accent }]}>{` ${model.unit}`}</Text> : null}
        </Text>
      ) : null}

      <View style={styles.texts}>
        <Text style={[styles.headline, { color: colors.onSurface }]} numberOfLines={model.figure ? 1 : 2}>
          {model.headline}
        </Text>
        <Text
          style={[styles.line, { color: colors.onSurfaceVariant }]}
          numberOfLines={model.figure ? 1 : 2}
        >
          {model.line}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  bleed: { marginHorizontal: -SHEET_PADDING },
  scrollContent: { paddingHorizontal: SHEET_PADDING, gap: CARD_GAP },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  card: {
    borderRadius: 24,
    padding: 16,
    gap: 14,
    minHeight: 172,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconTile: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  arrow: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  figure: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'],
    marginTop: 'auto',
  },
  figureTail: { fontSize: 19, letterSpacing: 0 },
  figureUnit: { fontFamily: 'Geist_500Medium', fontWeight: '500', fontSize: 15, letterSpacing: 0 },
  texts: { gap: 2 },
  headline: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 15, lineHeight: 20 },
  line: { fontFamily: 'Geist_400Regular', fontWeight: '400', fontSize: 13, lineHeight: 18 },
});
