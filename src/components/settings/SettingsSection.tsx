import type { ReactNode } from 'react';

import { ListGroup } from '@/components/ui/ListGroup';
import { spacing } from '@/theme/tokens';

export type SettingsSectionProps = {
  /** Bölüm başlığı (cümle düzeni, ör. "Güvenlik"). Verilmezse başlıksız grup. */
  title?: string;
  children: ReactNode;
};

/** Ayarlar bölümü: başlık + beyaz grup; ayırıcı ikon hizasından başlar. */
export function SettingsSection({ title, children }: SettingsSectionProps) {
  return (
    <ListGroup title={title} titleVariant="small" inset={spacing.lg + 36 + spacing.md}>
      {children}
    </ListGroup>
  );
}
