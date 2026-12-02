import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Field, Input } from "../../components/ui";
import { ModalForm } from "../../components/ui/modal-form";
import { createRoom, type LiveTopic } from "./api";
import { currentRoomQueryKey } from "./room-queries";
import { DEFAULT_TIMER_SECONDS, defaultQuestionCount, roomSetupBody, roomSetupErrors } from "./room-setup";

/** Cuántas preguntas tiene la sala y si cada una tiene límite de tiempo; al crearla, la sala queda abierta. */
export function RoomSetupModal({ topic, onCancel }: { topic: LiveTopic; onCancel: () => void }) {
  const client = useQueryClient();
  const [draft, setDraft] = useState({ questionCount: String(defaultQuestionCount(topic.question_count)), timerEnabled: false, timerSeconds: String(DEFAULT_TIMER_SECONDS) });
  const [submitted, setSubmitted] = useState(false);
  const errors = roomSetupErrors(draft, topic.question_count);
  const create = useMutation({
    mutationFn: () => createRoom(roomSetupBody(topic.topic_id, draft)),
    onSuccess: () => client.invalidateQueries({ queryKey: currentRoomQueryKey }),
  });

  return <ModalForm title={`Abrir sala: ${topic.topic_name}`} confirmLabel="Abrir sala" pendingLabel="Abriendo…" pending={create.isPending} onCancel={onCancel}
    error={create.error?.message}
    onSubmit={() => { setSubmitted(true); if (Object.keys(errors).length === 0) create.mutate(); }}>
    <div className="grid gap-4">
      <Field label="Número de preguntas" hint={`El tema tiene ${topic.question_count}. Se sortean al abrir la sala.`} error={submitted ? errors.questionCount : undefined}>
        <Input type="number" inputMode="numeric" value={draft.questionCount} onChange={(event) => setDraft({ ...draft, questionCount: event.target.value })} />
      </Field>
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-5 w-5 accent-primary" checked={draft.timerEnabled} onChange={(event) => setDraft({ ...draft, timerEnabled: event.target.checked })} />
        <span><span className="block font-semibold">Límite de tiempo por pregunta</span><span className="text-sm text-fg-muted">Sin límite, cada pregunta se cierra cuando tú lo decides.</span></span>
      </label>
      {draft.timerEnabled && <Field label="Segundos por pregunta" error={submitted ? errors.timerSeconds : undefined}>
        <Input type="number" inputMode="numeric" value={draft.timerSeconds} onChange={(event) => setDraft({ ...draft, timerSeconds: event.target.value })} />
      </Field>}
    </div>
  </ModalForm>;
}
