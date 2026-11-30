import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

const SCROLL_PIXELS_PER_FRAME = 6;

/** Mientras se mantiene presionada, desplaza la lista de pestañas en su dirección. */
function HoldScrollArrow({ direction, scrollerRef }: { direction: -1 | 1; scrollerRef: React.RefObject<HTMLDivElement | null> }) {
  const animationFrameRef = useRef(0);
  const stop = () => cancelAnimationFrame(animationFrameRef.current);
  useEffect(() => stop, []);

  const start = () => {
    const step = () => {
      scrollerRef.current?.scrollBy({ left: direction * SCROLL_PIXELS_PER_FRAME });
      animationFrameRef.current = requestAnimationFrame(step);
    };
    stop();
    step();
  };

  const Icon = direction === -1 ? ChevronLeft : ChevronRight;
  return <button type="button" aria-label={direction === -1 ? "Ver pestañas anteriores" : "Ver pestañas siguientes"}
    onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
    className={clsx("absolute top-1/2 grid size-7 -translate-y-1/2 touch-none place-items-center rounded-full bg-base/70 text-fg shadow-[0_0_10px_4px_var(--c-base)] backdrop-blur-sm", direction === -1 ? "left-0" : "right-0")}>
    <Icon size={18} />
  </button>;
}

/** Lista de pestañas con scroll horizontal; muestra `<` y `>` cuando hay más pestañas fuera de vista. */
export function ScrollableTabs({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [hasMoreBefore, setHasMoreBefore] = useState(false);
  const [hasMoreAfter, setHasMoreAfter] = useState(false);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => {
      setHasMoreBefore(scroller.scrollLeft > 1);
      setHasMoreAfter(scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(scroller);
    return () => { scroller.removeEventListener("scroll", update); observer?.disconnect(); };
  }, []);

  return <div className={clsx("relative border-b-2 border-line", className)}>
    <div ref={scrollerRef} role="tablist" aria-label={label} className="scrollbar-hidden -mb-0.5 flex gap-2 overflow-x-auto">{children}</div>
    {hasMoreBefore && <HoldScrollArrow direction={-1} scrollerRef={scrollerRef} />}
    {hasMoreAfter && <HoldScrollArrow direction={1} scrollerRef={scrollerRef} />}
  </div>;
}
