import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Field, Input } from "../../components/ui";
import { ModalForm } from "../../components/ui/modal-form";
import { Skeleton } from "../../components/ui/skeleton";
import { closeRoom, createRoom, type LiveTopic } from "./api";
import { HOST_ROOM_PATH } from "./host-room-path";
import { currentRoomQuery, currentRoomQueryKey } from "./room-queries";
import { DEFAULT_TIMER_SECONDS, defaultQuestionCount, roomSetupBody, roomSetupErrors } from "./room-setup";

function RoomSetupSkeleton() {
  return <div role="status" aria-busy="true" aria-label="Cargando" className="grid gap-4">
    <div className="grid gap-2"><Skeleton height={16} width="9rem" /><Skeleton height={44} /><Skeleton height={12} width="70%" /></div>
    {[0, 1].map((item) => <div key={item} className="flex items-start gap-3">
      <Skeleton height={20} width={20} className="shrink-0" />
      <div className="grid flex-1 gap-2"><Skeleton height={16} width="55%" /><Skeleton height={14} width="90%" /></div>
    </div>)}
  </div>;
}

/** Cuántas preguntas tiene la sala y si cada una tiene límite de tiempo; al crearla, la sala se abre en otra pestaña. */
export function RoomSetupModal({ topic, onCancel }: { topic: LiveTopic; onCancel: () => void }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  // La pestaña se abre al hacer clic, antes de esperar al servidor: el navegador bloquea las que se abren después.
  const roomTab = useRef<Window | null>(null);
  const [draft, setDraft] = useState({ questionCount: String(defaultQuestionCount(topic.question_count)), timerEnabled: false, timerSeconds: String(DEFAULT_TIMER_SECONDS), allowGuests: true });
  const [submitted, setSubmitted] = useState(false);
  const currentRoom = useQuery(currentRoomQuery);
  // Hasta que responde el servidor, lo recordado podría ser una sala ya cerrada.
  const checkingRoom = !currentRoom.isFetchedAfterMount;
  const previousRoom = checkingRoom || currentRoom.isError ? null : currentRoom.data;
  const errors = roomSetupErrors(draft, topic.question_count);
  const create = useMutation({
    mutationFn: async () => {
      if (previousRoom) await closeRoom(previousRoom.id);
      return createRoom(roomSetupBody(topic.topic_id, draft));
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: currentRoomQueryKey });
      if (roomTab.current) roomTab.current.location.href = HOST_ROOM_PATH;
      else navigate(HOST_ROOM_PATH);
      onCancel?.();
    },
    onError: () => roomTab.current?.close(),
  });

  return <ModalForm title={`Crear sala: ${topic.topic_name}`} confirmLabel="Crear sala" pendingLabel="Creando…" pending={create.isPending} confirmDisabled={checkingRoom} onCancel={onCancel}
    error={create.error?.message}
    onSubmit={() => { setSubmitted(true); if (Object.keys(errors).length > 0) return; roomTab.current = window.open("about:blank", "_blank"); create.mutate(); }}>
    {checkingRoom ? <RoomSetupSkeleton /> : <div className="grid gap-4">
      {previousRoom && <Alert tone="warning">Ya tienes una sala abierta ({previousRoom.topic_name}, código {previousRoom.code}). Si creas esta, la anterior se cerrará y sus estudiantes saldrán de ella.</Alert>}
      <Field label="Número de preguntas" hint={`El tema tiene ${topic.question_count}. Se sortean al abrir la sala.`} error={submitted ? errors.questionCount : undefined}>
        <Input type="number" inputMode="numeric" value={draft.questionCount} onChange={(event) => setDraft({ ...draft, questionCount: event.target.value })} />
      </Field>
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-primary" checked={draft.allowGuests} onChange={(event) => setDraft({ ...draft, allowGuests: event.target.checked })} />
        <span><span className="block font-semibold">Admitir personas externas</span><span className="text-sm text-fg-muted">Quien no tiene cuenta puede entrar con el código y su nombre.</span></span>
      </label>
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-primary" checked={draft.timerEnabled} onChange={(event) => setDraft({ ...draft, timerEnabled: event.target.checked })} />
        <span><span className="block font-semibold">Límite de tiempo por pregunta</span><span className="text-sm text-fg-muted">Sin límite, cada pregunta se cierra cuando tú lo decides.</span></span>
      </label>
      {draft.timerEnabled && <Field label="Segundos por pregunta" error={submitted ? errors.timerSeconds : undefined}>
        <Input type="number" inputMode="numeric" value={draft.timerSeconds} onChange={(event) => setDraft({ ...draft, timerSeconds: event.target.value })} />
      </Field>}
    </div>}
  </ModalForm>;
}
