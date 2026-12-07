import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListGroup, SectionTitle } from '@/components/ui/ListGroup';
import { spacing } from '@/theme/tokens';

export type SettingsSectionProps = {
  /** Bölüm başlığı (cümle düzeni, ör. "Güvenlik"). Verilmezse başlıksız grup. */
  title?: string;
  /** Başlık altında tek satır soluk açıklama. */
  subtitle?: string;
  children: ReactNode;
};

/** Ayarlar bölümü: 22/600 bölüm başlığı + beyaz grup; ayırıcı ikon hizasından başlar. */
export function SettingsSection({ title, subtitle, children }: SettingsSectionProps) {
  return (
    <View style={styles.wrap}>
      {title ? <SectionTitle title={title} subtitle={subtitle} /> : null}
      <ListGroup inset={spacing.lg + 36 + 14}>{children}</ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
});
