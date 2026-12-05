import clsx from "clsx";
import { LogOut, Users } from "lucide-react";
import type { ReactNode } from "react";
import { Logo } from "../../components/layout/Logo";
import { Badge } from "../../components/ui";
import { ThemeToggle } from "../../components/ui/ThemeToggle";
import { FullscreenButton } from "./FullscreenButton";
import type { ConnectionStatus } from "./realtime-core";

export interface HostRoomShellProps {
  /** Estudiantes con la conexión abierta. */
  connected: number;
  connection: ConnectionStatus;
  exitLabel: string;
  exitDisabled?: boolean;
  onExit: () => void;
  /** Botón debajo del encabezado, a la izquierda (cerrar la sala). */
  leftAction?: ReactNode;
  /** Botón debajo del encabezado, a la derecha (lo que hace avanzar la sala). */
  rightAction?: ReactNode;
  mainClassName?: string;
  children: ReactNode;
}

/** La sala del anfitrión a pantalla completa: encabezado propio (sin el menú del portal), botones de avance debajo y el contenido. */
export function HostRoomShell({ connected, connection, exitLabel, exitDisabled, onExit, leftAction, rightAction, mainClassName, children }: HostRoomShellProps) {
  return <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-base text-on-base">
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-blocks px-4 py-3 text-on-blocks">
      <p className="flex items-center gap-2 font-semibold" aria-label={`${connected} conectados`}><Users aria-hidden="true" className="h-5 w-5" />{connected}{connection !== "connected" && <Badge tone="warning">Reconectando…</Badge>}</p>
      <Logo className="h-7" onLight />
      <div className="flex items-center justify-end gap-2">
        <ThemeToggle />
        <FullscreenButton />
        <button type="button" aria-label={exitLabel} title={exitLabel} disabled={exitDisabled} className="grid h-10 w-10 place-items-center rounded-xl text-fg-muted transition hover:bg-sunken hover:text-fg disabled:opacity-50" onClick={onExit}><LogOut aria-hidden="true" className="h-5 w-5" /></button>
      </div>
    </header>
    {(leftAction || rightAction) && <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pt-4"><div>{leftAction}</div><div className="flex flex-wrap items-center justify-end gap-3">{rightAction}</div></div>}
    <main className={clsx("mx-auto w-full max-w-5xl flex-1 px-4 pb-8 pt-4", mainClassName)}>{children}</main>
  </div>;
}
