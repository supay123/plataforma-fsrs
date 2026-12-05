import { useEffect, useState } from "react";

/** Hora actual que se actualiza cada segundo (o cada `intervalMilliseconds`) para cuentas regresivas. */
export function useNow(intervalMilliseconds = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMilliseconds);
    return () => window.clearInterval(timer);
  }, [intervalMilliseconds]);
  return now;
}

/** Segundos que faltan para una fecha ISO (0 si ya pasó). */
export function secondsUntil(isoDate: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(isoDate) - now) / 1000));
}
