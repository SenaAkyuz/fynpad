type Listener = (e: unknown) => void;
const mockListeners: Record<string, Listener[]> = {};
const mockMod = {
  supportsOnDeviceRecognition: jest.fn(() => true),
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
let mockDeviceLang: string | null = 'tr';
voiceInternals.platform = () => mockPlatform;
voiceInternals.deviceLanguage = async () => mockDeviceLang;

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  jest.clearAllMocks();
  mockPlatform = 'android';
  mockDeviceLang = 'tr';
});

describe('iOS', () => {
  beforeEach(() => {
    mockPlatform = 'ios';
  });

  it('izin verilmeden destek "yok" sayılmaz: mikrofon pasif yapılmaz, dokununca denenir', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBeNull();
  });

  it('izin varsa gerçek destek döner', async () => {
    mockMod.getPermissionsAsync.mockResolvedValueOnce({ granted: true });
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBe(false);
  });

  it('önce izin istenir, sonra cihaz içi destek sorulur; yoksa başlatılmaz', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'unsupported' });
    expect(mockMod.requestPermissionsAsync).toHaveBeenCalled();
    expect(mockMod.start).not.toHaveBeenCalled();
  });

  it('uygulama dili iPhone dilinden farklıysa başlatılmaz (sunucuya düşmesin)', async () => {
    mockDeviceLang = 'en';
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'unsupported' });
    expect(mockMod.start).not.toHaveBeenCalled();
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
  it('cihaz içi tanıma yoksa başlatmaz (buluta geçiş yok), izin de istemez', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(listenOnce('tr')).resolves.toEqual({ status: 'unsupported' });
    expect(mockMod.start).not.toHaveBeenCalled();
    expect(mockMod.requestPermissionsAsync).not.toHaveBeenCalled();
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
  it('gerçek cihaz içi desteği döndürür, izin istemez', async () => {
    mockMod.supportsOnDeviceRecognition.mockReturnValueOnce(false);
    await expect(voiceSupported()).resolves.toBe(false);
    await expect(voiceSupported()).resolves.toBe(true);
    expect(mockMod.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('modül yoksa bilinmiyor (null)', async () => {
    const prev = voiceInternals.load;
    voiceInternals.load = async () => null;
    await expect(voiceSupported()).resolves.toBeNull();
    voiceInternals.load = prev;
  });
});
