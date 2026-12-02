import { useQuery } from "@tanstack/react-query";
import { Alert } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { formatDate } from "../../lib/dates";
import { listSavedRankings } from "./api";
import { savedRankingsQueryKey } from "./room-queries";

/** Resultados finales de las salas anteriores del anfitrión; elige uno para volver a verlo. */
export function SavedRankingsList({ onOpen }: { onOpen: (rankingId: string) => void }) {
  const rankings = useQuery({ queryKey: savedRankingsQueryKey, queryFn: listSavedRankings });

  if (rankings.isLoading) return <div role="status" aria-busy="true" aria-label="Cargando resultados anteriores" className="grid gap-3"><Skeleton height={64} rounded="2xl" /><Skeleton height={64} rounded="2xl" /></div>;
  if (rankings.error) return <Alert tone="error">{rankings.error.message}</Alert>;
  if (!rankings.data?.length) return null;

  return <section aria-label="Resultados anteriores">
    <h2 className="type-heading text-lg">Resultados anteriores</h2>
    <ul className="mt-3 grid gap-3">{rankings.data.map((ranking) => <li key={ranking.id}>
      <button type="button" onClick={() => onOpen(ranking.id)}
        className="w-full min-w-0 rounded-2xl border-2 border-line bg-blocks p-4 text-left text-on-blocks shadow-[0_3px_0_var(--c-line)] transition hover:border-primary focus-visible:border-primary focus-visible:outline-none">
        <span className="block truncate font-semibold">{ranking.topic_name}</span>
        <span className="mt-1 block text-sm text-fg-muted">{formatDate(ranking.created_at)} · {ranking.player_count} {ranking.player_count === 1 ? "estudiante" : "estudiantes"} · {ranking.question_count} {ranking.question_count === 1 ? "pregunta" : "preguntas"}</span>
      </button>
    </li>)}</ul>
  </section>;
}

