import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SettingsSection } from '@/components/settings/SettingsSection';
import { SettingsToggle } from '@/components/settings/SettingsToggle';
import { Icon } from '@/components/ui/Icon';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import {
  cancelDailyExpenseReminders,
  requestPermissions,
  scheduleDailyExpenseReminders,
} from '@/lib/notifications';
import type { PlanningReminderPrefs } from '@/lib/planningNotifications';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePlanningPrefsStore } from '@/stores/usePlanningPrefsStore';
import { useToastStore } from '@/stores/useToastStore';
import { radii, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { useRequirePremium } from '@/components/premium/PremiumGate';
import { useEntitlement } from '@/lib/entitlements';

/**
 * Hatırlatmalar ekranı (dashboard'daki zil ikonundan, izin verilmişken açılır). Kullanıcıya
 * SAAT/ayrım gösterilmez — sadece günde iki hatırlatma gönderildiği bilgisi + kapat/aç kontrolü.
 * Zamanlama sabit (10:00 + 20:00, bkz. lib/notifications DAILY_REMINDERS) ve gizlidir.
 */
export default function RemindersScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  const enabled = useAppStore((s) => s.dailyExpenseRemindersEnabled);
  const setEnabled = useAppStore((s) => s.setDailyExpenseRemindersEnabled);
  // Hatırlatmalar kullanıcıya özel: tercih ve bildirim ID'leri aktif oturumun id'siyle yazılır.
  const userId = useAuthStore((s) => s.session?.user?.id);

  const onToggle = (next: boolean) => {
    if (!userId) return;
    void (async () => {
      if (next) {
        const ok = await scheduleDailyExpenseReminders(userId);
        // Tercih diske yazılamadıysa store görünen değeri zaten geri alır; kullanıcı
        // sessizce yanlış bir duruma bakmasın diye kısa bir hata gösterilir.
        if (!(await setEnabled(ok))) {
          useToastStore.getState().show('reminders.saveFailed', 'error');
        }
      } else {
        const saved = await setEnabled(false);
        await cancelDailyExpenseReminders(userId);
        if (!saved) {
          useToastStore.getState().show('reminders.saveFailed', 'error');
        }
      }
    })();
  };

  // Paket 2: planlama hatırlatıcıları (zamanlama NotificationsBootstrap'ta tercihe göre kurulur).
  const planningPrefs = usePlanningPrefsStore((s) => s.prefs);
  const setPlanningPref = usePlanningPrefsStore((s) => s.setPref);
  // Premium: ödeme/kart/özet hatırlatıcıları. Abonelik yoksa tercih SAKLANIR ama kapalı
  // görünür; dokununca abonelik ekranı açılır (abonelik dönünce tercih aynen sürer).
  const planningAllowed = useEntitlement('planning.paymentReminders');
  const requirePremium = useRequirePremium('planning.paymentReminders');
  const onPlanningToggle = (key: keyof PlanningReminderPrefs) => (next: boolean) => {
    if (!requirePremium()) return;
    void (async () => {
      // Açarken izin iste; reddedilirse tercih kapalı kalır.
      if (next && !(await requestPermissions())) {
        useToastStore.getState().show('reminders.permissionDenied', 'error');
        return;
      }
      if (!(await setPlanningPref(key, next))) {
        useToastStore.getState().show('reminders.saveFailed', 'error');
      }
    })();
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t('reminders.title')} />

        <View style={styles.content}>
          <View style={[styles.introCard, { backgroundColor: colors.surfaceContainerLowest }]}>
            <View style={[styles.iconBadge, { backgroundColor: colors.accent }]}>
              <Icon name="bell" size={32} color={colors.onAccent} strokeWidth={1.9} />
            </View>
            <Text variant="bodyLg" style={styles.intro}>
              {t('reminders.intro')}
            </Text>
          </View>

          <SettingsSection>
            <SettingsToggle
              icon="bell"
              label={t('reminders.toggleLabel')}
              value={enabled}
              onValueChange={onToggle}
              hint={t('reminders.toggleHint')}
            />
          </SettingsSection>

          <SettingsSection
            title={
              planningAllowed
                ? t('reminders.planningTitle')
                : `${t('reminders.planningTitle')} · Premium`
            }
          >
            <SettingsToggle
              icon="calendar"
              label={t('reminders.payments')}
              value={planningAllowed && planningPrefs.payments}
              onValueChange={onPlanningToggle('payments')}
              hint={t('reminders.paymentsHint')}
            />
            <SettingsToggle
              icon="credit-card"
              label={t('reminders.cardDue')}
              value={planningAllowed && planningPrefs.cardDue}
              onValueChange={onPlanningToggle('cardDue')}
              hint={t('reminders.cardDueHint')}
            />
            <SettingsToggle
              icon="bar-chart"
              label={t('reminders.summaries')}
              value={planningAllowed && planningPrefs.summaries}
              onValueChange={onPlanningToggle('summaries')}
              hint={t('reminders.summariesHint')}
            />
          </SettingsSection>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: spacing.stackLg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: 22,
  },
  introCard: {
    alignItems: 'center',
    gap: 18,
    paddingVertical: 28,
    paddingHorizontal: spacing.lg + 4,
    borderRadius: radii.xl,
  },
  iconBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: {
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 24,
  },
});
