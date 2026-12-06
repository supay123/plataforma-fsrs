import { useEffect, useRef, useState } from "react";

/** Anim un número hacia un nuevo valor cuando cambia (por ejemplo, el puntaje de un estudiante
   al subir de puesto). Cuenta hacia arriba o abajo desde el valor anterior hasta el actual. */
export function AnimatedNumber({ value, previousValue, duration = 700 }: { value: number; previousValue?: number; duration?: number }) {
  const [displayed, setDisplayed] = useState(value);
  const animationRef = useRef<{ start: number; end: number; startTime: number } | null>(null);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    const start = previousValue !== undefined ? previousValue : value;
    if (start === value) {
      setDisplayed(value);
      animationRef.current = null;
      return;
    }
    const startTime = Date.now();
    animationRef.current = { start, end: value, startTime };
    const tick = () => {
      if (!animationRef.current) return;
      const elapsed = Date.now() - animationRef.current.startTime;
      const t = Math.min(1, elapsed / duration);
      // ease-out cubico para que el conteo se acelere al principio y frene al llegar.
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(animationRef.current.start + (animationRef.current.end - animationRef.current.start) * eased);
      setDisplayed(current);
      if (t < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        animationRef.current = null;
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [value, previousValue, duration]);

  return <span className="type-display text-lg">{displayed}</span>;
}
