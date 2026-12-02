import { Button, Card } from "../../components/ui";
import type { RoomSummary } from "./api";

/** El estudiante ya está en una sala (recargó o volvió desde otra sección): puede volver a ella o salir del todo. */
export function ResumeRoomCard({ room, leaving, onResume, onLeave }: { room: RoomSummary; leaving: boolean; onResume: () => void; onLeave: () => void }) {
  return <div className="mx-auto grid max-w-md gap-6 py-10">
    <Card>
      <h2 className="type-heading text-lg">Tienes una sala abierta</h2>
      <p className="mt-1 text-sm text-fg-muted">{room.topic_name} · Código <strong>{room.code}</strong></p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="button" disabled={leaving} onClick={onResume}>Volver a la sala</Button>
        <Button type="button" variant="secondary" disabled={leaving} onClick={onLeave}>{leaving ? "Saliendo…" : "Salir definitivamente"}</Button>
      </div>
    </Card>
  </div>;
}
