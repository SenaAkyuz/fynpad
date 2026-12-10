import { Alert, Platform } from 'react-native';

import { appAlert, dismissAlert, subscribeAlerts, type AppAlertRequest } from '@/lib/appAlert';

describe('appAlert', () => {
  const original = Platform.OS;
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
    jest.restoreAllMocks();
  });

  it('iOS: sistem uyarısına aynen geçer', () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const buttons = [{ text: 'Vazgeç', style: 'cancel' as const }];
    appAlert('Başlık', 'Mesaj', buttons);
    expect(spy).toHaveBeenCalledWith('Başlık', 'Mesaj', buttons, undefined);
  });

  it('Android, host yokken: sistem uyarısı (onay kaybolmaz)', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    appAlert('Başlık');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('Android, host varken: kuyruğa girer, butonlar aynen korunur, sırayla kapanır', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let seen: AppAlertRequest[] = [];
    const unsubscribe = subscribeAlerts((q) => (seen = q));
    const onDelete = jest.fn();
    appAlert('Sil', 'Emin misin?', [{ text: 'Vazgeç', style: 'cancel' }, { text: 'Sil', style: 'destructive', onPress: onDelete }]);
    appAlert('İkinci');
    expect(spy).not.toHaveBeenCalled();
    expect(seen.map((a) => a.title)).toEqual(['Sil', 'İkinci']);
    seen[0].buttons[1].onPress?.();
    expect(onDelete).toHaveBeenCalledTimes(1);
    dismissAlert(seen[0].id);
    expect(seen.map((a) => a.title)).toEqual(['İkinci']);
    dismissAlert(seen[0].id);
    expect(seen).toEqual([]);
    unsubscribe();
  });
});
