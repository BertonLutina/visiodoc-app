import { useEffect, useState } from 'react';
import { fetchOtpDeliveryInfo, type OtpDeliveryInfo } from '@/services/otpDelivery';

/** Canal et durée du code, lus côté serveur ; `null` tant que la lecture n'a pas abouti ou en cas d'échec. */
export function useOtpDeliveryInfo(): OtpDeliveryInfo | null {
  const [info, setInfo] = useState<OtpDeliveryInfo | null>(null);
  useEffect(() => {
    let cancelled = false;
    void fetchOtpDeliveryInfo().then((i) => {
      if (!cancelled) setInfo(i);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return info;
}
