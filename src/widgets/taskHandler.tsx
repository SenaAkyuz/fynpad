import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { readWidgetSnapshot, WIDGET_NAME } from '@/lib/widgetStore';
import { renderSummaryWidget } from '@/widgets/SummaryWidget';

/**
 * Android widget arka plan görevi (uygulama kapalıyken de çalışır). Yalnızca uygulamanın
 * kaydettiği hazır özeti çizer; ağ isteği yapmaz, finans verisine erişmez.
 */
export async function widgetTaskHandler({
  widgetInfo,
  widgetAction,
  renderWidget,
}: WidgetTaskHandlerProps) {
  if (widgetInfo.widgetName !== WIDGET_NAME) return;
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  renderWidget(renderSummaryWidget(await readWidgetSnapshot()));
}
