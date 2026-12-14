type Listener = (e: unknown) => void;
const mockListeners: Record<string, Listener[]> = {};
const mockMod = {
  supportsOnDeviceRecognition: jest.fn(() => true),
  isRecognitionAvailable: jest.fn(() => true),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getPermissionsAsync: jest.fn(async () => ({ granted: false })),
  start: jest.fn(),
  stop: jest.fn(() => mockEmit('end', null)),
  abort: jest.fn(() => mockEmit('error', { error: 'aborted' })),
  addListener: jest.fn((name: string, fn: Listener) => {
    (mockListeners[name] ??= []).push(fn);
    return { remove: () => (mockListeners[name] = mockListeners[name].filter((f) => f !== fn)) };
  }),
};
function mockEmit(name: string, e: unknown) {
  [...(mockListeners[name] ?? [])].forEach((f) => f(e));
}
import { listenOnce, stopListening, voiceInternals, voiceSupported } from '@/lib/voiceCapture';

voiceInternals.load = async () => mockMod as never;
let mockPlatform = 'android';
let mockApi = 34;
let mockLocale: { tag: string; region: string | null } | null = { tag: 'tr-TR', region: 'TR' };
voiceInternals.platform = () => mockPlatform;
voiceInternals.androidApi = () => mockApi;
voiceInternals.deviceLocale = async () => mockLocale;

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  jest.clearAllMocks();
  mockPlatform = 'android';
  mockApi = 34;
  mockLocale = { tag: 'tr-TR', region: 'TR' };
});

describe('iOS', () => {
  beforeEach(() => {
    mockPlatform = 'ios';
  });

  it('izin verilmeden destek "yok" sayılmaz: mikrofon pasif yapılmaz, dokununca denenir', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBeNull();
  });

  it('izin varsa gerçek destek döner (cihaz içi yoksa sunucu)', async () => {
    mockMod.getPermissionsAsync.mockResolvedValueOnce({ granted: true });
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBe('network');
  });

  it('önce izin istenir; cihaz içi yoksa onaysız başlatılmaz, onay istenir', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'needsNetwork' });
    expect(mockMod.requestPermissionsAsync).toHaveBeenCalled();
    expect(mockMod.start).not.toHaveBeenCalled();
  });

  it('uygulama dili iPhone dilinden farklıysa cihaz içi sayılmaz: onaysız başlatılmaz', async () => {
    mockLocale = { tag: 'en-US', region: 'US' };
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'needsNetwork' });
    expect(mockMod.start).not.toHaveBeenCalled();
  });

  it.each([
    [{ tag: 'en-GB', region: 'GB' }],
    [{ tag: 'en-US', region: 'TR' }],
    [null],
  ])('bölge uyuşmuyor ya da bilinmiyorsa onaysız başlatılmaz: %j', async (locale) => {
    mockLocale = locale;
    await expect(listenOnce('en')).resolves.toEqual({ status: 'needsNetwork' });
    expect(mockMod.start).not.toHaveBeenCalled();
  });

  it('hiç tanıyıcı yoksa desteklenmiyor', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    mockMod.isRecognitionAvailable.mockReturnValueOnce(false);
    await expect(listenOnce('tr', undefined, { allowNetwork: true })).resolves.toEqual({
      status: 'unsupported',
    });
  });

  it('destek ve dil uyumluysa cihaz içi zorunlu başlatılır', async () => {
    const p = listenOnce('tr');
    await flush();
    expect(mockMod.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'tr-TR', requiresOnDeviceRecognition: true })
    );
    stopListening();
    await expect(p).resolves.toEqual({ status: 'noSpeech' });
  });
});

describe('listenOnce', () => {
  it('cihaz içi tanıma yoksa onaysız başlatmaz (buluta geçiş yok), izin de istemez', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'needsNetwork' });
    expect(mockMod.start).not.toHaveBeenCalled();
    expect(mockMod.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('Android 12: destek "var" dönse de cihaz içi zorlanamaz, onaysız başlatılmaz', async () => {
    mockApi = 32;
    await expect(voiceSupported()).resolves.toBe('network');
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'needsNetwork' });
    expect(mockMod.start).not.toHaveBeenCalled();
  });

  it('onay varsa sunucu tanımasıyla başlar (Android: cihaz içi zorunlu değil)', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    const p = listenOnce('tr', undefined, { allowNetwork: true });
    await flush();
    expect(mockMod.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'tr-TR', requiresOnDeviceRecognition: false })
    );
    stopListening();
    await expect(p).resolves.toEqual({ status: 'noSpeech' });
  });

  it('cihaz içi varken onay olsa da cihaz içi zorunlu', async () => {
    const p = listenOnce('tr', undefined, { allowNetwork: true });
    await flush();
    expect(mockMod.start).toHaveBeenCalledWith(
      expect.objectContaining({ requiresOnDeviceRecognition: true })
    );
    stopListening();
    await p;
  });

  it('hiç tanıyıcı yoksa desteklenmiyor', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    mockMod.isRecognitionAvailable.mockReturnValueOnce(false);
    await expect(listenOnce('tr', undefined, { allowNetwork: true })).resolves.toEqual({
      status: 'unsupported',
    });
  });

  it('izin reddi', async () => {
    mockMod.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'denied' });
    expect(mockMod.start).not.toHaveBeenCalled();
  });

  it('cihaz içi zorunlu; ara sonuçlar iletilir, bitince son metin döner', async () => {
    const partial = jest.fn();
    const p = listenOnce('tr', partial);
    await flush();
    expect(mockMod.start).toHaveBeenCalledWith(
      expect.objectContaining({ lang: 'tr-TR', requiresOnDeviceRecognition: true })
    );
    mockEmit('result', { isFinal: false, results: [{ transcript: 'dün market' }] });
    mockEmit('result', { isFinal: true, results: [{ transcript: 'dün market 250 lira' }] });
    stopListening();
    await expect(p).resolves.toEqual({ status: 'ok', text: 'dün market 250 lira' });
    expect(partial).toHaveBeenCalledWith('dün market');
    expect(mockListeners.result).toHaveLength(0); // dinleyiciler temizlendi
  });

  it('dil paketi yok → noModel', async () => {
    const p = listenOnce('en');
    await flush();
    mockEmit('error', { error: 'language-not-supported' });
    await expect(p).resolves.toEqual({ status: 'noModel' });
  });
});

describe('voiceSupported', () => {
  it('cihaz içi / yalnız sunucu / hiç yok ayrımı, izin istemez', async () => {
    await expect(voiceSupported()).resolves.toBe('device');
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBe('network');
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    mockMod.isRecognitionAvailable.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBe(false);
    expect(mockMod.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('modül yoksa bilinmiyor (null)', async () => {
    const prev = voiceInternals.load;
    voiceInternals.load = async () => null;
    await expect(voiceSupported()).resolves.toBeNull();
    voiceInternals.load = prev;
  });
});
