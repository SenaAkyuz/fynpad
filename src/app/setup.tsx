import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { accountName } from '@/components/accounts/accountMeta';
import { CurrencyPicker } from '@/components/forms/CurrencyPicker';
import { currencyChoices } from '@/components/forms/OtherCurrencyPicker';
import { AmountInput } from '@/components/quick-add/AmountInput';
import {
  InkButton,
  InkHeadline,
  InkPinShell,
  InkTextButton,
} from '@/components/screens/InkPinShell';
import { Icon, type IconName } from '@/components/ui/Icon';
import { EASE_OUT, MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';
import { Text } from '@/components/ui/Text';
import { useAccounts, useUpdateAccount } from '@/hooks/useAccounts';
import { useMainCurrency, useSetMainCurrency } from '@/hooks/useMainCurrency';
import { useScreenStatusBar } from '@/hooks/useScreenStatusBar';
import { markSetupDone } from '@/lib/setup';
import { useRouter } from '@/lib/navigation';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import type { Currency } from '@/types';

type Step = 0 | 1 | 2;
const STEPS = 3;

/**
 * İlk kurulum (yalnız yeni kullanıcı, bir kez; bkz. lib/setup.shouldOfferSetup). Üç atlanabilir adım:
 * ana para birimi → ana hesabın açılış bakiyesi → ilk bütçe ya da birikim hedefi. Boş panoya
 * düşmek yerine ilk dakikada anlamlı bir başlangıç. Hiçbir adım zorunlu değil; "Atla" her yerde.
 */
export default function SetupScreen() {
  useScreenStatusBar('light');
  const { t } = useTranslation();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const uid = useAuthStore((s) => s.user?.id ?? null);
  const locale = useAppStore((s) => s.locale);

  const mainCurrency = useMainCurrency();
  const setMainCurrency = useSetMainCurrency();
  const { data: accounts = [] } = useAccounts();
  const updateAccount = useUpdateAccount();

  const [step, setStep] = useState<Step>(0);
  const [currency, setCurrency] = useState<Currency>(mainCurrency);
  const [opening, setOpening] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Varsayılan "Ana Hesap" (ilk açılışta ana para biriminde oluşturuldu).
  const mainAccount = accounts.find((a) => a.isDefault && !a.archivedAt) ?? accounts[0] ?? null;

  const finish = (to?: '/budget-edit' | '/goal-edit') => {
    if (uid) void markSetupDone(uid);
    if (to) router.replace(to);
    else if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/dashboard');
  };

  // Android geri tuşu: bir önceki adıma döner; ilk adımda kurulumu atlar.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) setStep((s) => (s - 1) as Step);
      else finish();
      return true;
    });
    return () => sub.remove();
    // finish kimliği her render'da değişir; tetikleyici değil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const saveCurrency = () => {
    if (currency !== mainCurrency) setMainCurrency(currency);
    // Yeni kullanıcının ana hesabında henüz kayıt yok: hesabın para birimi de seçime eşitlenir.
    if (mainAccount && mainAccount.currency !== currency) {
      updateAccount.mutate({ id: mainAccount.id, patch: { currency } });
    }
    setStep(1);
  };

  const saveOpening = () => {
    if (mainAccount && opening > 0) {
      updateAccount.mutate({ id: mainAccount.id, patch: { openingBalance: opening } });
    }
    setStep(2);
  };

  const enter = reduceMotion ? undefined : FadeIn.duration(260).easing(EASE_OUT);
  const exit = reduceMotion ? undefined : FadeOut.duration(140);

  return (
    <InkPinShell topRight={<InkTextButton label={t('setup.skip')} onPress={() => finish()} />}>
      <StepDots step={step} />

      {step === 0 ? (
        <Animated.View key="s0" entering={enter} exiting={exit} style={styles.body}>
          <InkHeadline title={t('setup.currency.title')} subtitle={t('setup.currency.subtitle')} />
          <View style={styles.chips} accessibilityRole="radiogroup">
            {currencyChoices(currency, mainCurrency).map((c) => (
              <HeroChip key={c} label={c} selected={currency === c} onPress={() => setCurrency(c)} />
            ))}
            <HeroChip label={t('currencies.other')} selected={false} onPress={() => setPickerOpen(true)} />
          </View>
          <View style={styles.actions}>
            <InkButton label={t('setup.next')} onPress={saveCurrency} />
          </View>
        </Animated.View>
      ) : null}

      {step === 1 ? (
        <Animated.View key="s1" entering={enter} exiting={exit} style={styles.body}>
          <InkHeadline
            title={t('setup.balance.title')}
            subtitle={t('setup.balance.subtitle', {
              account: mainAccount ? accountName(mainAccount, t) : t('setup.balance.mainAccount'),
            })}
          />
          <View style={styles.amount}>
            <AmountInput
              value={opening}
              onChange={setOpening}
              currency={currency}
              locale={locale}
              size={52}
              tone="hero"
            />
          </View>
          <View style={styles.actions}>
            <InkButton label={t(opening > 0 ? 'setup.next' : 'setup.later')} onPress={saveOpening} />
          </View>
        </Animated.View>
      ) : null}

      {step === 2 ? (
        <Animated.View key="s2" entering={enter} exiting={exit} style={styles.body}>
          <InkHeadline title={t('setup.plan.title')} subtitle={t('setup.plan.subtitle')} />
          <View style={styles.options}>
            <PlanOption
              icon="wallet"
              title={t('setup.plan.budget')}
              body={t('setup.plan.budgetBody')}
              onPress={() => finish('/budget-edit')}
            />
            <PlanOption
              icon="target"
              title={t('setup.plan.goal')}
              body={t('setup.plan.goalBody')}
              onPress={() => finish('/goal-edit')}
            />
          </View>
          <View style={styles.actions}>
            <InkButton variant="secondary" label={t('setup.done')} onPress={() => finish()} />
          </View>
        </Animated.View>
      ) : null}

      <CurrencyPicker
        visible={pickerOpen}
        value={currency}
        onSelect={(c) => setCurrency(c)}
        onClose={() => setPickerOpen(false)}
      />
    </InkPinShell>
  );
}

/** Adım göstergesi: geçilen ve bulunulan adım lime, kalanlar soluk. */
function StepDots({ step }: { step: Step }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      style={styles.dots}
      accessible
      accessibilityLabel={t('setup.stepOf', { step: step + 1, total: STEPS })}
    >
      {Array.from({ length: STEPS }, (_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            { backgroundColor: i <= step ? colors.accent : colors.heroContainer },
            i === step && styles.dotActive,
          ]}
        />
      ))}
    </View>
  );
}

function HeroChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <MotionPressable
      scaleTo={PRESS_SCALE.button}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={5}
      style={[styles.chip, { backgroundColor: selected ? colors.accent : colors.heroContainer }]}
    >
      <Text variant="labelMd" style={{ color: selected ? colors.onAccent : colors.offWhite }}>
        {label}
      </Text>
    </MotionPressable>
  );
}

function PlanOption({
  icon,
  title,
  body,
  onPress,
}: {
  icon: IconName;
  title: string;
  body: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <MotionPressable
      scaleTo={PRESS_SCALE.card}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      style={[styles.option, { backgroundColor: colors.heroContainer }]}
    >
      <View style={[styles.optionIcon, { backgroundColor: colors.accent }]}>
        <Icon name={icon} size={20} color={colors.onAccent} strokeWidth={2} />
      </View>
      <View style={styles.optionText}>
        <Text variant="titleSm" style={{ color: colors.offWhite }}>
          {title}
        </Text>
        <Text variant="labelSm" style={{ color: colors.onHeroVariant }}>
          {body}
        </Text>
      </View>
      <Icon name="chevron-right" size={18} color={colors.onHeroVariant} strokeWidth={2} />
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  dots: { flexDirection: 'row', gap: 6, marginTop: spacing.lg, marginBottom: spacing.xl },
  dot: { height: 4, width: 18, borderRadius: 2 },
  dotActive: { width: 32 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: { paddingVertical: spacing.lg },
  options: { gap: spacing.md },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { flex: 1, gap: 2 },
  actions: { gap: spacing.md, marginTop: spacing.sm },
});
