import { useCallback, useEffect, useState } from 'react';

/**
 * OTP "tekrar gönder" bekleme süresi. Supabase aynı e-postaya ~60 sn içinde ikinci kodu
 * reddeder ("For security purposes, you can only request this after N seconds") → buton
 * bu süre boyunca kapalı tutulur ve geri sayım gösterilir.
 *
 * Ekrana girerken başlar: OTP ekranlarına yalnızca kod gönderildikten SONRA gelinir.
 */
export function useResendCooldown(seconds = 60): { remaining: number; start: () => void } {
  const [remaining, setRemaining] = useState(seconds);

  const start = useCallback(() => setRemaining(seconds), [seconds]);

  const active = remaining > 0;
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setRemaining((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [active]);

  return { remaining, start };
}
