import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Button } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { closeQuestion, closeRoom, nextQuestion, type RoomSummary } from "./api";
import { HostFinishedView } from "./HostFinishedView";
import { HostQuestionView } from "./HostQuestionView";
import { HostResultsView } from "./HostResultsView";
import { questionEndsAt } from "./quiz-model";
import { refreshHostRoom } from "./room-queries";
import { useHostRoom } from "./use-host-room";
import { useRoomLeaveGuard } from "./use-room-leave-guard";

// Si el servidor aún no da por terminado el timer (diferencia de milisegundos entre relojes), se reintenta.
const CLOSE_RETRY_MILLISECONDS = 700;
const CLOSE_MAX_RETRIES = 6;

/** Sala en marcha: la pregunta abierta, sus resultados y el final. */
export function HostQuiz({ room, hostId }: { room: RoomSummary; hostId: string }) {
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const { state, counts } = useHostRoom(room.id, hostId);
  const data = state.data;
  const status = data?.room.status ?? room.status;
  // Una vez avisados los estudiantes de su puesto final, salir ya no los deja esperando.
  const revealed = Boolean(data?.room.revealed_at);
  useRoomLeaveGuard(status !== "closed" && !(status === "finished" && revealed));

  const refresh = () => refreshHostRoom(client, room.id);
  const onError = async (error: unknown) => {
    const { code, message } = await normalizeError(error);
    if (code !== "timer_running") toast.error(message);
  };
  const close = useMutation({ mutationFn: () => closeQuestion(room.id), onSuccess: refresh, onError });
  const next = useMutation({ mutationFn: () => nextQuestion(room.id), onSuccess: refresh, onError });
  const shut = useMutation({ mutationFn: () => closeRoom(room.id), onSuccess: refresh, onError });

  // Con timer la pregunta se cierra sola al terminar el tiempo.
  const endsAt = data ? questionEndsAt(data.room, data.server_now, state.dataUpdatedAt) : null;
  const { mutate: closeNow } = close;
  useEffect(() => {
    if (endsAt === null || (status !== "question" && status !== "closing")) return;
    let cancelled = false;
    let timer = 0;
    let retries = 0;
    const attempt = () => {
      if (cancelled) return;
      closeNow(undefined, { onError: async (error) => {
        if ((await normalizeError(error)).code === "timer_running" && retries++ < CLOSE_MAX_RETRIES) timer = window.setTimeout(attempt, CLOSE_RETRY_MILLISECONDS);
      } });
    };
    timer = window.setTimeout(attempt, Math.max(0, endsAt - Date.now()));
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [endsAt, status, closeNow]);

  const confirmShut = () => modal.warning({
    title: "Cerrar la sala",
    body: <p>La sala se cerrará y los estudiantes saldrán de ella. Si la prueba todavía no terminó, el resultado no se guarda.</p>,
    confirmLabel: "Cerrar sala",
    onConfirm: () => shut.mutateAsync(),
  });

  if (!data || !data.question) return <div role="status" aria-busy="true" aria-label="Cargando la sala" className="grid gap-6"><Skeleton height={120} rounded="2xl" /><Skeleton height={260} rounded="2xl" /></div>;
  const { question } = data;

  if (status === "finished") return <HostFinishedView roomId={room.id} ranking={data.final_ranking ?? []} alreadyRevealed={revealed} closing={shut.isPending} onClose={() => shut.mutate()} onRevealed={refresh} />;

  const view = status === "results" && question.correct_option
    ? <HostResultsView room={data.room} question={question} correctOption={question.correct_option} explanation={question.explanation ?? null} counts={counts} ranking={data.ranking_top ?? []} advancing={next.isPending} onNext={() => next.mutate()} />
    : <HostQuestionView room={data.room} question={question} counts={counts} endsAt={endsAt} closing={close.isPending} closeFailed={close.isError} onFinish={() => close.mutate()} />;
  return <div className="grid gap-6">
    {view}
    <div className="flex justify-start"><Button type="button" variant="ghost" disabled={shut.isPending} onClick={confirmShut}>Cerrar sala</Button></div>
  </div>;
}
