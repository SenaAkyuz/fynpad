import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { useProfile } from '@/hooks/useProfile';
import { getNotificationPermission, requestAndScheduleReminders } from '@/lib/notifications';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { useTheme } from '@/theme/useTheme';
import { useRouter } from '@/lib/navigation';

/**
 * Hero üst satırı: sol lime avatar (baş harf), ortada MoneyPad wordmark, sağda koyu zil butonu.
 * Zil davranışı izin-tabanlı: izin YOKKEN bas → sistem izin dialog'u + zamanla; izin VARKEN
 * bas → Hatırlatmalar ekranı. Saat/detay kullanıcıya gösterilmez.
 */
export function DashboardHeader() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const email = useAuthStore((s) => s.user?.email ?? '');
  const { data: profile } = useProfile();
  // profile.full_name varsa onu, yoksa email'in @ öncesini kullan (brief 8.7)
  const displayName = profile?.fullName?.trim() || email.split('@')[0] || 'F';
  const initial = (displayName.trim()[0] ?? 'F').toUpperCase();

  const userId = useAuthStore((s) => s.session?.user?.id);

  const onBellPress = () => {
    void (async () => {
      // İzin varsa doğrudan Hatırlatmalar ekranı; yoksa izin iste + (verilirse) zamanla.
      if (await getNotificationPermission()) {
        router.push('/reminders');
        return;
      }
      if (!userId) return;
      const granted = await requestAndScheduleReminders(userId);
      if (granted) {
        // Tercih diske yazılamazsa "açıldı" DEME: store değeri geri alır, kullanıcı
        // yeniden açılışta kapalı bulup şaşırırdı.
        const saved = await useAppStore.getState().setDailyExpenseRemindersEnabled(true);
        useToastStore
          .getState()
          .show(saved ? 'reminders.enabledToast' : 'reminders.saveFailed', saved ? 'success' : 'error');
      } else {
        useToastStore.getState().show('reminders.permissionDenied', 'info');
      }
    })();
  };

  return (
    <View style={styles.row}>
      <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
        <Text style={[styles.initial, { color: colors.onAccent }]} allowFontScaling={false}>
          {initial}
        </Text>
      </View>

      <Text style={[styles.title, { color: colors.onHero }]} numberOfLines={1} allowFontScaling={false}>
        MoneyPad
      </Text>

      <IconButton
        icon="bell"
        tone="hero"
        accessibilityLabel={t('reminders.title')}
        onPress={onBellPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: {
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 16,
    lineHeight: 20,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'Geist_600SemiBold',
    fontWeight: '600',
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
});
