import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';

import type { WidgetSnapshot } from '@/lib/widgetData';

/**
 * Android ana ekran widget'ı: bugün harcanabilir tutar + bugünkü harcama, hızlı ekle düğmesi.
 * Uygulamanın açık/koyu paletini izler. Kilit açıkken ya da oturum yokken tutar çizilmez.
 */
type Palette = {
  bg: ColorProp;
  text: ColorProp;
  dim: ColorProp;
  negative: ColorProp;
  addBg: ColorProp;
  addText: ColorProp;
};

const LIGHT: Palette = {
  bg: '#f2f3f5',
  text: '#17181b',
  dim: '#686b73',
  negative: '#c4302b',
  addBg: '#17181b',
  addText: '#ffffff',
};
const DARK: Palette = {
  bg: '#16171a',
  text: '#f2f3f5',
  dim: '#9a9da5',
  negative: '#ff8a80',
  addBg: '#c9f24a',
  addText: '#17181b',
};

export const QUICK_ADD_URI = 'fynpad://quick-add';

function Summary({ s, p }: { s: WidgetSnapshot | null; p: Palette }) {
  const ready = s?.state === 'ready' ? s : null;
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: p.bg,
        borderRadius: 22,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
        <TextWidget
          text={s?.title ?? 'MoneyPad'}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 13, color: p.dim }}
        />
        {ready ? (
          <>
            <TextWidget
              text={ready.amount}
              maxLines={1}
              truncate="END"
              style={{
                fontSize: 26,
                fontWeight: '600',
                color: ready.negative ? p.negative : p.text,
                marginTop: 2,
              }}
            />
            {ready.detail ? (
              <TextWidget
                text={ready.detail}
                maxLines={1}
                truncate="END"
                style={{ fontSize: 12, color: p.dim, marginTop: 2 }}
              />
            ) : null}
          </>
        ) : (
          <TextWidget
            text={s && s.state !== 'ready' ? s.body : ''}
            maxLines={2}
            truncate="END"
            style={{ fontSize: 14, color: p.text, marginTop: 4 }}
          />
        )}
      </FlexWidget>
      {ready ? (
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: QUICK_ADD_URI }}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: p.addBg,
            alignItems: 'center',
            justifyContent: 'center',
            marginLeft: 12,
          }}
        >
          <TextWidget text="+" style={{ fontSize: 24, fontWeight: '500', color: p.addText }} />
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}

export function renderSummaryWidget(s: WidgetSnapshot | null) {
  return { light: <Summary s={s} p={LIGHT} />, dark: <Summary s={s} p={DARK} /> };
}
