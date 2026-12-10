// Apple ile giriş yapan kullanıcı hesabını silerken Apple yetkisini iptal eder
// (App Store 5.1.1(v), https://developer.apple.com/documentation/sign_in_with_apple/revoke_tokens).
//
// Uygulama silmeden hemen önce yeni bir authorizationCode alır ve buraya gönderir; fonksiyon kodu
// token'a çevirip iptal eder. Çağıran oturum açmış olmalı (JWT doğrulaması açık).
//
// Gizli değerler (Apple Developer → Keys → "Sign in with Apple" anahtarı):
//   APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (.p8 içeriği), APPLE_CLIENT_ID (bundle id).
// Tanımlı değilse { status: 'not_configured' } döner; uygulama silmeyi yine tamamlar.
//
// Yayın (onayla): supabase functions deploy apple-revoke --use-api   (--no-verify-jwt KULLANMA)
import { importPKCS8, SignJWT } from 'npm:jose@5';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function clientSecret(teamId: string, keyId: string, pem: string, clientId: string) {
  const key = await importPKCS8(pem.replace(/\\n/g, '\n'), 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setIssuer(teamId)
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience('https://appleid.apple.com')
    .setSubject(clientId)
    .sign(key);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  const teamId = Deno.env.get('APPLE_TEAM_ID');
  const keyId = Deno.env.get('APPLE_KEY_ID');
  const pem = Deno.env.get('APPLE_PRIVATE_KEY');
  const clientId = Deno.env.get('APPLE_CLIENT_ID') ?? 'com.ordino.fynpad';
  if (!teamId || !keyId || !pem) return json({ status: 'not_configured' });

  let code: unknown;
  try {
    code = ((await req.json()) as { code?: unknown }).code;
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  if (typeof code !== 'string' || code.length < 10 || code.length > 2048) {
    return json({ error: 'bad request' }, 400);
  }

  try {
    const secret = await clientSecret(teamId, keyId, pem, clientId);
    const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secret,
        code,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) return json({ status: 'exchange_failed' }, 502);
    const tokens = (await tokenRes.json()) as { refresh_token?: string; access_token?: string };
    const token = tokens.refresh_token ?? tokens.access_token;
    if (!token) return json({ status: 'exchange_failed' }, 502);

    const revokeRes = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secret,
        token,
        token_type_hint: tokens.refresh_token ? 'refresh_token' : 'access_token',
      }),
    });
    return revokeRes.ok ? json({ status: 'revoked' }) : json({ status: 'revoke_failed' }, 502);
  } catch {
    return json({ status: 'error' }, 500);
  }
});
