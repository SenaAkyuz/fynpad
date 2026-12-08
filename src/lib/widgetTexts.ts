import i18n from '@/locales/i18n';
import type { WidgetSnapshot, WidgetTexts } from '@/lib/widgetData';

export function widgetTexts(): WidgetTexts {
  const t = (k: string) => i18n.t(`widget.${k}`);
  return {
    signedOutTitle: t('signedOutTitle'),
    signedOutBody: t('signedOutBody'),
    lockedTitle: t('lockedTitle'),
    lockedBody: t('lockedBody'),
    premiumTitle: t('premiumTitle'),
    premiumBody: t('premiumBody'),
    safeTitle: t('safeTitle'),
    spentTitle: t('spentTitle'),
    spentDetail: t('spentDetail'),
  };
}

export function signedOutSnapshot(): WidgetSnapshot {
  const x = widgetTexts();
  return { v: 1, state: 'signedOut', title: x.signedOutTitle, body: x.signedOutBody };
}
