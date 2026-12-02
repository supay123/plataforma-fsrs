import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import type { RoomSummary } from "../../features/live/api";
import { StudentLivePage } from "./LivePage";

const mocks = vi.hoisted(() => ({ getCurrentRoom: vi.fn(), getLiveSettings: vi.fn(), leaveRoom: vi.fn() }));
vi.mock("../../features/live/api", async (original) => ({ ...(await original<typeof import("../../features/live/api")>()), getCurrentRoom: mocks.getCurrentRoom, getLiveSettings: mocks.getLiveSettings, leaveRoom: mocks.leaveRoom }));
vi.mock("../../features/auth/AuthProvider", () => ({ useAuth: () => ({ profile: { id: "me" } }) }));
vi.mock("../../features/live/StudentRoom", () => ({ StudentRoom: ({ room, onLeft }: { room: RoomSummary; onLeft: () => void }) => <div><p>Dentro de la sala {room.code}</p><button onClick={onLeft}>Salió</button></div> }));
vi.mock("../../features/live/JoinRoomForm", () => ({ JoinRoomForm: ({ onJoined }: { onJoined: (room: RoomSummary) => void }) => <div><p>Escribe el código</p><button onClick={() => onJoined(sala)}>Entrar</button></div> }));

const sala = { id: "r1", code: "AS3-KJ34", topic_name: "Fracciones", status: "lobby" } as RoomSummary;
const settings = (enabled: boolean) => ({ college_id: "c1", enabled, lag_warning_students: 30, max_students: 60, max_points: 1000, min_points: 100, seconds_to_min_points: 120 });
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><StudentLivePage /></ModalProvider></ToastProvider></QueryClientProvider>);
}

describe("StudentLivePage", () => {
  afterEach(cleanup);
  beforeEach(() => { Object.values(mocks).forEach((mock) => mock.mockReset()); mocks.getLiveSettings.mockResolvedValue(settings(true)); mocks.getCurrentRoom.mockResolvedValue(null); mocks.leaveRoom.mockResolvedValue({ status: "left" }); });

  it("mientras carga muestra un esqueleto", () => {
    mocks.getCurrentRoom.mockReturnValue(new Promise(() => undefined));
    show();
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
  });

  it("sin sala y con la función activada: pide el código", async () => {
    show();
    expect(await screen.findByText("Escribe el código")).toBeInTheDocument();
  });

  it("sin sala y con la función desactivada: no está disponible", async () => {
    mocks.getLiveSettings.mockResolvedValue(settings(false));
    show();
    expect(await screen.findByText("Esta opción ya no está disponible.")).toBeInTheDocument();
    expect(screen.queryByText("Escribe el código")).not.toBeInTheDocument();
  });

  it("al entrar con un código pasa directo a la sala, sin preguntar", async () => {
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole("button", { name: "Entrar" }));
    expect(await screen.findByText("Dentro de la sala AS3-KJ34")).toBeInTheDocument();
    expect(screen.queryByText("Tienes una sala abierta")).not.toBeInTheDocument();
  });

  it("si ya estaba en una sala ofrece volver a ella o salir definitivamente", async () => {
    mocks.getCurrentRoom.mockResolvedValue(sala);
    show();
    expect(await screen.findByText("Tienes una sala abierta")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Volver a la sala" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salir definitivamente" })).toBeInTheDocument();
  });

  it("volver a la sala lo lleva a ella", async () => {
    const user = userEvent.setup();
    mocks.getCurrentRoom.mockResolvedValue(sala);
    show();
    await user.click(await screen.findByRole("button", { name: "Volver a la sala" }));
    expect(await screen.findByText("Dentro de la sala AS3-KJ34")).toBeInTheDocument();
  });

  it("salir definitivamente pide confirmar, sale y vuelve a pedir el código", async () => {
    const user = userEvent.setup();
    mocks.getCurrentRoom.mockResolvedValueOnce(sala).mockResolvedValue(null);
    show();
    await user.click(await screen.findByRole("button", { name: "Salir definitivamente" }));
    expect(mocks.leaveRoom).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("button", { name: "Salir definitivamente" }).at(-1)!);
    await waitFor(() => expect(mocks.leaveRoom).toHaveBeenCalledWith("r1"));
    expect(await screen.findByText("Escribe el código")).toBeInTheDocument();
  });

  it("con una sala abierta se puede volver a ella aunque la función se haya desactivado", async () => {
    mocks.getLiveSettings.mockResolvedValue(settings(false));
    mocks.getCurrentRoom.mockResolvedValue(sala);
    show();
    expect(await screen.findByText("Tienes una sala abierta")).toBeInTheDocument();
  });
});
