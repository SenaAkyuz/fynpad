import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListGroup, SectionTitle } from '@/components/ui/ListGroup';
import { spacing } from '@/theme/tokens';

/** 'tile': 36pt nötr ikon karosu (varsayılan). 'glyph': karosuz, ikincil mürekkep glif. */
export type SettingsIconStyle = 'tile' | 'glyph';

/** Karosuz glifin kutusu; satır ve ayırıcı girintisi bununla hizalanır. */
export const SETTINGS_GLYPH_SIZE = 22;

const IconStyleContext = createContext<SettingsIconStyle>('tile');

/** Satırın ikon biçimi: içinde bulunduğu SettingsSection'dan gelir. */
export function useSettingsIconStyle(): SettingsIconStyle {
  return useContext(IconStyleContext);
}

export type SettingsSectionProps = {
  /** Bölüm başlığı (cümle düzeni, ör. "Güvenlik"). Verilmezse başlıksız grup. */
  title?: string;
  /** Başlık altında tek satır soluk açıklama. */
  subtitle?: string;
  /**
   * 'section' (varsayılan): 22/600 bölüm başlığı + ikon karolu satırlar.
   * 'list': küçük soluk bölüm etiketi + karosuz glifli satırlar (Ayarlar ana listesi).
   */
  variant?: 'section' | 'list';
  children: ReactNode;
};

/** Ayarlar bölümü: başlık + beyaz grup; ayırıcı ikon hizasından sonra (metin hizasında) başlar. */
export function SettingsSection({ title, subtitle, variant = 'section', children }: SettingsSectionProps) {
  if (variant === 'list') {
    return (
      <IconStyleContext.Provider value="glyph">
        <ListGroup title={title} titleVariant="small" inset={spacing.lg + SETTINGS_GLYPH_SIZE + 14}>
          {children}
        </ListGroup>
      </IconStyleContext.Provider>
    );
  }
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
