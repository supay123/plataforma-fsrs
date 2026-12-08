import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { AuthLayout } from "../../components/layout/AuthLayout";
import { Logo } from "../../components/layout/Logo";
import { usePortalRoot } from "../../components/layout/use-portal-root";
import { BaseBackground } from "../../components/ui/base-background";
import { ThemeToggle } from "../../components/ui/ThemeToggle";
import { useAuth } from "../../features/auth/AuthProvider";
import { getCurrentRoom } from "../../features/live/api";
import { isLiveGuest } from "../../features/live/guest";
import { GuestEntry } from "../../features/live/GuestEntry";
import { currentRoomQueryKey } from "../../features/live/room-queries";
import { StudentRoom } from "../../features/live/StudentRoom";
import { preloadMascot } from "../../features/sessions/preload-mascot";
import { PORTAL_HOME } from "../../lib/portal-paths";
import { useTheme } from "../../lib/theme/theme-context";

/** La sala de un invitado: sin menú ni nada más de la plataforma. */
function GuestShell({ children }: { children: ReactNode }) {
  const { mode } = useTheme();
  usePortalRoot(mode === "dark");
  return <div className={clsx("portal min-h-dvh bg-base text-on-base", mode === "dark" && "dark")}>
    <header className="flex h-14 items-center justify-between border-b-2 border-line bg-blocks px-4 text-on-blocks"><Logo onLight={mode === "light"} className="h-6" /><ThemeToggle /></header>
    <main className="@container mx-auto max-w-3xl p-4">{children}</main>
  </div>;
}

/** "/sala": quien no tiene cuenta entra a una sala en vivo con el código y su nombre. */
export function GuestRoomPage() {
  const { session, profile, loading, logout } = useAuth();
  const guest = isLiveGuest(session?.user);
  // Se pide una sola vez: si luego se cierra la sala, su pantalla debe quedarse para explicarlo.
  const room = useQuery({ queryKey: currentRoomQueryKey, queryFn: getCurrentRoom, enabled: guest, staleTime: Infinity, refetchOnWindowFocus: false });
  useEffect(() => { preloadMascot(); }, []);

  if (loading || (guest && room.isLoading)) return <BaseBackground />;
  // Quien tiene cuenta entra a las salas desde su portal.
  if (profile) return <Navigate to={profile.role === "student" ? "/estudiante/en-vivo" : PORTAL_HOME[profile.role]} replace />;
  if (guest && room.data) return <GuestShell><StudentRoom key={room.data.id} room={room.data} userId={session!.user.id} onLeft={() => void logout()} /></GuestShell>;
  return <AuthLayout dark cover={{ title: "Juega con la sala", description: "Escribe el código que te comparten, pon tu nombre y responde junto con los demás." }}>
    <GuestEntry />
  </AuthLayout>;
}
