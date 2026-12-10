/**
 * Uygulamanın KENDİ açtığı sistem ekranları (kamera, galeri, dosya seçici, izin penceresi,
 * paylaşım sayfası, mağaza ödeme sayfası, biyometrik/Apple onayı...) Android'de ayrı bir Activity
 * açar ve RN AppState'i 'background'a düşürür. Bu kullanıcının uygulamadan ÇIKMASI değildir;
 * dönüşte tekrar PIN istenmemeli (useAppLifecycle).
 *
 * Güvenlik: işaret yalnızca çağrı sürdüğü sürece geçerlidir. Kullanıcı bu ekrandan uzun süre
 * dönmezse (ör. kamerayı açıp telefonu bıraktı) dönüşte kilit yine istenir (MAX_AWAY_MS).
 */
let depth = 0;
let since: number | null = null;

/** Bu süreden uzun dışarıda kalındıysa dönüşte kilitlenir. */
export const EXTERNAL_MAX_AWAY_MS = 3 * 60 * 1000;

export async function withExternalActivity<T>(fn: () => Promise<T>): Promise<T> {
  depth += 1;
  if (since === null) since = Date.now();
  try {
    return await fn();
  } finally {
    depth -= 1;
    if (depth <= 0) {
      depth = 0;
      since = null;
    }
  }
}

/** Şu an uygulamanın açtığı bir sistem ekranı önde mi (takılı kalan işaret sayılmaz). */
export function isExternalActivityActive(now = Date.now()): boolean {
  return since !== null && now - since < EXTERNAL_MAX_AWAY_MS;
}
