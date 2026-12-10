/**
 * Premium (RevenueCat) için saf yardımcılar: erişim kararı, önbellek doğrulama, deneme/fiyat
 * metinleri. Yerel SDK'ya bağlı değildir; test edilebilir.
 *
 * İlkeler:
 *  - Fiyatlar koda yazılmaz; mağazadan (RevenueCat offering "default") gelen yerel fiyat metni
 *    gösterilir.
 *  - Abonelik bitince hiçbir kayıt silinmez ve verilere erişim engellenmez; yalnızca Premium
 *    araçlarına yeni giriş kapanır.
 */
export const PREMIUM_ENTITLEMENT = 'premium';
export const PREMIUM_OFFERING = 'default';

/** Cihazda önbelleğe alınan abonelik durumu (çevrimdışı açılışta da doğru karar için). */
export type PremiumSnapshot = {
  /** Supabase kullanıcı kimliği (RevenueCat appUserID ile aynı). */
  userId: string;
  active: boolean;
  /** Entitlement bitişi (ms); ömür boyu/bilinmiyorsa null. */
  expiresAt: number | null;
  willRenew: boolean;
  /** 'TRIAL' | 'NORMAL' | 'INTRO' ... */
  periodType: string | null;
  /** 'APP_STORE' | 'PLAY_STORE' ... */
  store: string | null;
  productId: string | null;
  managementURL: string | null;
  /** Son doğrulama zamanı (ms). */
  checkedAt: number;
};

/** Çevrimdışı önbellek en fazla bu kadar güvenilir (süresi dolmamış olsa bile). */
export const SNAPSHOT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Önbellekteki duruma göre Premium açık mı? Başka kullanıcıya ait, süresi geçmiş veya çok eski
 * önbellek Premium saymaz.
 */
export function isPremiumActive(
  snap: PremiumSnapshot | null | undefined,
  userId: string | null | undefined,
  now: number,
): boolean {
  if (!snap || !userId || snap.userId !== userId || !snap.active) return false;
  if (snap.expiresAt != null && snap.expiresAt <= now) return false;
  return now - snap.checkedAt <= SNAPSHOT_MAX_AGE_MS;
}

/** RevenueCat CustomerInfo'nun ihtiyaç duyulan kısmı (SDK tiplerinden bağımsız). */
export type CustomerInfoLike = {
  entitlements: {
    active: Record<
      string,
      {
        expirationDateMillis: number | null;
        willRenew: boolean;
        periodType: string;
        store: string;
        productIdentifier: string;
      }
    >;
  };
  managementURL: string | null;
};

export function snapshotFromCustomerInfo(
  info: CustomerInfoLike,
  userId: string,
  now: number,
): PremiumSnapshot {
  const e = info.entitlements.active[PREMIUM_ENTITLEMENT];
  return {
    userId,
    active: !!e,
    expiresAt: e?.expirationDateMillis ?? null,
    willRenew: e?.willRenew ?? false,
    periodType: e?.periodType ?? null,
    store: e?.store ?? null,
    productId: e?.productIdentifier ?? null,
    managementURL: info.managementURL,
    checkedAt: now,
  };
}

export type PlanPeriod = 'month' | 'year';

/** Ekranda gösterilecek plan (mağaza paketinden türetilir). */
export type PlanOffer = {
  id: string;
  period: PlanPeriod;
  /** Mağazanın yerel fiyat metni ("₺99,99", "$19.99"). */
  priceString: string;
  /** Yıllık planda aylık karşılığı (mağazadan); yoksa null. */
  perMonthString: string | null;
  /** Kullanıcı ücretsiz denemeye uygunsa gün sayısı; değilse null. */
  trialDays: number | null;
  /** Mağazanın sayısal fiyatı ve para birimi (tasarruf oranı için; mağazadan gelmezse yok). */
  price?: number;
  currencyCode?: string;
};

/**
 * Yıllık planın aylığa göre tasarruf yüzdesi: 1 − yıllık / (aylık × 12), aşağı yuvarlanır.
 * Yalnız iki plan da mağazadan aynı para biriminde sayısal fiyatla geldiyse ve tasarruf en az
 * %5 ise; aksi halde null (sabit/uydurma oran gösterilmez).
 */
export function yearlySavingsPercent(plans: readonly Pick<PlanOffer, 'period' | 'price' | 'currencyCode'>[]): number | null {
  const month = plans.find((p) => p.period === 'month');
  const year = plans.find((p) => p.period === 'year');
  if (!month?.price || !year?.price || month.currencyCode !== year.currencyCode) return null;
  const pct = Math.floor((1 - year.price / (month.price * 12)) * 100);
  return pct >= 5 && pct < 100 ? pct : null;
}

/** ISO 8601 süre ("P1Y", "P1M", "P7D", "P1W") → plan dönemi / gün. */
export function periodOf(iso: string | null | undefined): PlanPeriod | null {
  if (!iso) return null;
  if (/^P1Y$/.test(iso) || /^P12M$/.test(iso)) return 'year';
  if (/^P1M$/.test(iso) || /^P4W$/.test(iso)) return 'month';
  return null;
}

export function isoToDays(iso: string | null | undefined): number | null {
  const m = /^P(\d+)([DWMY])$/.exec(iso ?? '');
  if (!m) return null;
  const n = Number(m[1]);
  return { D: n, W: n * 7, M: n * 30, Y: n * 365 }[m[2] as 'D' | 'W' | 'M' | 'Y'];
}

/** Ücretsiz deneme (iOS introPrice birimi, Android freePhase süresi) → gün. */
export function trialDaysOf(p: {
  introPrice?: {
    price: number;
    periodUnit: string;
    periodNumberOfUnits: number;
  } | null;
  freePhaseIso?: string | null;
}): number | null {
  if (p.freePhaseIso) return isoToDays(p.freePhaseIso);
  const ip = p.introPrice;
  if (!ip || ip.price !== 0) return null;
  const unit = ip.periodUnit.toUpperCase();
  const n = ip.periodNumberOfUnits;
  if (unit === 'DAY') return n;
  if (unit === 'WEEK') return n * 7;
  if (unit === 'MONTH') return n * 30;
  if (unit === 'YEAR') return n * 365;
  return null;
}

/**
 * Sunucudaki yetki kaydı (public.user_entitlements, RevenueCat webhook'u yazar). Yalnızca ek
 * güvencedir: SDK'nın Premium kararını asla kapatmaz, yalnızca SDK'nın göremediği durumda
 * (ör. mağaza modülü yok, geçici SDK hatası) aktif aboneliği tanır.
 */
export type ServerEntitlement = {
  userId: string;
  active: boolean;
  /** ms; ömür boyu/bilinmiyorsa null. */
  expiresAt: number | null;
  /** Kaydı yazan son mağaza olayının zamanı (ms); bilinmiyorsa null. */
  eventAt: number | null;
};

/** Sunucu kaydına göre Premium açık mı? (has_premium() SQL fonksiyonuyla aynı kural.) */
export function isServerPremiumActive(
  e: ServerEntitlement | null | undefined,
  userId: string | null | undefined,
  now: number,
): boolean {
  if (!e || !userId || e.userId !== userId || !e.active) return false;
  return e.expiresAt == null || e.expiresAt > now;
}

/**
 * Son karar: en yeni bilgi kazanır. SDK (mağaza) durumu sunucu kaydından daha yeni bir zamanda
 * doğruladıysa sunucu kaydı yok sayılır; böylece iade/iptal/sona erme bildirimi webhook'a
 * ulaşmasa bile eski "aktif" sunucu kaydı Premium'u açık tutamaz. Sunucu kaydı yalnızca SDK'nın
 * bu kullanıcı için hiç/daha önce doğrulamadığı durumda (ör. mağaza modülü yok) devreye girer.
 */
export function resolvePremium(
  snap: PremiumSnapshot | null | undefined,
  server: ServerEntitlement | null | undefined,
  userId: string | null | undefined,
  now: number,
): boolean {
  if (isPremiumActive(snap, userId, now)) return true;
  if (!isServerPremiumActive(server, userId, now)) return false;
  const sdkCheckedAt = snap && snap.userId === userId ? snap.checkedAt : null;
  if (sdkCheckedAt == null) return true;
  return server!.eventAt != null && server!.eventAt > sdkCheckedAt;
}
