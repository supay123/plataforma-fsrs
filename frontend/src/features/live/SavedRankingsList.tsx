import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { Alert, Card, EmptyState } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { formatDate } from "../../lib/dates";
import { deleteSavedRanking, listSavedRankings, type SavedRanking } from "./api";
import { savedRankingsQueryKey } from "./room-queries";

/** Resultados finales de las salas anteriores del anfitrión; elige uno para volver a verlo. */
export function SavedRankingsList({ onOpen }: { onOpen: (rankingId: string) => void }) {
  const rankings = useQuery({ queryKey: savedRankingsQueryKey, queryFn: listSavedRankings });
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: (rankingId: string) => deleteSavedRanking(rankingId),
    onSuccess: () => client.invalidateQueries({ queryKey: savedRankingsQueryKey }),
    onError: (error) => toast.error(error.message),
  });
  const confirmDelete = (ranking: SavedRanking) => modal.delete({
    title: "Eliminar resultado",
    body: `¿Seguro que quieres eliminar el resultado de «${ranking.topic_name}»? Esta acción no se puede deshacer.`,
    onConfirm: () => remove.mutateAsync(ranking.id),
  });

  if (rankings.isLoading) return <div role="status" aria-busy="true" aria-label="Cargando resultados anteriores" className="grid gap-3"><Skeleton height={64} rounded="2xl" /><Skeleton height={64} rounded="2xl" /></div>;
  if (rankings.error) return <Alert tone="error">{rankings.error.message}</Alert>;
  if (!rankings.data?.length) return <Card><EmptyState mascot>Aún no tienes resultados guardados.</EmptyState></Card>;

  return <section aria-label="Resultados anteriores">
    <ul className="grid gap-3">{rankings.data.map((ranking) => <li key={ranking.id} className="flex items-stretch gap-2 rounded-2xl border-2 border-line bg-blocks text-on-blocks shadow-[0_3px_0_var(--c-line)] transition focus-within:border-primary hover:border-primary">
      <button type="button" onClick={() => onOpen(ranking.id)}
        className="min-w-0 flex-1 rounded-2xl p-4 text-left focus-visible:outline-none">
        <span className="block truncate font-semibold">{ranking.topic_name}</span>
        <span className="mt-1 block text-sm text-fg-muted">{formatDate(ranking.created_at)} · {ranking.player_count} {ranking.player_count === 1 ? "estudiante" : "estudiantes"} · {ranking.question_count} {ranking.question_count === 1 ? "pregunta" : "preguntas"}</span>
      </button>
      <button type="button" aria-label={`Eliminar resultado de ${ranking.topic_name}`} onClick={() => confirmDelete(ranking)}
        className="my-auto mr-3 grid h-10 w-10 shrink-0 place-items-center rounded-xl text-fg-muted transition hover:bg-sunken hover:text-danger focus-visible:text-danger focus-visible:outline-none">
        <Trash2 aria-hidden="true" className="h-5 w-5" />
      </button>
    </li>)}</ul>
  </section>;
}

