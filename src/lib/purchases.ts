import { Linking, Platform } from 'react-native';

import {
  PREMIUM_OFFERING,
  periodOf,
  snapshotFromCustomerInfo,
  trialDaysOf,
  type CustomerInfoLike,
  type PlanOffer,
} from '@/lib/premium';
import { usePremiumStore } from '@/stores/usePremiumStore';
import { withExternalActivity } from '@/lib/externalActivity';

/**
 * RevenueCat entegrasyonu. appUserID = Supabase kullanıcı kimliği: abonelik hesaba bağlıdır,
 * cihaz değişse de "Satın alımları geri yükle" ile döner. Fiyatlar mağazadan okunur.
 *
 * Herkese açık SDK anahtarları (gizli değildir) ortam değişkeninden gelir:
 *   EXPO_PUBLIC_REVENUECAT_IOS_KEY (appl_...), EXPO_PUBLIC_REVENUECAT_ANDROID_KEY (goog_...)
 * Anahtar ya da yerel modül yoksa (eski geliştirme istemcisi) mağaza "kullanılamaz" olur;
 * uygulama çökmez, Premium araçları kilitli kalır.
 */
type PurchasesModule = typeof import('react-native-purchases').default;
type PurchasesPackage = import('react-native-purchases').PurchasesPackage;

const API_KEY =
  Platform.OS === 'ios'
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    : Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
      : undefined;

let sdk: PurchasesModule | null = null;
let configuredFor: string | null = null;
let listening = false;

async function load(): Promise<PurchasesModule | null> {
  if (sdk) return sdk;
  if (!API_KEY) return null;
  try {
    sdk = (await import('react-native-purchases')).default;
    return sdk;
  } catch {
    return null;
  }
}

function onCustomerInfo(info: CustomerInfoLike) {
  const userId = usePremiumStore.getState().userId;
  if (!userId || userId !== configuredFor) return;
  void usePremiumStore.getState().setSnapshot(snapshotFromCustomerInfo(info, userId, Date.now()));
}

/** Oturum açılınca/kullanıcı değişince: SDK'yı bu kullanıcıyla kurar ve durumu yeniler. */
export async function startPurchases(userId: string): Promise<void> {
  const P = await load();
  usePremiumStore.getState().setStoreAvailable(!!P);
  if (!P) return;
  try {
    if (!configuredFor) {
      P.configure({ apiKey: API_KEY!, appUserID: userId });
    } else if (configuredFor !== userId) {
      await P.logIn(userId);
    }
    configuredFor = userId;
    if (!listening) {
      P.addCustomerInfoUpdateListener(onCustomerInfo);
      listening = true;
    }
    onCustomerInfo(await P.getCustomerInfo());
  } catch {
    // Ağ yoksa önbellekteki durum kullanılır.
  }
}

/** Uygulama öne gelince: abonelik başka cihazda/mağazada değişmiş olabilir. */
export async function refreshPurchases(): Promise<void> {
  if (!sdk || !configuredFor) return;
  try {
    onCustomerInfo(await sdk.getCustomerInfo());
  } catch {
    // Çevrimdışı: önbellek.
  }
}

/** Çıkışta: RevenueCat anonim kullanıcıya döner; sonraki kullanıcı öncekinin aboneliğini görmez. */
export async function stopPurchases(): Promise<void> {
  usePremiumStore.getState().reset();
  if (!sdk || !configuredFor) return;
  configuredFor = null;
  try {
    const anonymous = await sdk.isAnonymous();
    if (!anonymous) await sdk.logOut();
  } catch {
    // Yok say.
  }
}

export type PlanChoice = PlanOffer & { pkg: PurchasesPackage };

/** "default" offering'deki aylık ve yıllık paketler; deneme uygunluğu ile. */
export async function loadPlans(): Promise<PlanChoice[] | null> {
  const P = await load();
  if (!P || !configuredFor) return null;
  const offerings = await P.getOfferings();
  const offering = offerings.all[PREMIUM_OFFERING] ?? offerings.current;
  if (!offering) return [];
  const pkgs = [offering.annual, offering.monthly].filter((p): p is PurchasesPackage => !!p);

  // iOS: deneme uygunluğu ayrıca sorulur. Android: Play yalnızca uygun teklifleri döndürür.
  let eligible: Record<string, boolean> = {};
  if (Platform.OS === 'ios') {
    try {
      const res = await P.checkTrialOrIntroductoryPriceEligibility(
        pkgs.map((p) => p.product.identifier),
      );
      eligible = Object.fromEntries(
        Object.entries(res).map(([id, v]) => [
          id,
          v.status === P.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE,
        ]),
      );
    } catch {
      eligible = {};
    }
  }

  return pkgs
    .map((pkg): PlanChoice | null => {
      const prod = pkg.product;
      const period =
        periodOf(prod.subscriptionPeriod) ?? (pkg === offering.annual ? 'year' : 'month');
      const freeIso = prod.defaultOption?.freePhase?.billingPeriod?.iso8601 ?? null;
      const rawTrial = trialDaysOf({
        introPrice: prod.introPrice,
        freePhaseIso: freeIso,
      });
      const trialDays =
        Platform.OS === 'ios' ? (eligible[prod.identifier] ? rawTrial : null) : rawTrial;
      return {
        id: pkg.identifier,
        period,
        priceString: prod.priceString,
        perMonthString: period === 'year' ? prod.pricePerMonthString : null,
        trialDays,
        price: prod.price,
        currencyCode: prod.currencyCode,
        pkg,
      };
    })
    .filter((p): p is PlanChoice => !!p);
}

export type PurchaseOutcome = 'purchased' | 'cancelled' | 'pending' | 'failed';

export async function purchasePlan(plan: PlanChoice): Promise<PurchaseOutcome> {
  const P = await load();
  if (!P) return 'failed';
  try {
    const { customerInfo } = await withExternalActivity(() => P.purchasePackage(plan.pkg));
    onCustomerInfo(customerInfo);
    return 'purchased';
  } catch (e) {
    const err = e as { userCancelled?: boolean | null; code?: string };
    if (err.userCancelled || err.code === P.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
      return 'cancelled';
    }
    if (err.code === P.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return 'pending';
    return 'failed';
  }
}

/** Satın alımları geri yükle. Premium bulunduysa true. */
export async function restorePlans(): Promise<boolean | null> {
  const P = await load();
  if (!P || !configuredFor) return null;
  try {
    const info = await P.restorePurchases();
    onCustomerInfo(info);
    return !!info.entitlements.active.premium;
  } catch {
    return null;
  }
}

/** Aboneliği yönet: iOS sistem sayfası; Android Play abonelik sayfası. */
export async function manageSubscription(managementURL: string | null): Promise<void> {
  const P = await load();
  if (Platform.OS === 'ios' && P) {
    try {
      await P.showManageSubscriptions();
      return;
    } catch {
      // URL'ye düş.
    }
  }
  const url =
    managementURL ??
    (Platform.OS === 'android'
      ? 'https://play.google.com/store/account/subscriptions?package=com.ordino.fynpad'
      : 'https://apps.apple.com/account/subscriptions');
  await Linking.openURL(url);
}
