import { CurrencyScopeSelector } from '@/components/CurrencyScopeSelector';
import { HeroCurrencyPills } from '@/components/dashboard/HeroCurrencyPills';
import type { ViewCurrency } from '@/stores/useAppStore';
import type { Currency } from '@/types';

export type CurrencySelectorProps = {
  /** useCurrencyOptions'tan gelen para birimleri (ortak kaynak, ortak sıra). */
  options: Currency[];
  value: ViewCurrency;
  onChange: (view: ViewCurrency) => void;
  /** hero: koyu başlık alanı için küçük haplar · light: açık zeminde segmentli seçici. */
  tone?: 'hero' | 'light';
  /**
   * Sonda "Tümü" seçeneği. Hesabı yalnız tek para biriminde anlamlı olan ekranlarda (Planlama,
   * Özet) kapatılır. Ücretsizde Tümü ayrı toplamları, Premium'da birleşik ≈ toplamı gösterir.
   */
  allowAll?: boolean;
};

/**
 * Uygulamanın tek para birimi seçicisi. Birden az seçenekte hiç görünmez (gereksiz filtre yok).
 */
export function CurrencySelector({ options, value, onChange, tone = 'light', allowAll = true }: CurrencySelectorProps) {
  if (options.length < 2) return null;
  return tone === 'hero' ? (
    <HeroCurrencyPills currencies={options} value={value} onChange={onChange} showAll={allowAll} />
  ) : (
    <CurrencyScopeSelector currencies={options} value={value} onChange={onChange} showAll={allowAll} />
  );
}
