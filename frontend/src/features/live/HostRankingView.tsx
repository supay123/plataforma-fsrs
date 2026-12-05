import type { ResultRankingRow } from "./api";
import { FadingList } from "./FadingList";
import { HostPodium } from "./HostPodium";
import { placesClimbed } from "./quiz-model";

const PODIUM_SIZE = 3;

/** El ranking tras una pregunta: el podio, el resto de estudiantes con su puntaje y quiénes subieron de puesto (animados). */
export function HostRankingView({ ranking }: { ranking: ResultRankingRow[] }) {
  const climbs = Object.fromEntries(ranking.slice(0, PODIUM_SIZE).map((row) => [row.position, placesClimbed(row)]));
  const rest = ranking.slice(PODIUM_SIZE);

  if (ranking.length === 0) return <p className="text-center text-fg-muted">Todavía no hay puntos.</p>;
  return <div className="grid gap-8">
    <HostPodium ranking={ranking.slice(0, PODIUM_SIZE)} animate={false} climbs={climbs} />
    {rest.length > 0 && <FadingList label="Resto del ranking" start={PODIUM_SIZE + 1}>
      {rest.map((row) => <li key={row.position} className="flex items-center gap-3 rounded-2xl border-2 border-line bg-blocks px-4 py-3 text-on-blocks">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border-2 border-line-strong text-sm font-bold">{row.position}</span>
        <span className="min-w-0 flex-1 truncate">{row.display_name}</span>
        {placesClimbed(row) > 0 && <span className="animate-rank-up text-sm font-semibold text-success-text">▲ {placesClimbed(row)}<span className="sr-only"> {placesClimbed(row) === 1 ? "puesto" : "puestos"} más arriba</span></span>}
        <span className="type-display text-lg">{row.points}</span>
        <span className="sr-only">puntos</span>
      </li>)}
    </FadingList>}
  </div>;
}
