import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Logo } from '@/components/ui/Logo';
import { Spinner } from '@/components/ui/Spinner';
import { Text } from '@/components/ui/Text';
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { formatAbsoluteDate, toISODate } from '@/lib/format';
import { isPremiumFeature, type Feature } from '@/lib/entitlements';
import {
  loadPlans,
  manageSubscription,
  purchasePlan,
  restorePlans,
  type PlanChoice,
} from '@/lib/purchases';
import { useAppStore } from '@/stores/useAppStore';
import { useIsPremium, usePremiumStore } from '@/stores/usePremiumStore';
import { getTone, type ToneName } from '@/theme/tones';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

/** Hero'daki önizleme karoları: en çok fark yaratan üç araç. */
const HIGHLIGHTS: { icon: IconName; key: string }[] = [
  { icon: 'calendar', key: 'calendar' },
  { icon: 'scan-text', key: 'receipt' },
  { icon: 'trending-up', key: 'netWorth' },
];

/** Premium'un içeriği: üç başlık altında, her biri gerçek bir araç. */
const GROUPS: {
  key: string;
  tone: ToneName;
  items: { icon: IconName; key: string }[];
}[] = [
  {
    key: 'plan',
    tone: 'neutral',
    items: [
      { icon: 'calendar', key: 'calendar' },
      { icon: 'bar-chart', key: 'summaries' },
      { icon: 'bell', key: 'reminders' },
    ],
  },
  {
    key: 'capture',
    tone: 'neutral',
    items: [
      { icon: 'scan-text', key: 'receipt' },
      { icon: 'mic', key: 'voice' },
      { icon: 'file-spreadsheet', key: 'import' },
    ],
  },
  {
    key: 'see',
    tone: 'neutral',
    items: [
      { icon: 'trending-up', key: 'netWorth' },
      { icon: 'globe', key: 'fx' },
      { icon: 'smartphone', key: 'widget' },
    ],
  },
];

type LoadState = 'loading' | 'ready' | 'unavailable' | 'error';

export default function PremiumScreen() {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const dark = resolved === 'dark';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useAppStore((s) => s.locale);
  const params = useLocalSearchParams<{ feature?: string }>();
  const feature =
    params.feature && isPremiumFeature(params.feature as Feature)
      ? (params.feature as Feature)
      : null;
  useScreenStatusBar('light');
  // Android modalında güvenli alan üst boşluğu 0 gelebilir: durum çubuğu yüksekliğine düş.
  const topInset =
    Platform.OS === 'android' ? Math.max(insets.top, StatusBar.currentHeight ?? 0) : insets.top;

  const premium = useIsPremium();
  const snapshot = usePremiumStore((s) => s.snapshot);
  const storeAvailable = usePremiumStore((s) => s.storeAvailable);

  const [state, setState] = useState<LoadState>('loading');
  const [plans, setPlans] = useState<PlanChoice[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const list = await loadPlans();
      if (!list || list.length === 0) {
        setState('unavailable');
        return;
      }
      setPlans(list);
      setSelected((cur) => cur ?? (list.find((p) => p.period === 'year') ?? list[0]).id);
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    if (!premium) void load();
  }, [premium, load, storeAvailable]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const plan = plans.find((p) => p.id === selected) ?? null;

  const perPeriod = (p: PlanChoice) =>
    t(p.period === 'year' ? 'premium.perYear' : 'premium.perMonth', {
      price: p.priceString,
    });

  const onBuy = async () => {
    if (!plan || busy) return;
    setBusy('buy');
    const res = await purchasePlan(plan);
    setBusy(null);
    if (res === 'purchased') {
      // Kullanıcı geldiği araca döner (kilit kalkmıştır); ikinci kez çarpıya basmaz.
      close();
      Alert.alert(t('premium.thanksTitle'), t('premium.thanksBody'));
    } else if (res === 'pending') {
      Alert.alert(t('premium.title'), t('premium.pending'));
    } else if (res === 'failed') {
      Alert.alert(t('premium.title'), t('premium.purchaseFailed'));
    }
  };

  const onRestore = async () => {
    if (busy) return;
    setBusy('restore');
    const found = await restorePlans();
    setBusy(null);
    if (found) close();
    Alert.alert(
      t('premium.restore'),
      t(
        found == null
          ? 'premium.restoreFailed'
          : found
            ? 'premium.restored'
            : 'premium.restoreNone',
      ),
    );
  };

  const cta = plan
    ? plan.trialDays
      ? t('premium.ctaTrial', { count: plan.trialDays })
      : t('premium.cta')
    : t('premium.cta');

  // Satın almadan önce açıkça: deneme süresi, sonraki ücret, otomatik yenileme, iptal yolu.
  const disclosure = plan
    ? plan.trialDays
      ? t('premium.disclosureTrial', {
          count: plan.trialDays,
          price: perPeriod(plan),
        })
      : t('premium.disclosure', { price: perPeriod(plan) })
    : '';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero: mürekkep zemin, logo + lime Premium etiketi, öne çıkan üç araç. */}
        <View style={[styles.hero, { backgroundColor: colors.hero, paddingTop: topInset + 8 }]}>
            <View style={styles.heroTop}>
            <View style={styles.brand}>
              <Logo tone="dark" size={18} />
              <View style={[styles.pill, { backgroundColor: colors.accent }]}>
                <Text variant="labelSm" style={{ color: colors.onAccent }}>
                  Premium
                </Text>
              </View>
            </View>
            <IconButton
              icon="x"
              tone="hero"
              accessibilityLabel={t('common.close')}
              onPress={close}
            />
          </View>
          <Text variant="headlineXlMobile" style={[styles.headline, { color: colors.onHero }]}>
            {t('premium.headline')}
          </Text>
          <Text variant="bodyMd" style={{ color: colors.onHeroVariant }}>
            {feature ? t(`premium.features.${feature}.body`) : t('premium.subhead')}
          </Text>
          <View style={styles.highlights}>
            {HIGHLIGHTS.map((h, i) => {
              const lead = i === 0;
              return (
                <View
                  key={h.key}
                  style={[
                    styles.highlight,
                    {
                      backgroundColor: lead ? colors.accent : colors.heroContainer,
                    },
                  ]}
                >
                  <Icon
                    name={h.icon}
                    size={20}
                    color={lead ? colors.onAccent : colors.accent}
                    strokeWidth={1.9}
                  />
                  <Text
                    variant="labelSm"
                    numberOfLines={2}
                    style={{ color: lead ? colors.onAccent : colors.onHero }}
                  >
                    {t(`premium.items.${h.key}.title`)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          {premium ? (
            <ActiveCard
              renewsOn={
                snapshot?.expiresAt
                  ? formatAbsoluteDate(toISODate(new Date(snapshot.expiresAt)), locale)
                  : null
              }
              willRenew={!!snapshot?.willRenew}
              trial={snapshot?.periodType === 'TRIAL'}
              onManage={() => void manageSubscription(snapshot?.managementURL ?? null)}
            />
          ) : null}

          {GROUPS.map((g) => {
            const tone = getTone(g.tone, dark);
            return (
              <View key={g.key} style={styles.group}>
                <Text variant="labelSm" color="onSurfaceVariant" style={styles.groupTitle}>
                  {t(`premium.groups.${g.key}`)}
                </Text>
                <View style={[styles.list, { backgroundColor: colors.surfaceContainerLowest }]}>
                  {g.items.map((it, i) => (
                    <View
                      key={it.key}
                      style={[
                        styles.item,
                        i > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: colors.outlineVariant,
                        },
                      ]}
                    >
                      <View style={[styles.tile, { backgroundColor: tone.bg }]}>
                        <Icon name={it.icon} size={18} color={tone.fg} strokeWidth={1.9} />
                      </View>
                      <View style={styles.itemText}>
                        <Text variant="labelMd">{t(`premium.items.${it.key}.title`)}</Text>
                        <Text variant="labelSm" color="onSurfaceVariant">
                          {t(`premium.items.${it.key}.body`)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            );
          })}

          <View style={[styles.adFree, { backgroundColor: colors.hero }]}>
            <View style={[styles.check, { backgroundColor: colors.accent }]}>
              <Icon name="check" size={14} color={colors.onAccent} strokeWidth={2.6} />
            </View>
            <Text variant="labelMd" style={[styles.flex, { color: colors.onHero }]}>
              {t('premium.adFree')}
            </Text>
          </View>

          <Text variant="labelSm" color="onSurfaceVariant" style={styles.freeNote}>
            {t('premium.freeStays')}
          </Text>

          {!premium ? (
            <View style={styles.buy}>
              {state === 'loading' ? (
                <View style={styles.center}>
                  <Spinner />
                </View>
              ) : state !== 'ready' ? (
                <View style={styles.center}>
                  <Text variant="bodyMd" color="onSurfaceVariant" style={styles.textCenter}>
                    {t(state === 'unavailable' ? 'premium.unavailable' : 'premium.loadFailed')}
                  </Text>
                  <Button label={t('common.retry')} variant="outline" onPress={() => void load()} />
                </View>
              ) : (
                <>
                  <View accessibilityRole="radiogroup" style={styles.plans}>
                    {plans.map((p) => (
                      <PlanRow
                        key={p.id}
                        plan={p}
                        selected={p.id === selected}
                        onPress={() => setSelected(p.id)}
                        price={perPeriod(p)}
                      />
                    ))}
                  </View>
                  <Button
                    label={cta}
                    onPress={() => void onBuy()}
                    loading={busy === 'buy'}
                    disabled={!plan || busy != null}
                  />
                  <Text variant="labelSm" color="onSurfaceVariant" style={styles.disclosure}>
                    {disclosure}
                  </Text>
                </>
              )}
            </View>
          ) : null}

          <View style={styles.links}>
            <LinkText
              label={t('premium.restore')}
              onPress={() => void onRestore()}
              busy={busy === 'restore'}
            />
            <LinkText label={t('settings.termsOfService')} onPress={() => router.push('/terms')} />
            <LinkText label={t('settings.privacyPolicy')} onPress={() => router.push('/privacy')} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function PlanRow({
  plan,
  selected,
  onPress,
  price,
}: {
  plan: PlanChoice;
  selected: boolean;
  onPress: () => void;
  price: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const yearly = plan.period === 'year';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.plan,
        {
          backgroundColor: selected ? colors.hero : colors.surfaceContainerLowest,
          borderColor: selected ? colors.hero : colors.outlineVariant,
        },
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.radio,
          { borderColor: selected ? colors.accent : colors.outline },
          selected && { backgroundColor: colors.accent },
        ]}
      >
        {selected ? <Icon name="check" size={12} color={colors.onAccent} strokeWidth={3} /> : null}
      </View>
      <View style={styles.flex}>
        <View style={styles.planTitleRow}>
          <Text variant="labelMd" style={selected && { color: colors.onHero }}>
            {t(yearly ? 'premium.yearly' : 'premium.monthly')}
          </Text>
          {plan.trialDays ? (
            <View style={[styles.pill, { backgroundColor: colors.accent }]}>
              <Text variant="labelSm" style={{ color: colors.onAccent }}>
                {t('premium.trialPill', { count: plan.trialDays })}
              </Text>
            </View>
          ) : null}
        </View>
        {yearly && plan.perMonthString ? (
          <Text
            variant="labelSm"
            color="onSurfaceVariant"
            style={selected && { color: colors.onHeroVariant }}
          >
            {t('premium.perMonthEquiv', { price: plan.perMonthString })}
          </Text>
        ) : null}
      </View>
      <Text variant="labelMd" style={selected && { color: colors.onHero }}>
        {price}
      </Text>
    </Pressable>
  );
}

function ActiveCard({
  renewsOn,
  willRenew,
  trial,
  onManage,
}: {
  renewsOn: string | null;
  willRenew: boolean;
  trial: boolean;
  onManage: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const status = renewsOn
    ? t(trial ? 'premium.trialEnds' : willRenew ? 'premium.renewsOn' : 'premium.endsOn', {
        date: renewsOn,
      })
    : t('premium.activeNoDate');
  return (
    <View style={[styles.active, { backgroundColor: colors.surfaceContainerLowest }]}>
      <View style={styles.activeTop}>
        <View style={[styles.pill, { backgroundColor: colors.accent }]}>
          <Text variant="labelSm" style={{ color: colors.onAccent }}>
            {t('premium.active')}
          </Text>
        </View>
      </View>
      <Text variant="bodyMd">{status}</Text>
      <Button label={t('premium.manage')} variant="outline" onPress={onManage} />
    </View>
  );
}

function LinkText({
  label,
  onPress,
  busy,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} disabled={busy}>
      {busy ? (
        <Spinner />
      ) : (
        <Text variant="labelSm" color="onSurfaceVariant" style={styles.link}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 44,
    gap: 8,
    overflow: 'hidden',
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  highlights: { flexDirection: 'row', gap: 8, marginTop: 14 },
  highlight: {
    flex: 1,
    borderRadius: radii.lg,
    padding: 12,
    gap: 14,
    minHeight: 92,
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  headline: { marginTop: 2, maxWidth: 520 },
  sheet: {
    marginTop: -22,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: 26,
    gap: 20,
  },
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 4 },
  list: { borderRadius: radii.xl, paddingHorizontal: spacing.lg },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  itemText: { flex: 1, gap: 2 },
  adFree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
  freeNote: { paddingHorizontal: 4, marginTop: -8 },
  buy: { gap: 14 },
  plans: { gap: 10 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: 16,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  pill: { borderRadius: radii.full, paddingHorizontal: 9, paddingVertical: 3 },
  disclosure: { textAlign: 'center', paddingHorizontal: 6 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  textCenter: { textAlign: 'center' },
  links: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 18,
    paddingTop: 4,
  },
  link: { textDecorationLine: 'underline' },
  active: { borderRadius: radii.xl, padding: spacing.lg, gap: 12 },
  activeTop: { flexDirection: 'row' },
  pressed: { opacity: 0.85 },
});
