// RevenueCat webhook → public.user_entitlements (migration 0023).
//
// Kurulum (yayın öncesi, onayla):
//   supabase secrets set REVENUECAT_WEBHOOK_AUTH=<uzun rastgele değer>
//   supabase functions deploy revenuecat-webhook --no-verify-jwt
//   RevenueCat → Project → Integrations → Webhooks: URL = <proje>/functions/v1/revenuecat-webhook,
//   Authorization header = "Bearer <aynı değer>".
// appUserID uygulamada Supabase kullanıcı kimliğidir (src/lib/purchases.ts).
import { createClient } from 'npm:@supabase/supabase-js@2';

const ENTITLEMENT = 'premium';

// Yetkiyi açık tutan olaylar (iptal edilse bile süre bitene kadar Premium sürer).
const ACTIVE_TYPES = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'PRODUCT_CHANGE',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_EXTENDED',
  'TEMPORARY_ENTITLEMENT_GRANT',
  'CANCELLATION',
  'BILLING_ISSUE',
]);

type RcEvent = {
  id?: string;
  type?: string;
  app_user_id?: string;
  entitlement_ids?: string[] | null;
  product_id?: string | null;
  store?: string | null;
  environment?: string | null;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
  transferred_from?: string[] | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function safeEqual(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0;
}

const iso = (ms?: number | null) => (ms ? new Date(ms).toISOString() : null);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const secret = Deno.env.get('REVENUECAT_WEBHOOK_AUTH');
  const auth = req.headers.get('authorization') ?? '';
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) {
    return new Response('unauthorized', { status: 401 });
  }

  let event: RcEvent;
  try {
    event = ((await req.json()) as { event?: RcEvent }).event ?? {};
  } catch {
    return new Response('bad request', { status: 400 });
  }
  const type = event.type ?? '';
  if (type === 'TEST') return new Response('ok');
  if (event.entitlement_ids && !event.entitlement_ids.includes(ENTITLEMENT)) {
    return new Response('ignored');
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const apply = (user: string, active: boolean, expiresAt: string | null) =>
    db.rpc('rc_apply_entitlement', {
      p_user: user,
      p_entitlement: ENTITLEMENT,
      p_active: active,
      p_expires_at: expiresAt,
      p_product_id: event.product_id ?? null,
      p_store: event.store ?? null,
      p_environment: event.environment ?? null,
      p_event_id: event.id ?? null,
      p_event_type: type,
      p_event_at: iso(event.event_timestamp_ms),
    });

  const results = [];
  if (type === 'TRANSFER') {
    // Abonelik başka hesaba taşındı: eski hesaplar kapanır; yeni hesap sonraki olayla açılır.
    for (const from of event.transferred_from ?? []) {
      if (UUID.test(from)) results.push(await apply(from, false, null));
    }
  } else if (event.app_user_id && UUID.test(event.app_user_id)) {
    const expiresAt = iso(event.expiration_at_ms);
    const active =
      ACTIVE_TYPES.has(type) && (expiresAt === null || Date.parse(expiresAt) > Date.now());
    if (ACTIVE_TYPES.has(type) || type === 'EXPIRATION') {
      results.push(await apply(event.app_user_id, active, expiresAt));
    }
  }

  const failed = results.find((r) => r.error);
  // Hata → 500: RevenueCat olayı yeniden dener.
  return failed ? new Response('db error', { status: 500 }) : new Response('ok');
});
