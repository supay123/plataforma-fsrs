import type { ResultRankingRow } from "./api";
import { AnimatedNumber } from "./AnimatedNumber";
import { GuestTag } from "./GuestTag";
import { placesClimbed } from "./quiz-model";

/** El ranking tras una pregunta: todos los estudiantes en una línea cada uno, con su posición,
   nombre y puntos animados. Quien subió de puesto muestra cuántos puestos escaló. */
export function HostRankingView({ ranking, previousRanking }: { ranking: ResultRankingRow[]; previousRanking?: ResultRankingRow[] | null }) {
  if (ranking.length === 0) return <p className="text-center text-fg-muted">Todavía no hay puntos.</p>;

  const previousByPosition = previousRanking ? Object.fromEntries(previousRanking.map((row) => [row.position, row])) : {};

  return <ol aria-label="Ranking" className="grid gap-3" start={1}>
    {ranking.map((row) => {
      const previous = previousByPosition[row.position];
      const climbed = placesClimbed({ position: row.position, previous_position: row.previous_position });
      return (
        <li key={row.position} className="flex items-center gap-3 rounded-2xl border-2 border-line bg-blocks px-4 py-3 text-on-blocks">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-line-strong text-sm font-bold">{row.position}</span>
          <div className="flex min-w-0 flex-1 items-center gap-2"><span className="truncate">{row.display_name}</span>{row.is_guest && <GuestTag />}</div>
          {climbed > 0 && <span className="animate-rank-up text-sm font-semibold text-success-text">▲ {climbed}<span className="sr-only"> {climbed === 1 ? "puesto" : "puestos"} más arriba</span></span>}
          <AnimatedNumber value={row.points} previousValue={previous?.points} />
          <span className="sr-only">puntos</span>
        </li>
      );
    })}
  </ol>;
}
