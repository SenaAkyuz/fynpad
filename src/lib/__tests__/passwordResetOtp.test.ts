import { sendPasswordResetEmail, verifyPasswordResetOtp } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/**
 * Şifremi unuttum (OTP) akışı: resetPasswordForEmail → verifyOtp(type 'recovery') → updateUser.
 *
 * Kritik kenar durum: verifyOtp başarılı + updateUser hatalı (zayıf/eskiyle aynı şifre, ağ)
 * → OTP tükenmiştir. Tekrar denemede aynı kod yeniden verifyOtp'ye GİTMEMELİ (aksi halde
 * "kod geçersiz" alıp takılır); açık recovery session ile yalnızca updateUser tekrarlanır.
 */

const resetMock = jest.spyOn(supabase.auth, 'resetPasswordForEmail');
const verifyMock = jest.spyOn(supabase.auth, 'verifyOtp');
const updateMock = jest.spyOn(supabase.auth, 'updateUser');
const getSessionMock = jest.spyOn(supabase.auth, 'getSession');
const rpcMock = jest.spyOn(supabase, 'rpc');

beforeEach(() => {
  // mark_my_password_created — şifre değiştikten sonraki yan bayrak.
  rpcMock.mockImplementation(() => Promise.resolve({ data: null, error: null }) as never);
});

const ok = () => Promise.resolve({ data: {}, error: null } as never);
const sessionFor = (email: string | null) => () =>
  Promise.resolve({
    data: { session: email ? { user: { id: 'u1', email } } : null },
    error: null,
  } as never);

afterEach(() => {
  jest.clearAllMocks();
});

describe('sendPasswordResetEmail', () => {
  it('deep link olmadan resetPasswordForEmail çağırır', async () => {
    resetMock.mockImplementation(ok);
    await expect(sendPasswordResetEmail({ email: 'a@b.com' })).resolves.toEqual({ success: true });
    expect(resetMock).toHaveBeenCalledWith('a@b.com');
  });

  it('429 → rateLimitEmail', async () => {
    resetMock.mockImplementation(
      () =>
        Promise.resolve({
          data: null,
          error: { status: 429, code: 'over_email_send_rate_limit', message: 'rate limit' },
        }) as never
    );
    await expect(sendPasswordResetEmail({ email: 'a@b.com' })).resolves.toEqual({
      success: false,
      errorKey: 'errors.auth.rateLimitEmail',
    });
  });

  it('60 sn bekleme ("only request this after N seconds") → resendCooldown (1 saat mesajı değil)', async () => {
    resetMock.mockImplementation(
      () =>
        Promise.resolve({
          data: null,
          error: {
            status: 429,
            code: 'over_email_send_rate_limit',
            message: 'For security purposes, you can only request this after 42 seconds.',
          },
        }) as never
    );
    await expect(sendPasswordResetEmail({ email: 'a@b.com' })).resolves.toEqual({
      success: false,
      errorKey: 'errors.auth.resendCooldown',
    });
  });
});

describe('verifyPasswordResetOtp', () => {
  it('mutlu yol: verifyOtp(recovery) → updateUser({ password })', async () => {
    verifyMock.mockImplementation(ok);
    updateMock.mockImplementation(ok);
    await expect(
      verifyPasswordResetOtp({ email: 'a@b.com', token: '123456', newPassword: 'abc12345' })
    ).resolves.toEqual({ success: true });
    expect(verifyMock).toHaveBeenCalledWith({ email: 'a@b.com', token: '123456', type: 'recovery' });
    expect(updateMock).toHaveBeenCalledWith({ password: 'abc12345' });
  });

  it('yanlış/süresi dolmuş kod → otpExpiredOrInvalid, updateUser çağrılmaz', async () => {
    verifyMock.mockImplementation(
      () =>
        Promise.resolve({
          data: {},
          error: { status: 403, code: 'otp_expired', message: 'Token has expired or is invalid' },
        }) as never
    );
    await expect(
      verifyPasswordResetOtp({ email: 'a@b.com', token: '000000', newPassword: 'abc12345' })
    ).resolves.toEqual({ success: false, errorKey: 'errors.auth.otpExpiredOrInvalid' });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('updateUser hata verince tekrar denemede aynı kod yeniden doğrulanmaz', async () => {
    verifyMock.mockImplementation(ok);
    updateMock.mockImplementationOnce(
      () =>
        Promise.resolve({
          data: {},
          error: { status: 422, code: 'weak_password', message: 'Password should be stronger' },
        }) as never
    );
    const first = await verifyPasswordResetOtp({
      email: 'a@b.com',
      token: '654321',
      newPassword: 'weak1234',
    });
    expect(first).toEqual({ success: false, errorKey: 'errors.auth.weakPassword' });
    expect(verifyMock).toHaveBeenCalledTimes(1);

    // Recovery session açık (verifyOtp oturum açtı) → retry yalnızca updateUser.
    getSessionMock.mockImplementation(sessionFor('A@B.com'));
    updateMock.mockImplementation(ok);
    const second = await verifyPasswordResetOtp({
      email: 'a@b.com',
      token: '654321',
      newPassword: 'Stronger123',
    });
    expect(second).toEqual({ success: true });
    expect(verifyMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenLastCalledWith({ password: 'Stronger123' });
  });

  it('farklı kod ya da oturum yoksa OTP yeniden doğrulanır (atlatılamaz)', async () => {
    verifyMock.mockImplementation(ok);
    updateMock.mockImplementationOnce(
      () => Promise.resolve({ data: {}, error: { status: 422, code: 'weak_password', message: 'weak password' } }) as never
    );
    await verifyPasswordResetOtp({ email: 'x@y.com', token: '111111', newPassword: 'p' });
    expect(verifyMock).toHaveBeenCalledTimes(1);

    // Oturum düşmüş → yeniden verifyOtp
    getSessionMock.mockImplementation(sessionFor(null));
    updateMock.mockImplementation(ok);
    await verifyPasswordResetOtp({ email: 'x@y.com', token: '111111', newPassword: 'Good12345' });
    expect(verifyMock).toHaveBeenCalledTimes(2);

    // Farklı kod → yeniden verifyOtp
    getSessionMock.mockImplementation(sessionFor('x@y.com'));
    await verifyPasswordResetOtp({ email: 'x@y.com', token: '222222', newPassword: 'Good12345' });
    expect(verifyMock).toHaveBeenCalledTimes(3);
  });

  it('yeni şifre eskisiyle aynı (same_password) → samePassword (weakPassword değil)', async () => {
    verifyMock.mockImplementation(ok);
    updateMock.mockImplementation(
      () =>
        Promise.resolve({
          data: {},
          error: {
            status: 422,
            code: 'same_password',
            message: 'New password should be different from the old password.',
          },
        }) as never
    );
    await expect(
      verifyPasswordResetOtp({ email: 'e@f.com', token: '444444', newPassword: 'Same12345' })
    ).resolves.toEqual({ success: false, errorKey: 'errors.auth.samePassword' });
  });

  it('şifre güncellendi ama mark_my_password_created hata verdi → yine başarı (şifre değişti)', async () => {
    verifyMock.mockImplementation(ok);
    updateMock.mockImplementation(ok);
    rpcMock.mockImplementation(
      () => Promise.resolve({ data: null, error: { message: 'function not found' } }) as never
    );
    await expect(
      verifyPasswordResetOtp({ email: 'c@d.com', token: '333333', newPassword: 'Good12345' })
    ).resolves.toEqual({ success: true });
  });
});
