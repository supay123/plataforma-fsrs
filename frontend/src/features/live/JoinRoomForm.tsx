import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button, Card, Field, Input } from "../../components/ui";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { joinRoom, type RoomSummary } from "./api";
import { formatCodeInput, isCompleteCode } from "./live-code";

// Qué se le dice al estudiante según por qué no pudo entrar.
const JOIN_PROBLEMS: Record<string, { title: string; body: string }> = {
  room_not_found: { title: "Código no encontrado", body: "El código no existe o está mal escrito. Revísalo e inténtalo de nuevo." },
  room_started: { title: "No puedes entrar", body: "La sala ya empezó y ya no es posible ingresar a ella." },
  not_in_group: { title: "No puedes entrar", body: "Esta sala es de otro grupo. Solo entran los estudiantes del grupo del anfitrión." },
  already_in_other_room: { title: "Ya estás en otra sala", body: "Primero sal de la otra sala para poder entrar a esta." },
};

/** El campo para escribir el código de la sala (3 letras o dígitos, un guion y 4 más) y el botón para conectarse. */
export function JoinRoomForm({ onJoined, onAlreadyInRoom }: { onJoined: (room: RoomSummary) => void; onAlreadyInRoom: () => void }) {
  const modal = useModal();
  const toast = useToast();
  const [code, setCode] = useState("");
  const join = useMutation({
    mutationFn: () => joinRoom(code),
    onSuccess: ({ room }) => onJoined(room),
    onError: async (error) => {
      const { code: errorCode, message } = await normalizeError(error);
      const problem = JOIN_PROBLEMS[errorCode];
      if (!problem) return toast.error(message);
      modal.info({ title: problem.title, body: <p>{problem.body}</p> });
      if (errorCode === "already_in_other_room") onAlreadyInRoom();
    },
  });
  const submit = (event: FormEvent) => { event.preventDefault(); if (isCompleteCode(code) && !join.isPending) join.mutate(); };

  return <div className="mx-auto grid max-w-md gap-6 py-10">
    <Card>
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Field label="Ingresa el código que se te proporciona" hint="Son 3 letras o números, un guion y 4 más. Por ejemplo, AS3-KJ34.">
          <Input value={code} onChange={(event) => setCode(formatCodeInput(event.target.value))} placeholder="AAA-1234" inputMode="text" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={8}
            className="type-display text-center text-3xl tracking-widest" />
        </Field>
        <Button disabled={!isCompleteCode(code) || join.isPending}>{join.isPending ? "Conectando…" : "Conectar"}</Button>
      </form>
    </Card>
  </div>;
}
