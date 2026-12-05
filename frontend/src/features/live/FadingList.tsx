import { useLayoutEffect, useRef, type ReactNode } from "react";

// A partir de este punto de la pantalla (fracción del alto) los elementos empiezan a difuminarse; en el borde inferior quedan casi invisibles.
const FADE_START = 0.7;
const MINIMUM_OPACITY = 0.12;
const MAXIMUM_LIFT_PIXELS = 24;

/**
 * Lista ordenada cuyos elementos se difuminan mientras están en la parte baja de la pantalla y se aclaran
 * (subiendo un poco) cuando el scroll los acerca. Se actualiza directo en el DOM para no repintar al hacer scroll.
 */
export function FadingList({ children, label, start }: { children: ReactNode; label: string; start?: number }) {
  const list = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      for (const item of Array.from(list.current?.children ?? []) as HTMLElement[]) {
        const depth = (item.getBoundingClientRect().top / height - FADE_START) / (1 - FADE_START);
        const clarity = Math.min(1, Math.max(0, 1 - depth));
        item.style.opacity = String(MINIMUM_OPACITY + (1 - MINIMUM_OPACITY) * clarity);
        item.style.transform = `translateY(${(1 - clarity) * MAXIMUM_LIFT_PIXELS}px)`;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    // En captura: el que hace scroll es el contenedor de la sala, no la ventana.
    document.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
    };
  });

  return <ol ref={list} aria-label={label} start={start} className="grid gap-2">{children}</ol>;
}
