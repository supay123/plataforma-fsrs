import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import type { RankingRow } from "./api";
import { GuestTag } from "./GuestTag";
import { podiumPlaces, restOfRanking, revealOrder, revealSchedule, type PodiumPosition } from "./podium-model";

const PLACE_LABEL: Record<PodiumPosition, string> = { 1: "Primer lugar", 2: "Segundo lugar", 3: "Tercer lugar" };
// Altura de cada escalón y su estilo: el primero lleva el dorado de acento.
const STEP_HEIGHT: Record<PodiumPosition, string> = { 1: "9rem", 2: "7rem", 3: "5.5rem" };
const STEP_STYLE: Record<PodiumPosition, string> = {
  1: "border-secondary bg-secondary-soft text-secondary-text",
  2: "border-line-strong bg-sunken text-fg",
  3: "border-line-strong bg-sunken text-fg-muted",
};
// En pantalla el segundo va a la izquierda, el primero al centro y el tercero a la derecha.
const DISPLAY_ORDER: PodiumPosition[] = [2, 1, 3];

interface Props {
  ranking: RankingRow[];
  /** Cuántos puestos subió quien ocupa cada lugar del podio en la última pregunta (solo los que subieron). */
  climbs?: Record<number, number>;
  /** Con `true` se revela del 3.º al 1.º con pausas; con `false` se muestra todo de una vez. */
  animate: boolean;
  /** Se llama una vez al terminar la animación (no se llama sin animación). */
  onDone?: () => void;
}

/** Podio de los tres primeros y, debajo, el resto del ranking en orden descendente. */
export function HostPodium({ ranking, animate, climbs, onDone }: Props) {
  const places = podiumPlaces(ranking);
  const order = revealOrder(places);
  const rest = restOfRanking(ranking);
  const [revealedCount, setRevealedCount] = useState(animate ? 0 : order.length);
  const [showRest, setShowRest] = useState(!animate);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; });

  useEffect(() => {
    if (!animate) return;
    const schedule = revealSchedule(order.length);
    const timers = [
      ...schedule.placeAt.map((at, index) => window.setTimeout(() => setRevealedCount(index + 1), at)),
      window.setTimeout(() => setShowRest(true), schedule.restAt),
      window.setTimeout(() => onDoneRef.current?.(), schedule.doneAt),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [animate, order.length]);

  const isShown = (position: PodiumPosition) => order.findIndex((place) => place.position === position) < revealedCount;
  const latest = revealedCount > 0 ? order[revealedCount - 1] : undefined;

  return <div>
    <p className="sr-only" aria-live="polite">{latest ? `${PLACE_LABEL[latest.position]}: ${latest.row.display_name}, ${latest.row.points} puntos.` : ""}</p>
    <ol aria-label="Podio" className="flex items-end justify-center gap-3 sm:gap-6">
      {DISPLAY_ORDER.map((position) => {
        const place = places.find((item) => item.position === position);
        if (!place) return null;
        const shown = isShown(position);
        return <li key={position} className="flex min-w-0 max-w-56 flex-1 flex-col items-center justify-end" data-place={position} data-shown={shown}>
          <div className="min-h-16 w-full text-center">
            {shown && <div className={climbs?.[position] ? "animate-rank-up" : "animate-podium-name"}>
              <p className="truncate font-semibold">{place.row.display_name}</p>
              {place.row.is_guest && <GuestTag />}
              <p className="type-display text-2xl">{place.row.points}<span className="sr-only"> puntos</span></p>
              {climbs?.[position] ? <p className="text-sm font-semibold text-success-text">▲ {climbs[position]}<span className="sr-only"> {climbs[position] === 1 ? "puesto" : "puestos"} más arriba</span></p> : null}
            </div>}
          </div>
          <div aria-hidden className={clsx("mt-2 grid w-full origin-bottom place-items-center rounded-t-2xl border-2 type-display text-4xl", STEP_STYLE[position], shown ? "animate-podium-rise" : "opacity-0")} style={{ height: STEP_HEIGHT[position] }}>{position}</div>
        </li>;
      })}
    </ol>
    {showRest && rest.length > 0 && <ol aria-label="Resto del ranking" className="mt-8 grid animate-podium-name gap-2" start={4}>
      {rest.map((row) => <li key={row.position} className="flex items-center gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border-2 border-line-strong text-sm font-bold">{row.position}</span>
        <div className="flex min-w-0 flex-1 items-center gap-2"><span className="truncate">{row.display_name}</span>{row.is_guest && <GuestTag />}</div>
        <span className="type-display text-lg">{row.points}</span>
        <span className="sr-only">puntos</span>
      </li>)}
    </ol>}
  </div>;
}
