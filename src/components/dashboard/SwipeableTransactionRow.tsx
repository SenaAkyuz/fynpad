import * as Haptics from 'expo-haptics';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/ui/Icon';
import { MotionPressable, PRESS_SCALE } from '@/components/ui/MotionPressable';
import { Text } from '@/components/ui/Text';
import { useDeleteTransaction } from '@/hooks/useTransactions';
import { useNetworkStore } from '@/stores/useNetworkStore';
import { useTheme } from '@/theme/useTheme';
import type { Transaction } from '@/types';
import { appAlert } from '@/lib/appAlert';

const ACTION_W = 76;

/**
 * İşlem satırı: sola kaydırınca "Düzenle" ve "Sil" açılır. Silme her zaman onay ister (geri
 * alınamaz kayıt sessizce gitmesin); düzenleme mevcut düzenleme ekranını açar. Satıra dokunmak
 * eskisi gibi düzenlemeyi açar; kaydırma yalnız yatay jestte devreye girer, dikey kaydırmayla
 * çakışmaz. Eşiği geçince tek hafif titreşim.
 */
export function SwipeableTransactionRow({
  transaction,
  onEdit,
  children,
}: {
  transaction: Transaction;
  onEdit: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ref = useRef<SwipeableMethods | null>(null);
  const deleteTransaction = useDeleteTransaction();
  const isOnline = useNetworkStore((s) => s.isOnline);

  const confirmDelete = () => {
    appAlert(t('transactionEdit.deleteConfirmTitle'), t('transactionEdit.deleteConfirmMessage'), [
      { text: t('common.cancel'), style: 'cancel', onPress: () => ref.current?.close() },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          // Liste iyimser güncellenir (satır hemen kalkar); hata olursa geri gelir.
          if (!isOnline) {
            deleteTransaction.mutate(transaction.id);
            return;
          }
          deleteTransaction
            .mutateAsync(transaction.id)
            .then(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))
            .catch(() => appAlert(t('errors.transaction.deleteFailed')));
        },
      },
    ]);
  };

  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1.6}
      rightThreshold={ACTION_W}
      overshootRight={false}
      dragOffsetFromRightEdge={12}
      onSwipeableWillOpen={() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)}
      renderRightActions={(_progress, translation) => (
        <View style={styles.actions}>
          <Action
            translation={translation}
            index={1}
            icon="edit-3"
            label={t('transactions.swipeEdit')}
            bg={colors.surfaceContainerHigh}
            fg={colors.onSurface}
            onPress={() => {
              ref.current?.close();
              onEdit();
            }}
          />
          <Action
            translation={translation}
            index={0}
            icon="trash-2"
            label={t('common.delete')}
            bg={colors.error}
            fg={colors.onError}
            onPress={confirmDelete}
          />
        </View>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

/** Eylem düğmesi: kaydırma ilerledikçe sağdan yerine oturur (yalnız transform). */
function Action({
  translation,
  index,
  icon,
  label,
  bg,
  fg,
  onPress,
}: {
  translation: SharedValue<number>;
  index: number;
  icon: IconName;
  label: string;
  bg: string;
  fg: string;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    // translation negatif (sola). Dıştaki düğme (index 0) biraz geride gelir: kademeli açılış.
    const open = Math.min(1, Math.max(0, -translation.get() / (ACTION_W * 2)));
    return { transform: [{ translateX: (1 - open) * ACTION_W * (index + 1) * 0.5 }] };
  });
  return (
    <Animated.View style={[styles.actionWrap, style]}>
      <MotionPressable
        scaleTo={PRESS_SCALE.button}
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={[styles.action, { backgroundColor: bg }]}
      >
        <Icon name={icon} size={18} color={fg} strokeWidth={2} />
        <Text variant="labelSm" style={{ color: fg }} numberOfLines={1}>
          {label}
        </Text>
      </MotionPressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'stretch', width: ACTION_W * 2 },
  actionWrap: { width: ACTION_W, padding: 4 },
  action: {
    flex: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
});
