import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Button, Card } from "../../components/ui";
import { revealFinal, type FinalRankingRow } from "./api";
import { HostPodium } from "./HostPodium";
import { HostRoomShell, type HostRoomShellProps } from "./HostRoomShell";

interface Props {
  roomId: string;
  ranking: FinalRankingRow[];
  /** Los estudiantes ya vieron su puesto (por ejemplo, el anfitrión recargó la página): no se repite la animación. */
  alreadyRevealed: boolean;
  closing: boolean;
  onClose: () => void;
  /** El servidor ya avisó a los estudiantes de su puesto final. */
  onRevealed: () => void;
  /** Encabezado de la sala (conectados, tema, salir); los botones de avance los pone esta vista. */
  shell: Omit<HostRoomShellProps, "children" | "leftAction" | "rightAction">;
}

/**
 * La prueba terminó: el podio animado y, al acabar la animación, se avisa a los estudiantes de su puesto
 * (hasta entonces ven "calculando resultados") y aparece el botón para cerrar la sala.
 */
export function HostFinishedView({ roomId, ranking, alreadyRevealed, closing, onClose, onRevealed, shell }: Props) {
  const [animationDone, setAnimationDone] = useState(alreadyRevealed);
  const reveal = useMutation({ mutationFn: () => revealFinal(roomId), onSuccess: onRevealed });
  const { mutate: revealNow } = reveal;
  const finishAnimation = () => { setAnimationDone(true); revealNow(); };

  const actions = animationDone && <>
    {reveal.isError && <Button type="button" variant="secondary" disabled={reveal.isPending} onClick={() => reveal.mutate()}>Reintentar</Button>}
    <Button type="button" disabled={closing || reveal.isPending || reveal.isError} onClick={onClose}>{closing ? "Cerrando…" : "Cerrar sala"}</Button>
  </>;

  return <HostRoomShell {...shell} rightAction={actions || undefined}>
    <div className="grid gap-6">
      <Card>
        <h2 className="type-heading text-lg">Prueba finalizada</h2>
        <p className="mt-1 text-sm text-fg-muted">El resultado ya quedó guardado.</p>
        <div className="mt-6"><HostPodium ranking={ranking} animate={!alreadyRevealed} onDone={finishAnimation} /></div>
      </Card>
      {animationDone && reveal.isError && <Alert tone="error">No pudimos mostrar los resultados a los estudiantes. Reinténtalo antes de cerrar la sala.</Alert>}
    </div>
  </HostRoomShell>;
}
