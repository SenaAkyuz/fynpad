import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { clearAppCache } from "@/lib/clearAppCache";
import { markPasswordCreated } from "@/lib/authCapabilities";
import { cancelUserNotifications } from "@/lib/notifications";
import { supabase } from "@/lib/supabase";
import type { Locale } from "@/stores/useAppStore";
import { useAuthStore } from "@/stores/useAuthStore";

export type DefaultCurrency = "TRY" | "USD" | "EUR";

/**
 * Auth işlem sonucu. `cancelled` yalnızca kullanıcı OAuth tarayıcısını kendisi kapattığında
 * (dismiss/cancel) true olur → çağıran taraf bunu gerçek bir hata gibi GÖSTERMEMELİ, sessizce
 * geçmeli. Session'a/navigasyona dokunulmaz (kullanıcı neredeyse orada kalır).
 */
export type AuthResult =
  { success: true } | { success: false; errorKey: string; cancelled?: boolean };

/**
 * Kayıt sonucu. Email confirmation AÇIK ise signUp session döndürmez (requiresVerification:true)
 * → kullanıcı 6 haneli kodla e-postasını doğrulamalı. KAPALI ise auto-login (requiresVerification:false).
 */
export type SignUpResult =
  | { success: true; requiresVerification: boolean }
  | { success: false; errorKey: string };

type SupabaseLikeError =
  { code?: string; message?: string; status?: number } | null | undefined;

function getOAuthCallbackParam(url: string, name: string): string | null {
  try {
    const parsed = new URL(url);
    const queryValue = parsed.searchParams.get(name);
    if (queryValue) return queryValue;
    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ""));
    return hashParams.get(name);
  } catch {
    return null;
  }
}

/** Dev modda gerçek Supabase hatasını telefon console'una basar. */
function logAuthError(context: string, error: unknown): void {
  if (__DEV__) {
    const e = error as SupabaseLikeError;
    console.log(
      `[FynPad/auth] ${context} error:`,
      JSON.stringify(
        { message: e?.message, status: e?.status, code: e?.code },
        null,
        2,
      ),
    );
  }
}

/** Supabase hata kodu/mesajını i18n key'ine çevirir. Spesifik kodlar önce kontrol edilir. */
function mapAuthError(error: unknown): string {
  const e = error as SupabaseLikeError;
  const code = (e?.code ?? "").toString().toLowerCase();
  const status = e?.status;
  const msg = (e?.message ?? "").toLowerCase();

  // Kod yeniden gönderme bekleme süresi (~60 sn): "For security purposes, you can only request
  // this after N seconds". Supabase bunu da 429 + over_email_send_rate_limit ile döndürür; saatlik
  // limitten (rateLimitEmail, "1 saat bekle") yalnızca mesajla ayrılır → genel 429'dan ÖNCE.
  if (
    msg.includes("for security purposes") ||
    /only request this after \d+ seconds?/.test(msg)
  ) {
    return "errors.auth.resendCooldown";
  }

  // Rate limit (Supabase free tier ~4 mail/saat) — login'de 429 maskelenmesin diye en başta.
  if (
    code === "over_email_send_rate_limit" ||
    code === "email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    status === 429 ||
    msg.includes("rate limit") ||
    msg.includes("too many")
  ) {
    return "errors.auth.rateLimitEmail";
  }

  // Redirect URL izinli değil
  if (
    code === "redirect_to_not_allowed" ||
    (msg.includes("redirect") && msg.includes("not allowed"))
  ) {
    return "errors.auth.redirectNotAllowed";
  }

  // OTP kodu geçersiz / süresi dolmuş (şifre sıfırlama kodu)
  if (
    code === "otp_expired" ||
    code === "otp_disabled" ||
    msg.includes("token has expired") ||
    (msg.includes("token") && msg.includes("invalid")) ||
    msg.includes("otp")
  ) {
    return "errors.auth.otpExpiredOrInvalid";
  }

  // E-posta zaten kayıtlı
  if (
    code === "user_already_exists" ||
    msg.includes("already registered") ||
    msg.includes("already been registered") ||
    msg.includes("already exists")
  ) {
    return "errors.auth.emailAlreadyInUse";
  }

  // E-posta doğrulanmamış (confirm-email açıkken doğrulanmamış hesapla login denemesi)
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "errors.auth.emailNotConfirmed";
  }

  // Hatalı kimlik bilgisi
  if (code === "invalid_credentials" || msg.includes("invalid login")) {
    return "errors.auth.invalidCredentials";
  }

  // Yeni şifre eskisiyle aynı — "New password should be different..." mesajı aşağıdaki
  // weak-password eşleşmesine ("password should") düşmesin diye önce.
  if (
    code === "same_password" ||
    msg.includes("new password should be different")
  ) {
    return "errors.auth.samePassword";
  }

  // Zayıf şifre
  if (
    code === "weak_password" ||
    msg.includes("weak password") ||
    msg.includes("password should")
  ) {
    return "errors.auth.weakPassword";
  }

  // Geçersiz e-posta formatı (validation normalde önce yakalar)
  if (code === "email_address_invalid" || msg.includes("invalid email")) {
    return "errors.auth.invalidEmail";
  }

  // Ağ hatası / status yok
  if (
    msg.includes("network") ||
    msg.includes("fetch") ||
    status === 0 ||
    !status
  ) {
    return "errors.auth.network";
  }

  return "errors.auth.unknown";
}

/** Hatayı logla + i18n key döndür (helper'larda tek satır kullanım için). */
function fail(
  context: string,
  error: unknown,
): { success: false; errorKey: string } {
  logAuthError(context, error);
  return { success: false, errorKey: mapAuthError(error) };
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  locale: Locale;
  defaultCurrency: DefaultCurrency;
}): Promise<SignUpResult> {
  const { email, password, locale, defaultCurrency } = params;
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { locale, default_currency: defaultCurrency } },
    });
    if (error) {
      return fail("signUp", error);
    }
    // Var olan bir e-posta için Supabase boş identities ile sahte bir user döndürür
    // (enumeration koruması) → "already in use" say.
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return { success: false, errorKey: "errors.auth.emailAlreadyInUse" };
    }
    // Email confirmation AÇIKken session null döner → kullanıcı OTP ile doğrulamalı.
    // KAPALIyken auto-login (session dolu) → doğrudan dashboard.
    return { success: true, requiresVerification: !data.session };
  } catch (error) {
    return fail("signUp", error);
  }
}

/**
 * Kayıt (signup) OTP kodunu doğrular → e-postayı onaylar ve full session açar.
 * Şifre sıfırlamadaki verifyOtp ile paralel; type 'signup'.
 */
export async function verifySignupOtp(params: {
  email: string;
  token: string;
}): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.verifyOtp({
      email: params.email,
      token: params.token,
      type: "signup",
    });
    if (error) {
      return fail("verifySignupOtp", error);
    }
    return { success: true };
  } catch (error) {
    return fail("verifySignupOtp", error);
  }
}

/** Kayıt doğrulama (signup) OTP kodunu yeniden e-posta ile gönderir. */
export async function resendSignupOtp(params: {
  email: string;
}): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: params.email,
    });
    if (error) {
      return fail("resendSignupOtp", error);
    }
    return { success: true };
  } catch (error) {
    return fail("resendSignupOtp", error);
  }
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: params.email,
      password: params.password,
    });
    if (error) {
      return fail("signIn", error);
    }
    return { success: true };
  } catch (error) {
    return fail("signIn", error);
  }
}

export async function getGoogleOAuthUrl(): Promise<
  { success: true; url: string } | { success: false; errorKey: string }
> {
  try {
    const redirectTo = Linking.createURL("auth/callback");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      return fail("getGoogleOAuthUrl", error);
    }
    if (!data.url) {
      return { success: false, errorKey: "errors.auth.unknown" };
    }
    return { success: true, url: data.url };
  } catch (error) {
    return fail("getGoogleOAuthUrl", error);
  }
}

/**
 * Aynı OAuth code'unu iki handler (openAuthSessionAsync sonucu + `auth/callback` deep link ekranı)
 * paralel exchange etmeye çalışabilir. İkinci çağrı `pkce_code_verifier_not_found` /
 * "code already used" alır ve kullanıcıya YANLIŞ hata gösterilir. Code başına TEK exchange
 * promise'i paylaşılır → EŞZAMANLI ikinci çağrı ilkinin sonucunu bekler (idempotent).
 *
 * Kayıt, promise SETTLE OLDUKTAN SONRA silinir: guard'ın amacı eşzamanlı çağrıları
 * birleştirmektir, tamamlanmış kodları süresiz saklamak değil. Eskiden hiç silinmiyordu →
 * OAuth kodları uygulama kapanana kadar bellekte birikiyordu. Settle sonrası aynı code ile
 * gelen GEÇ bir çağrı yeniden exchange dener; hata alsa bile her iki çağıran da ardından
 * `getSession()` kontrolü yaptığı için (aşağıya bkz.) yanlış hata gösterilmez.
 */
const exchangeInFlight = new Map<string, Promise<{ error: unknown }>>();

async function exchangeCodeOnce(code: string): Promise<{ error: unknown }> {
  const inFlight = exchangeInFlight.get(code);
  if (inFlight) return inFlight;

  const promise = supabase.auth
    .exchangeCodeForSession(code)
    .then(({ error }) => ({ error: error as unknown }))
    .finally(() => {
      exchangeInFlight.delete(code);
    });
  exchangeInFlight.set(code, promise);
  return promise;
}

export async function signInWithGoogle(): Promise<AuthResult> {
  try {
    const redirectTo = Linking.createURL("auth/callback");

    if (Platform.OS === "web") {
      const res = await getGoogleOAuthUrl();
      if (!res.success) return res;
      window.location.assign(res.url);
      return { success: true };
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      return fail("signInWithGoogle", error);
    }
    if (!data.url) {
      return { success: false, errorKey: "errors.auth.unknown" };
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    // dismiss/cancel/locked → kullanıcı akışı kendisi kesti. Gerçek hata değil: session'a
    // ve navigasyona DOKUNMA, çağıran taraf sessizce geçsin (cancelled:true).
    if (result.type !== "success") {
      return {
        success: false,
        errorKey: "errors.auth.oauthCancelled",
        cancelled: true,
      };
    }

    const providerError = getOAuthCallbackParam(
      result.url,
      "error_description",
    );
    if (providerError) {
      // Session-önce-hata kuralı: callback ekranı bu sırada oturumu açtıysa hata gösterme.
      const { data: onError } = await supabase.auth.getSession();
      if (onError.session) return { success: true };
      return fail("signInWithGoogle.provider", { message: providerError });
    }

    const code = getOAuthCallbackParam(result.url, "code");
    if (!code) {
      return { success: false, errorKey: "errors.auth.unknown" };
    }

    const { error: exchangeError } = await exchangeCodeOnce(code);
    if (exchangeError) {
      // Yarış: callback ekranı aynı code'u önce exchange ettiyse burada verifier tükenmiş olur
      // ama session VARDIR → hata sayma, başarı dön.
      const { data: after } = await supabase.auth.getSession();
      if (after.session) return { success: true };
      return fail("signInWithGoogle.exchangeCodeForSession", exchangeError);
    }
    return { success: true };
  } catch (error) {
    return fail("signInWithGoogle", error);
  }
}

/**
 * Sign in with Apple (yalnızca iOS). App Store kuralı 4.8: Google ile giriş sunan uygulama Apple ile
 * girişi de sunmalı. Akış: yerel Apple sayfası → identityToken → Supabase `signInWithIdToken`.
 * Nonce: Apple'a SHA-256 özeti, Supabase'e ham hâli gider (token yeniden oynatılamasın).
 * Apple adı YALNIZCA ilk girişte verir → o an profile yazılır (boşsa); sonraki girişlerde dokunulmaz.
 */
export async function signInWithApple(): Promise<AuthResult> {
  if (Platform.OS !== "ios") {
    return { success: false, errorKey: "errors.auth.unknown" };
  }
  try {
    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce,
    );
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) {
      return { success: false, errorKey: "errors.auth.unknown" };
    }
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error) {
      return fail("signInWithApple", error);
    }
    const fullName = [
      credential.fullName?.givenName,
      credential.fullName?.familyName,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    const userId = data.user?.id;
    if (fullName && userId) {
      // Yalnızca boşsa yaz: kullanıcının sonradan düzenlediği adı ezme. Hata girişi bozmaz.
      try {
        await supabase
          .from("profiles")
          .update({ full_name: fullName })
          .eq("id", userId)
          .is("full_name", null);
      } catch {
        // yut
      }
    }
    return { success: true };
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "ERR_REQUEST_CANCELED") {
      return {
        success: false,
        errorKey: "errors.auth.oauthCancelled",
        cancelled: true,
      };
    }
    return fail("signInWithApple", error);
  }
}

/** Bu cihazda Apple ile giriş kullanılabilir mi (iOS 13+). */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== "ios") return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export function hasOAuthCallbackParams(url: string): boolean {
  return !!(
    getOAuthCallbackParam(url, "code") ||
    getOAuthCallbackParam(url, "error") ||
    getOAuthCallbackParam(url, "error_description")
  );
}

export async function completeOAuthCallback(url: string): Promise<AuthResult> {
  try {
    const providerError =
      getOAuthCallbackParam(url, "error_description") ??
      getOAuthCallbackParam(url, "error");
    if (providerError) {
      // Session-önce-hata kuralı: paralel handler bu sırada oturumu açmış olabilir → hata sayma.
      const { data: onError } = await supabase.auth.getSession();
      if (onError.session) return { success: true };
      return fail("completeOAuthCallback.provider", { message: providerError });
    }

    const code = getOAuthCallbackParam(url, "code");
    if (!code) {
      return { success: false, errorKey: "errors.auth.unknown" };
    }

    // Idempotent: openAuthSessionAsync veya paralel bir handler code'u zaten exchange edip session
    // açtıysa TEKRAR exchange etme — "code already used" hatası + yanlış "something went wrong"
    // toast'ı yerine başarı say (session zaten var).
    const { data: existing } = await supabase.auth.getSession();
    if (existing.session) {
      return { success: true };
    }

    const { error } = await exchangeCodeOnce(code);
    if (error) {
      // Yarış: signInWithGoogle aynı code'u önce exchange ettiyse verifier tükenmiş olur ama
      // session VARDIR → hata gösterme, başarı say.
      const { data: after } = await supabase.auth.getSession();
      if (after.session) {
        return { success: true };
      }
      return fail("completeOAuthCallback.exchangeCodeForSession", error);
    }
    return { success: true };
  } catch (error) {
    return fail("completeOAuthCallback", error);
  }
}

/**
 * Kullanıcı kaynaklı (kasıtlı) çıkışları, refresh token'ın istemsiz sonlanmasından
 * ayırt etmek için bayrak. Kasıtlı çıkışta "oturum süresi doldu" bildirimi GÖSTERİLMEZ.
 */
let intentionalSignOut = false;

/** Kasıtlı bir signOut'tan hemen önce çağrılır (supabase.auth.signOut'u doğrudan çağıran yerler için). */
export function markIntentionalSignOut(): void {
  intentionalSignOut = true;
}

/** Bayrağı okuyup sıfırlar — SIGNED_OUT listener'ında bildirim gösterilip gösterilmeyeceğini belirler. */
export function consumeIntentionalSignOut(): boolean {
  const wasIntentional = intentionalSignOut;
  intentionalSignOut = false;
  return wasIntentional;
}

export async function signOut(): Promise<void> {
  intentionalSignOut = true;
  // userId'yi signOut'tan ÖNCE yakala — sonrasında session yok, kimin bildirimlerinin
  // iptal edileceği bilinemez.
  const signingOutUserId = useAuthStore.getState().session?.user?.id ?? null;

  await supabase.auth.signOut();
  useAuthStore.getState().setSession(null);

  // A'nın zamanlanmış bildirimleri cihazda kalırsa B giriş yaptıktan sonra da çalışır.
  // YALNIZCA bu kullanıcınınkiler iptal edilir (bkz. lib/notifications.ts).
  if (signingOutUserId) {
    await cancelUserNotifications(signingOutUserId);
  }
  // Sonraki kullanıcı öncekinin verisini görmesin (bkz. lib/clearAppCache.ts).
  // Disk temizliği başarısız olsa bile ÇIKIŞ TAMAMLANMALI — aksi halde kullanıcı
  // uygulamada kilitli kalır. Bellek cache'i her koşulda temizlenmiş olur ve
  // query key'lerindeki userId ikinci savunma katmanı olarak devrededir.
  try {
    await clearAppCache();
  } catch (e) {
    logAuthError("signOut.clearAppCache", e);
  }
}

/**
 * Şifre sıfırlama OTP kodunu e-posta ile gönderir. Deep link (redirectTo) KULLANMAZ —
 * e-posta template'i `{{ .Token }}` ile 6 haneli kod basar; kullanıcı kodu app'e girer.
 */
export async function sendPasswordResetEmail(params: {
  email: string;
}): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(params.email);
    if (error) {
      return fail("resetPasswordForEmail", error);
    }
    return { success: true };
  } catch (error) {
    return fail("resetPasswordForEmail", error);
  }
}

/**
 * Şifre GERÇEKTEN değiştikten sonra "şifresi var" bayrağını işaretler. Hata kullanıcıya
 * yansıtılmaz: eskiden bu RPC (ağ / eksik migration) hata verince şifre değişmiş olduğu
 * halde ekranda hata çıkıyor, OTP akışında kullanıcı tükenmiş kodla tekrar denemeye
 * zorlanıyordu. Bayrak yazılamazsa en kötü ihtimalle Ayarlar'da "şifre oluştur" görünür;
 * şifre değişikliğinin kendisi başarılıdır.
 */
async function markPasswordCreatedBestEffort(context: string): Promise<void> {
  try {
    await markPasswordCreated();
  } catch (error) {
    logAuthError(`${context}.markPasswordCreated`, error);
  }
}

/**
 * Bu sıfırlama akışında OTP'si BAŞARIYLA doğrulanmış (recovery session açılmış) ama şifresi
 * henüz yazılamamış istek: `email|token`. Bkz. verifyPasswordResetOtp.
 */
let verifiedRecovery: { email: string; token: string } | null = null;

const sameEmail = (a: string | null | undefined, b: string) =>
  !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * OTP kodunu doğrular (recovery session açar) ve yeni şifreyi yazar. Tek adımda iki
 * Supabase çağrısı: verifyOtp → updateUser. Deep link / PKCE gerekmez.
 *
 * Kısmi başarı: verifyOtp başarılı olup updateUser hata verirse (zayıf/eskiyle aynı şifre,
 * ağ kopması) OTP TÜKENMİŞTİR. Eskiden kullanıcı yeni şifreyle tekrar denediğinde aynı kod
 * yeniden verifyOtp'ye gidiyor, "kod geçersiz/süresi dolmuş" alıyor ve takılıyordu. Artık
 * aynı e-posta + kod için recovery session hâlâ açıksa verifyOtp atlanır, yalnızca
 * updateUser tekrarlanır. (Yalnızca bu akışta doğrulanmış kod için — açık bir oturum tek
 * başına OTP adımını atlatmaz.)
 */
export async function verifyPasswordResetOtp(params: {
  email: string;
  token: string;
  newPassword: string;
}): Promise<AuthResult> {
  try {
    let alreadyVerified = false;
    if (
      verifiedRecovery &&
      sameEmail(verifiedRecovery.email, params.email) &&
      verifiedRecovery.token === params.token
    ) {
      const { data } = await supabase.auth.getSession();
      alreadyVerified = sameEmail(data.session?.user?.email, params.email);
    }

    if (!alreadyVerified) {
      verifiedRecovery = null;
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: params.email,
        token: params.token,
        type: "recovery",
      });
      if (verifyError) {
        return fail("verifyPasswordResetOtp", verifyError);
      }
      verifiedRecovery = { email: params.email, token: params.token };
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: params.newPassword,
    });
    if (updateError) {
      return fail("verifyPasswordResetOtp", updateError);
    }
    verifiedRecovery = null;
    await markPasswordCreatedBestEffort("verifyPasswordResetOtp");
    return { success: true };
  } catch (error) {
    return fail("verifyPasswordResetOtp", error);
  }
}

/** Reset deep link ile session açıldıktan sonra yeni şifreyi yazar. */
/**
 * Hassas işlem öncesi yeniden doğrulama.
 *
 * Şifre değişimi açık session ile tek adımda yapılıyordu: cihazı eline geçiren biri
 * (uygulama kilidi yoksa veya kilit açıkken) mevcut şifreyi BİLMEDEN hesabın şifresini
 * değiştirip kalıcı erişim sağlayabilirdi. Artık mevcut şifre tekrar doğrulanır.
 *
 * Doğrulama `signInWithPassword` ile yapılır — aynı kullanıcı için yeni bir session
 * üretir, oturum kaybı olmaz. Yanlış şifrede Supabase invalid_credentials döner.
 */
export async function reauthenticateWithPassword(params: {
  currentPassword: string;
}): Promise<AuthResult> {
  try {
    const { data } = await supabase.auth.getUser();
    const email = data.user?.email;
    if (!email) {
      return { success: false, errorKey: "errors.auth.unknown" };
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: params.currentPassword,
    });
    if (error) {
      return fail("reauthenticate", error);
    }
    return { success: true };
  } catch (error) {
    return fail("reauthenticate", error);
  }
}

export async function updatePassword(params: {
  newPassword: string;
}): Promise<AuthResult> {
  try {
    const { error } = await supabase.auth.updateUser({
      password: params.newPassword,
    });
    if (error) {
      return fail("updatePassword", error);
    }
    await markPasswordCreatedBestEffort("updatePassword");
    return { success: true };
  } catch (error) {
    return fail("updatePassword", error);
  }
}
