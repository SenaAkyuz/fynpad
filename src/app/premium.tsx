import { useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { InfoButton } from '@/components/ui/InfoButton';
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
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';

/**
 * Premium'un iÃ§eriÄŸi, iÅŸlevine gÃ¶re gruplu: her satÄ±r gerÃ§ek bir araÃ§ (entitlements.ts'teki
 * PREMIUM_FEATURES ile birebir). ReklamsÄ±z kullanÄ±m ayrÄ±ca en Ã¼stte, ana fayda olarak durur.
 */
const GROUPS: { key: string; items: { icon: IconName; key: string }[] }[] = [
  {
    key: 'planning',
    items: [
      { icon: 'calendar', key: 'calendar' },
      { icon: 'bar-chart', key: 'summaries' },
      { icon: 'bell', key: 'reminders' },
    ],
  },
  {
    key: 'capture',
    items: [
      { icon: 'scan-text', key: 'receipt' },
      { icon: 'mic', key: 'voice' },
      { icon: 'file-spreadsheet', key: 'import' },
      { icon: 'smartphone', key: 'widget' },
    ],
  },
  {
    key: 'money',
    items: [
      { icon: 'globe', key: 'fx' },
      { icon: 'trending-up', key: 'netWorth' },
    ],
  },
];

type LoadState = 'loading' | 'ready' | 'unavailable' | 'error';

/**
 * Premium (mÃ¼rekkep ekran, her iki temada koyu): logo + lime "Premium", tek olgusal giriÅŸ satÄ±rÄ±,
 * ikincil glifli tek Ã¶zellik listesi. Altta sabit alan: plan seÃ§imi (radyo satÄ±rlarÄ±), lime CTA,
 * yenileme aÃ§Ä±klamasÄ± ve geri yÃ¼kle / koÅŸullar / gizlilik. Abone iÃ§in durum + aboneliÄŸi yÃ¶net.
 */
export default function PremiumScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const locale = useAppStore((s) => s.locale);
  const params = useLocalSearchParams<{ feature?: string }>();
  const feature =
    params.feature && isPremiumFeature(params.feature as Feature)
      ? (params.feature as Feature)
      : null;
  useScreenStatusBar('light');
  // Android modalÄ±nda gÃ¼venli alan Ã¼st boÅŸluÄŸu 0 gelebilir: durum Ã§ubuÄŸu yÃ¼ksekliÄŸine dÃ¼ÅŸ.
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
      // KullanÄ±cÄ± geldiÄŸi araca dÃ¶ner (kilit kalkmÄ±ÅŸtÄ±r); ikinci kez Ã§arpÄ±ya basmaz.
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

  // SatÄ±n almadan Ã¶nce aÃ§Ä±kÃ§a: deneme sÃ¼resi, sonraki Ã¼cret, otomatik yenileme, iptal yolu.
  const disclosure = plan
    ? plan.trialDays
      ? t('premium.disclosureTrial', {
          count: plan.trialDays,
          price: perPeriod(plan),
        })
      : t('premium.disclosure', { price: perPeriod(plan) })
    : '';


  return (
    <View style={[styles.root, { backgroundColor: colors.hero }]}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingTop: topInset + 8 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.inner}>
          <View style={styles.top}>
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={t('premium.title')}
              style={styles.brand}
            >
              <Logo tone="dark" size={22} />
              <Text style={[styles.premiumWord, { color: colors.accent }]} maxFontSizeMultiplier={1.2}>
                Premium
              </Text>
            </View>
            <IconButton icon="x" tone="hero" accessibilityLabel={t('common.close')} onPress={close} />
          </View>

          {/* Kilitli bir araÃ§tan gelindiyse hangi aracÄ±n aÃ§Ä±lacaÄŸÄ± tek satÄ±rla sÃ¶ylenir. */}
          {feature ? (
            <Text variant="bodyMd" style={[styles.intro, { color: colors.onHeroVariant }]}>
              {t(`premium.features.${feature}.body`)}
            </Text>
          ) : null}

          {/* BaÅŸlÄ±k bÃ¼tÃ¼n deÄŸeri sÃ¶yler: araÃ§lar + reklamsÄ±z. ReklamsÄ±z ilk fayda satÄ±rÄ±; kapsamÄ± (i)'de. */}
          <View style={[styles.lead, feature ? styles.leadAfterIntro : null]}>
            <Text variant="headlineXlMobile" style={{ color: colors.onHero }} maxFontSizeMultiplier={1.3}>
              {t('premium.leadTitle')}
            </Text>
          </View>

          <View style={styles.item}>
            <Icon name="eye-off" size={20} color={colors.accent} strokeWidth={1.9} />
            <View style={[styles.itemText, styles.itemInline]}>
              <Text variant="titleSm" style={{ color: colors.onHero }}>
                {t('premium.adFreeTitle')}
              </Text>
              <InfoButton
                title={t('premium.adFreeTitle')}
                body={t('premium.adFreeBody')}
                color={colors.onHeroVariant}
                size={14}
              />
            </View>
          </View>

          {GROUPS.map((g) => (
            <View key={g.key} style={styles.group}>
              <Text variant="labelMd" style={[styles.groupTitle, { color: colors.onHeroVariant }]} accessibilityRole="header">
                {t(`premium.groups.${g.key}`)}
              </Text>
              {/* Ayar listesi gÃ¶rÃ¼nÃ¼mÃ¼ yok: panel zemini kalktÄ±, satÄ±rlar ince Ã§izgiyle ayrÄ±lÄ±r. */}
              <View>
                {g.items.map((f, i) => {
                  // YalnÄ±z satÄ±n alma kararÄ±nÄ± etkileyen kÄ±sa not (gizlilik, kapsam); adÄ±ndan anlaÅŸÄ±lanlarda yok.
                  const body = t(`premium.items.${f.key}.body`, { defaultValue: '' });
                  return (
                    <Fragment key={f.key}>
                      {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.heroContainer }]} /> : null}
                      <View style={styles.item}>
                        <Icon name={f.icon} size={20} color={colors.accent} strokeWidth={1.9} />
                        <View style={styles.itemText}>
                          <Text variant="titleSm" style={{ color: colors.onHero }}>
                            {t(`premium.items.${f.key}.title`)}
                          </Text>
                          {body ? (
                            <Text variant="caption" style={{ color: colors.onHeroVariant }}>
                              {body}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </Fragment>
                  );
                })}
              </View>
            </View>
          ))}

          {/* SatÄ±n alma kararÄ± iÃ§in: kayÄ±tlar silinmez (gÃ¶rÃ¼nÃ¼r); Ã¼cretsiz kalanlarÄ±n listesi (i)'de. */}
          <View style={styles.keep}>
            <Text variant="caption" style={[styles.keepText, { color: colors.onHeroVariant }]}>
              {t('premium.keepData')}
            </Text>
            <InfoButton
              title={t('premium.freeTitle')}
              body={t('premium.freeBody')}
              color={colors.onHeroVariant}
              size={14}
            />
          </View>
        </View>
      </ScrollView>

      {/* KaydÄ±rÄ±lan iÃ§erik durum Ã§ubuÄŸu yazÄ±larÄ±nÄ±n altÄ±na girmesin. */}
      <View
        pointerEvents="none"
        style={[styles.statusMask, { height: topInset, backgroundColor: colors.hero }]}
      />

      {/* Sabit alt alan: kaydÄ±rma iÃ§eriÄŸi bunun Ã¼stÃ¼nde biter; alt gÃ¼venli alana uyar. */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.hero,
            borderTopColor: colors.heroContainer,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          },
        ]}
      >
        <View style={[styles.inner, styles.footerInner]}>
          {premium ? (
            <ActiveStatus
              renewsOn={
                snapshot?.expiresAt
                  ? formatAbsoluteDate(toISODate(new Date(snapshot.expiresAt)), locale)
                  : null
              }
              willRenew={!!snapshot?.willRenew}
              trial={snapshot?.periodType === 'TRIAL'}
              onManage={() => void manageSubscription(snapshot?.managementURL ?? null)}
            />
          ) : state === 'loading' ? (
            <View style={styles.center}>
              <Spinner color={colors.onHeroVariant} />
            </View>
          ) : state !== 'ready' ? (
            // Kompakt: tek satÄ±r durum + tekrar dene; uzun aÃ§Ä±klama (i)'de.
            <View style={styles.failRow}>
              <Text variant="labelMd" style={[styles.failText, { color: colors.onHeroVariant }]} numberOfLines={2}>
                {t('premium.plansFailedShort')}
              </Text>
              <InfoButton
                title={t('premium.plansFailedShort')}
                body={t(state === 'unavailable' ? 'premium.unavailable' : 'premium.loadFailed')}
                color={colors.onHeroVariant}
                size={14}
              />
              <View style={styles.flex} />
              <DarkButton label={t('common.retry')} onPress={() => void load()} compact />
            </View>
          ) : (
            <>
              <View
                accessibilityRole="radiogroup"
                style={[styles.plans, { backgroundColor: colors.heroContainer }]}
              >
                {plans.map((p, i) => (
                  <Fragment key={p.id}>
                    {i > 0 ? <View style={[styles.planDivider, { backgroundColor: colors.hero }]} /> : null}
                    <PlanRow
                      plan={p}
                      selected={p.id === selected}
                      onPress={() => setSelected(p.id)}
                      price={perPeriod(p)}
                    />
                  </Fragment>
                ))}
              </View>
              <LimeButton
                label={cta}
                onPress={() => void onBuy()}
                loading={busy === 'buy'}
                disabled={!plan || busy != null}
              />
              <Text
                variant="labelSm"
                maxFontSizeMultiplier={1.3}
                style={[styles.disclosure, { color: colors.onHeroVariant }]}
              >
                {disclosure}
              </Text>
            </>
          )}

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
      </View>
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
  const trial = plan.trialDays ? t('premium.trialPill', { count: plan.trialDays }) : null;
  const equiv =
    yearly && plan.perMonthString ? t('premium.perMonthEquiv', { price: plan.perMonthString }) : null;
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.plan, pressed && styles.pressed]}
    >
      <View
        style={[
          styles.radio,
          { borderColor: selected ? colors.accent : colors.onHeroVariant },
          selected && { backgroundColor: colors.accent },
        ]}
      >
        {selected ? <Icon name="check" size={12} color={colors.onAccent} strokeWidth={3} /> : null}
      </View>
      <View style={styles.flex}>
        <Text variant="titleSm" maxFontSizeMultiplier={1.3} style={{ color: colors.onHero }}>
          {t(yearly ? 'premium.yearly' : 'premium.monthly')}
        </Text>
        {trial || equiv ? (
          <Text variant="caption" maxFontSizeMultiplier={1.3} style={{ color: colors.onHeroVariant }}>
            {trial ? (
              <Text variant="caption" style={[styles.trial, { color: colors.accent }]}>
                {trial}
              </Text>
            ) : null}
            {trial && equiv ? ' Â· ' : ''}
            {equiv}
          </Text>
        ) : null}
      </View>
      <Text variant="titleSm" maxFontSizeMultiplier={1.3} style={[styles.price, { color: colors.onHero }]}>
        {price}
      </Text>
    </MotionPressable>
  );
}

function ActiveStatus({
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
    <View style={styles.active}>
      <View style={styles.activeHead}>
        <Icon name="check" size={18} color={colors.accent} strokeWidth={2.6} />
        <Text variant="titleSm" style={{ color: colors.accent }}>
          {t('premium.active')}
        </Text>
      </View>
      <Text variant="bodyMd" style={{ color: colors.onHero }}>
        {status}
      </Text>
      <DarkButton label={t('premium.manage')} onPress={onManage} />
    </View>
  );
}

/** Ana eylem: lime dolgu, mÃ¼rekkep metin (her iki temada aynÄ±). */
function LimeButton({
  label,
  onPress,
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  loading: boolean;
  disabled: boolean;
}) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.accent },
        disabled && !loading && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <Spinner color={colors.onAccent} />
      ) : (
        <Text
          style={[styles.buttonLabel, { color: colors.onAccent }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
        >
          {label}
        </Text>
      )}
    </MotionPressable>
  );
}

/** Ä°kincil eylem koyu zeminde: koyu dolgu, aÃ§Ä±k metin. */
function DarkButton({
  label,
  onPress,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  /** SatÄ±r iÃ§i kÃ¼Ã§Ã¼k hap (plan yÃ¼kleme hatasÄ± satÄ±rÄ±). */
  compact?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: colors.heroContainer },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: colors.onHero }]} numberOfLines={1}>
        {label}
      </Text>
    </MotionPressable>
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
  const { colors } = useTheme();
  return (
    <MotionPressable scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      onPress={onPress}
      disabled={busy}
      style={styles.linkHit}
    >
      {busy ? (
        <Spinner color={colors.onHeroVariant} />
      ) : (
        <Text
          variant="labelSm"
          maxFontSizeMultiplier={1.3}
          style={[styles.link, { color: colors.onHeroVariant }]}
        >
          {label}
        </Text>
      )}
    </MotionPressable>
  );
}

const MAX_WIDTH = 600;

const styles = StyleSheet.create({
  root: { flex: 1 },
  statusMask: { position: 'absolute', top: 0, left: 0, right: 0 },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: spacing.xl },
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  brand: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
  },
  premiumWord: {
    fontFamily: 'Geist_700Bold',
    fontWeight: '700',
    fontSize: 22,
    lineHeight: 25,
    letterSpacing: -1,
  },
  intro: { marginTop: 20 },
  lead: { marginTop: 28, marginBottom: 8, gap: 6 },
  leadAfterIntro: { marginTop: 16 },
  group: { marginTop: 20, gap: 2 },
  itemInline: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  failRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  failText: { flexShrink: 1 },
  groupTitle: { paddingHorizontal: 4 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 4,
    paddingVertical: 12,
  },
  itemText: { flex: 1, gap: 2 },
  divider: { height: 1, marginLeft: 4 + 20 + 14 },
  keep: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  keepText: { flexShrink: 1 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: spacing.md,
  },
  footerInner: { gap: spacing.md },
  plans: { borderRadius: radii.xl - 6, overflow: 'hidden' },
  planDivider: { height: 1, marginLeft: spacing.lg + 22 + 14 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trial: { fontFamily: 'Geist_600SemiBold', fontWeight: '600' },
  price: { flexShrink: 0, maxWidth: '50%', textAlign: 'right' },
  button: {
    minHeight: 56,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  buttonCompact: { minHeight: 44, paddingHorizontal: 16, alignSelf: 'center' },
  buttonLabel: { fontFamily: 'Geist_600SemiBold', fontWeight: '600', fontSize: 16, lineHeight: 22 },
  disabled: { opacity: 0.5 },
  disclosure: { textAlign: 'center', paddingHorizontal: 6, fontFamily: 'Geist_400Regular', fontWeight: '400' },
  center: { alignItems: 'stretch', gap: 12, paddingVertical: 12 },
  textCenter: { textAlign: 'center' },
  links: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    columnGap: 18,
    marginTop: -6,
  },
  buttonLabelCompact: { fontSize: 14 },
  linkHit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  link: { textDecorationLine: 'underline' },
  active: { gap: 10 },
  activeHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { opacity: 0.85 },
});
