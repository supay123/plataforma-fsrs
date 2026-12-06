import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import { Alert, Button } from "../../components/ui";
import { Skeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { whatsappUrl } from "../../config/business";
import { normalizeError } from "../../lib/api/errors";
import { copyText } from "../../lib/clipboard";
import { closeRoom, removePlayer, startRoom, type RoomSummary } from "./api";
import { connectedCount, insideCount, lobbyLimit } from "./lobby-model";
import { HostLoadingScreen } from "./HostLoadingScreen";
import { HostRoomShell } from "./HostRoomShell";
import { currentRoomQueryKey, refreshHostRoom, roomStateQueryKey } from "./room-queries";
import { useHostRoom } from "./use-host-room";

// La barra de carga siempre llega hasta aquí al pulsar «Empezar»; el resto lo llenan las respuestas del servidor.
const START_BASE_PROGRESS = 50;
const START_REQUEST_COUNT = 3;
// Sin esto la pantalla de carga parpadearía y no se alcanzaría a ver.
const START_MINIMUM_MILLISECONDS = 600;

const timerLabel = (room: RoomSummary) => (room.timer_seconds ? `${room.timer_seconds} s por pregunta` : "sin límite de tiempo");

/** Sala abierta antes de empezar, a pantalla completa: el código arriba, los estudiantes que entraron y el botón para empezar. */
export function HostLobby({ room, hostId }: { room: RoomSummary; hostId: string }) {
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const { state, lobby, status } = useHostRoom(room.id, hostId);
  const inside = insideCount(lobby);
  const connected = connectedCount(lobby);
  const limit = lobbyLimit(inside, room);
  const refresh = () => refreshHostRoom(client, room.id);
  const [startProgress, setStartProgress] = useState<number | null>(null);
  const start = useMutation({
    mutationFn: async () => {
      const startedAt = Date.now();
      let answered = 0;
      const requestAnswered = () => setStartProgress(START_BASE_PROGRESS + ((100 - START_BASE_PROGRESS) * ++answered) / START_REQUEST_COUNT);
      setStartProgress(START_BASE_PROGRESS);
      await startRoom(room.id);
      requestAnswered();
      await client.invalidateQueries({ queryKey: roomStateQueryKey(room.id) });
      requestAnswered();
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, START_MINIMUM_MILLISECONDS - (Date.now() - startedAt))));
      // La sala actual va al final: es la que cambia la pantalla a la de preguntas, y su estado ya llegó.
      await client.invalidateQueries({ queryKey: currentRoomQueryKey });
      requestAnswered();
    },
    onError: async (error) => {
      setStartProgress(null);
      toast.error((await normalizeError(error)).message);
    },
  });
  const cancel = useMutation({
    mutationFn: () => closeRoom(room.id),
    onSuccess: refresh,
    onError: async (error) => toast.error((await normalizeError(error)).message),
  });
  const remove = useMutation({
    mutationFn: (playerId: string) => removePlayer(room.id, playerId),
    onSuccess: refresh,
    onError: async (error) => toast.error((await normalizeError(error)).message),
  });
  const [copied, setCopied] = useState(false);
  const copyCode = async () => {
    if (!(await copyText(room.code))) return toast.error("No se pudo copiar el código.");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const students = Object.entries(lobby.players).sort(([, a], [, b]) => a.displayName.localeCompare(b.displayName, "es"));
  const supportMessage = `Hola, tengo un problema con mi sala: tengo ${inside} estudiantes (el máximo es ${room.max_students}) y la aplicación no me deja empezar.`;

  if (state.isLoading) return <div role="status" aria-busy="true" aria-label="Cargando la sala" className="grid gap-6"><Skeleton height={120} rounded="2xl" /><div className="grid gap-6 md:grid-cols-[16rem_minmax(0,1fr)]"><Skeleton height={180} rounded="2xl" /><Skeleton height={180} rounded="2xl" /></div></div>;

  const confirmCancel = () => modal.warning({
    title: "Cancelar la sala",
    body: <p>La sala se cerrará y los estudiantes que ya entraron saldrán de ella.</p>,
    confirmLabel: "Cancelar sala",
    onConfirm: () => cancel.mutateAsync(),
  });
  const shellProps = { connected, connection: status, exitLabel: "Cancelar sala", exitDisabled: cancel.isPending || start.isPending, onExit: confirmCancel };

  if (startProgress !== null) return <HostRoomShell {...shellProps}><HostLoadingScreen progress={startProgress} /></HostRoomShell>;

  return <HostRoomShell {...shellProps} mainClassName="grid content-start justify-items-center gap-8 pt-2"
    rightAction={<Button type="button" disabled={limit === "too_many" || inside === 0} onClick={() => start.mutate()}>Empezar</Button>}>
      <div className="flex w-full max-w-4xl items-stretch rounded-3xl border-2 border-line bg-blocks text-on-blocks shadow-[0_5px_0_var(--c-line)]">
        <p className="type-heading flex flex-[0.7] items-center justify-center px-6 py-8 text-xl text-fg-muted sm:text-2xl">Código de la sala</p>
        <div aria-hidden className="w-0.5 bg-line" />
        {/* El tamaño va en el contenedor: el botón hereda la fuente (styles.css fija `button { font: inherit }`). */}
        <div className="type-display flex flex-[1.6] items-center justify-center gap-4 px-6 py-8 text-[55px] tracking-widest">
          <button type="button" onClick={() => void copyCode()} title="Copiar código" className="focus-visible:outline-none" aria-label={`Código ${room.code.split("").join(" ")}. Copiar`}>{room.code}</button>
          <button type="button" onClick={() => void copyCode()} aria-label="Copiar código" className="grid h-14 w-14 shrink-0 place-items-center rounded-xl text-fg-muted transition hover:bg-sunken hover:text-fg">
            {copied ? <Check aria-hidden="true" className="h-8 w-8 text-success" /> : <Copy aria-hidden="true" className="h-8 w-8" />}
          </button>
        </div>
      </div>
      <p className="text-sm text-fg-muted">{room.topic_name} · {room.question_count} {room.question_count === 1 ? "pregunta" : "preguntas"} · {timerLabel(room)}</p>

      {limit === "lag_warning" && <Alert tone="warning">Con más de {room.lag_warning_students} estudiantes en la sala es muy probable que haya retrasos en las respuestas. Puedes ignorar este aviso y empezar.</Alert>}
      {limit === "too_many" && <Alert tone="error">
        <p>No puedes empezar: hay {inside} estudiantes en la sala y el máximo es {room.max_students}. Quita a algunos o comunícate con el responsable para solucionarlo.</p>
        <Button type="button" variant="secondary" className="mt-3" onClick={() => window.open(whatsappUrl(supportMessage), "_blank", "noopener,noreferrer")}>Escribir por WhatsApp</Button>
      </Alert>}

      {students.length === 0
        ? <p className="type-heading mt-8 text-2xl">Esperando participantes</p>
        : <ul aria-label="Estudiantes" className="flex flex-wrap justify-center gap-3">{students.map(([id, student]) => <li key={id} className="flex min-w-0 items-center gap-2 rounded-xl border-2 border-line bg-blocks py-2 pl-4 pr-2 text-on-blocks shadow-[0_3px_0_var(--c-line)]">
          <span aria-hidden className={student.online ? "h-2.5 w-2.5 shrink-0 rounded-full bg-success" : "h-2.5 w-2.5 shrink-0 rounded-full bg-line-strong"} />
          <span className={student.online ? "truncate font-semibold" : "truncate font-semibold text-fg-muted"}>{student.displayName}</span>
          {!student.online && <span className="sr-only">sin conexión</span>}
          <button type="button" aria-label={`Quitar a ${student.displayName}`} disabled={remove.isPending} onClick={() => remove.mutate(id)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-fg-muted transition hover:bg-sunken hover:text-danger focus-visible:text-danger focus-visible:outline-none">
            <Trash2 aria-hidden="true" className="h-4 w-4" />
          </button>
        </li>)}</ul>}
  </HostRoomShell>;
}
