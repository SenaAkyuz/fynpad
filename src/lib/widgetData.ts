/**
 * Ana ekran widget'ının gösterdiği özet. Uygulama hesaplar ve biçimlendirir; widget yalnızca
 * bu hazır metinleri çizer (widget tarafında veri erişimi, ağ ya da hesaplama yoktur).
 *
 * Gizlilik:
 *  - Uygulama kilidi (PIN/biyometri) açıksa özet HİÇBİR tutar içermez ('locked').
 *  - Oturum kapanınca özet 'signedOut' ile değiştirilir; önceki kullanıcının verisi kalmaz.
 */
export type WidgetSnapshot =
  | { v: 1; state: 'signedOut'; title: string; body: string }
  | { v: 1; state: 'locked'; title: string; body: string }
  /** Widget Premium aracıdır; abonelik yoksa tutar göstermez. */
  | { v: 1; state: 'premium'; title: string; body: string }
  | {
      v: 1;
      state: 'ready';
      /** Ana etiket ("Bugün harcayabileceğin" ya da "Bugün harcanan"). */
      title: string;
      /** Biçimlendirilmiş ana tutar. */
      amount: string;
      /** Ana tutar eksi mi (aşım) — renk için. */
      negative: boolean;
      /** İkincil satır ("Bugün harcanan ₺120"). Boş olabilir. */
      detail: string;
    };

export type WidgetTexts = {
  signedOutTitle: string;
  signedOutBody: string;
  lockedTitle: string;
  lockedBody: string;
  premiumTitle: string;
  premiumBody: string;
  safeTitle: string;
  spentTitle: string;
  /** "{{amount}}" yer tutuculu. */
  spentDetail: string;
};

export function buildWidgetSnapshot(input: {
  signedIn: boolean;
  lockEnabled: boolean;
  /** Widget Premium hakkı. */
  premium: boolean;
  /** Bugün kalan harcanabilir (kuruş); hesaplarda para görünmüyorsa null. */
  todayLeftCents: number | null;
  /** Bugünkü toplam gider (kuruş), raporlama para biriminde. */
  spentTodayCents: number;
  format: (cents: number) => string;
  texts: WidgetTexts;
}): WidgetSnapshot {
  const { texts: x } = input;
  if (!input.signedIn) {
    return { v: 1, state: 'signedOut', title: x.signedOutTitle, body: x.signedOutBody };
  }
  if (input.lockEnabled) {
    return { v: 1, state: 'locked', title: x.lockedTitle, body: x.lockedBody };
  }
  if (!input.premium) {
    return { v: 1, state: 'premium', title: x.premiumTitle, body: x.premiumBody };
  }
  const spent = input.format(input.spentTodayCents);
  if (input.todayLeftCents == null) {
    return {
      v: 1,
      state: 'ready',
      title: x.spentTitle,
      amount: spent,
      negative: false,
      detail: '',
    };
  }
  return {
    v: 1,
    state: 'ready',
    title: x.safeTitle,
    amount: input.format(input.todayLeftCents),
    negative: input.todayLeftCents < 0,
    detail: x.spentDetail.replace('{{amount}}', spent),
  };
}

/** Diskten okunan değeri doğrular; bozuk/eski biçimde null (widget "giriş yap" gösterir). */
export function parseWidgetSnapshot(raw: string | null): WidgetSnapshot | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<WidgetSnapshot>;
    if (s?.v !== 1 || typeof s.title !== 'string') return null;
    if (s.state === 'ready') {
      return typeof s.amount === 'string' ? (s as WidgetSnapshot) : null;
    }
    if (s.state === 'locked' || s.state === 'signedOut' || s.state === 'premium') {
      return typeof s.body === 'string' ? (s as WidgetSnapshot) : null;
    }
    return null;
  } catch {
    return null;
  }
}
