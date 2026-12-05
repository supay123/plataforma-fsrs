import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Button } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { ModalForm } from "../../components/ui/modal-form";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { AppError, normalizeError } from "../../lib/api/errors";
import { leaveRoom, submitAnswer, type AnswerOption, type RoomSummary } from "./api";
import { questionEndsAt, questionStartsAt } from "./quiz-model";
import { currentRoomQueryKey } from "./room-queries";
import { leaveGuardActive, showHostAway, studentView } from "./student-room-model";
import { StudentQuestionView } from "./StudentQuestionView";
import { StudentAnsweredView, StudentClosedView, StudentFinalView, StudentRemovedView, StudentResultView, StudentWaitingView } from "./StudentRoomViews";
import { STUDENT_LEAVE_WARNING, useRoomLeaveGuard } from "./use-room-leave-guard";
import { useStudentRoom } from "./use-student-room";

/** La sala desde el punto de vista del estudiante: espera, pregunta, resultado y puesto final. */
export function StudentRoom({ room, userId, onLeft }: { room: RoomSummary; userId: string; onLeft: () => void }) {
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const { model, dispatch, error } = useStudentRoom(room.id, userId);
  const view = studentView(model);
  useRoomLeaveGuard(leaveGuardActive(model), STUDENT_LEAVE_WARNING);

  const leave = useMutation({
    mutationFn: () => leaveRoom(room.id),
    onSuccess: () => { void client.invalidateQueries({ queryKey: currentRoomQueryKey }); onLeft(); },
    onError: async (failure) => toast.error((await normalizeError(failure)).message),
  });
  const confirmLeave = () => modal.warning({
    title: "Salir de la sala",
    body: <p>Saldrás de la sala. Si ya empezó la prueba, no podrás volver a entrar.</p>,
    confirmLabel: "Salir de la sala",
    onConfirm: () => leave.mutateAsync(),
  });

  const answer = async (option: AnswerOption) => {
    dispatch({ type: "answered", option });
    try {
      await submitAnswer(room.id, model.position, option);
    } catch (failure) {
      const { code, message } = await normalizeError(failure);
      // Si la pregunta ya cerró o ya estaba respondida, no hay nada que reintentar: se espera el resultado.
      if (code === "question_closed" || code === "already_answered") return;
      dispatch({ type: "answer_failed" });
      toast.error(message);
    }
  };

  if (error && !model.loaded) {
    const gone = error instanceof AppError && (error.code === "room_not_found" || error.code === "not_in_room");
    return <div className="grid justify-items-start gap-4">
      <Alert tone="error">{gone ? "La sala ya no está disponible." : error.message}</Alert>
      <Button type="button" onClick={onLeft}>Salir</Button>
    </div>;
  }

  const endsAt = model.serverNow && model.startedAt ? questionEndsAt({ timer_seconds: model.timerSeconds, question_started_at: model.startedAt }, model.serverNow, model.clockReceivedAt) : null;
  const startsAt = model.serverNow ? questionStartsAt(model.startedAt, model.serverNow, model.clockReceivedAt) : null;
  const content = (() => {
    switch (view) {
      case "loading": return <div role="status" aria-busy="true" aria-label="Cargando la sala" className="grid gap-6"><Skeleton height={120} rounded="2xl" /><Skeleton height={200} rounded="2xl" /></div>;
      case "lobby": return <StudentWaitingView mood="happy" onLeave={confirmLeave} leaving={leave.isPending}>¡Estás dentro! Espera a que el dueño de la sala le dé a empezar.</StudentWaitingView>;
      case "question": return model.question && <StudentQuestionView key={model.position} question={model.question} questionCount={model.questionCount} timerSeconds={model.timerSeconds} startsAt={startsAt} endsAt={endsAt} onAnswer={(option) => void answer(option)} />;
      case "waiting": return <StudentAnsweredView option={model.myAnswer} position={model.position} onLeave={confirmLeave} leaving={leave.isPending} />;
      case "result": return model.result && <StudentResultView result={model.result} position={model.position} />;
      case "calculating": return <StudentWaitingView mood="thinking" event="loading" eventKey={model.position} onLeave={confirmLeave} leaving={leave.isPending}>Calculando los resultados finales…</StudentWaitingView>;
      case "final": return model.final && <StudentFinalView final={model.final} onLeave={() => leave.mutate()} leaving={leave.isPending} />;
      case "removed": return <StudentRemovedView onLeave={() => { void client.invalidateQueries({ queryKey: currentRoomQueryKey }); onLeft(); }} />;
      case "closed": return <StudentClosedView onLeave={() => leave.mutate()} leaving={leave.isPending} />;
    }
  })();

  return <>
    {content}
    {showHostAway(model) && <ModalForm title="La sala se cerró inesperadamente" confirmLabel="Salir de la sala" pendingLabel="Saliendo…" pending={leave.isPending} dismissible={false} onSubmit={() => leave.mutate()}>
      <p className="text-sm text-fg-muted">El anfitrión perdió la conexión. Si vuelve, la sala continuará y podrás seguir; mientras tanto puedes esperar o salir.</p>
    </ModalForm>}
  </>;
}

