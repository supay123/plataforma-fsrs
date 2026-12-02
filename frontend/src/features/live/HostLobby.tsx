import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, Badge, Button, Card } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { whatsappUrl } from "../../config/business";
import { normalizeError } from "../../lib/api/errors";
import { closeRoom, startRoom, type RoomSummary } from "./api";
import { connectedCount, insideCount, lobbyLimit } from "./lobby-model";
import { refreshHostRoom } from "./room-queries";
import { useHostRoom } from "./use-host-room";

const timerLabel = (room: RoomSummary) => (room.timer_seconds ? `${room.timer_seconds} s por pregunta` : "sin límite de tiempo");

/** Sala abierta antes de empezar: el código, quién se conectó y el botón para empezar. */
export function HostLobby({ room, hostId }: { room: RoomSummary; hostId: string }) {
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const { state, lobby, status } = useHostRoom(room.id, hostId);
  const inside = insideCount(lobby);
  const connected = connectedCount(lobby);
  const limit = lobbyLimit(inside, room);
  const refresh = () => refreshHostRoom(client, room.id);
  const start = useMutation({
    mutationFn: () => startRoom(room.id),
    onSuccess: refresh,
    onError: async (error) => toast.error((await normalizeError(error)).message),
  });
  const cancel = useMutation({
    mutationFn: () => closeRoom(room.id),
    onSuccess: refresh,
    onError: async (error) => toast.error((await normalizeError(error)).message),
  });
  const students = Object.entries(lobby.players).sort(([, a], [, b]) => a.displayName.localeCompare(b.displayName, "es"));
  const supportMessage = `Hola, tengo un problema con mi sala: tengo ${inside} estudiantes (el máximo es ${room.max_students}) y la aplicación no me deja empezar.`;

  if (state.isLoading) return <div role="status" aria-busy="true" aria-label="Cargando la sala" className="grid gap-6"><Skeleton height={120} rounded="2xl" /><div className="grid gap-6 md:grid-cols-[16rem_minmax(0,1fr)]"><Skeleton height={180} rounded="2xl" /><Skeleton height={180} rounded="2xl" /></div></div>;

  return <div className="grid gap-6">
    <Card>
      <p className="text-sm font-semibold text-fg-muted">Código de la sala</p>
      <p className="type-display mt-1 text-5xl tracking-widest" aria-label={`Código ${room.code.split("").join(" ")}`}>{room.code}</p>
      <p className="mt-2 text-sm text-fg-muted">{room.topic_name} · {room.question_count} {room.question_count === 1 ? "pregunta" : "preguntas"} · {timerLabel(room)}</p>
    </Card>

    {limit === "lag_warning" && <Alert tone="warning">Con más de {room.lag_warning_students} estudiantes en la sala es muy probable que haya retrasos en las respuestas. Puedes ignorar este aviso y empezar.</Alert>}
    {limit === "too_many" && <Alert tone="error">
      <p>No puedes empezar: hay {inside} estudiantes en la sala y el máximo es {room.max_students}. Comunícate con el responsable para solucionarlo.</p>
      <Button type="button" variant="secondary" className="mt-3" onClick={() => window.open(whatsappUrl(supportMessage), "_blank", "noopener,noreferrer")}>Escribir por WhatsApp</Button>
    </Alert>}

    <div className="grid gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
      <Card>
        <p className="text-sm font-semibold text-fg-muted">Conectados</p>
        <p className="type-display mt-1 text-5xl" aria-label={`${connected} conectados`}>{connected}</p>
        {inside !== connected && <p className="mt-1 text-sm text-fg-muted">{inside} dentro de la sala</p>}
        {status !== "connected" && <div className="mt-3"><Badge tone="warning">Reconectando…</Badge></div>}
      </Card>
      <Card>
        <h2 className="type-heading text-lg">Estudiantes</h2>
        {students.length === 0
          ? <p className="mt-3 text-sm text-fg-muted">Esperando a que los estudiantes entren con el código.</p>
          : <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{students.map(([id, student]) => <li key={id} className="flex min-w-0 items-center gap-2 text-sm">
            <span aria-hidden className={student.online ? "h-2.5 w-2.5 shrink-0 rounded-full bg-success" : "h-2.5 w-2.5 shrink-0 rounded-full bg-line-strong"} />
            <span className={student.online ? "truncate" : "truncate text-fg-muted"}>{student.displayName}</span>
            {!student.online && <span className="sr-only">sin conexión</span>}
          </li>)}</ul>}
        <ul aria-live="polite" aria-label="Actividad reciente" className="mt-4 grid gap-1 border-t-2 border-line pt-3 text-sm text-fg-muted">
          {lobby.feed.map((entry) => <li key={entry.id}>{entry.text}</li>)}
        </ul>
      </Card>
    </div>

    <div className="flex flex-wrap justify-end gap-3">
      <Button type="button" variant="ghost" disabled={cancel.isPending || start.isPending} onClick={() => modal.warning({
        title: "Cancelar la sala",
        body: <p>La sala se cerrará y los estudiantes que ya entraron saldrán de ella.</p>,
        confirmLabel: "Cancelar sala",
        onConfirm: () => cancel.mutateAsync(),
      })}>Cancelar sala</Button>
      <Button type="button" disabled={limit === "too_many" || inside === 0 || start.isPending} onClick={() => start.mutate()}>{start.isPending ? "Empezando…" : "Empezar cuestionario"}</Button>
    </div>
  </div>;
}
