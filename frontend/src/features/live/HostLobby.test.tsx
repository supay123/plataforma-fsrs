import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CurtainProvider } from "../../components/ui/curtain";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { BUSINESS } from "../../config/business";
import type { RoomSummary } from "./api";
import { HostLobby } from "./HostLobby";
import { emptyLobby, lobbyReducer, type LobbyState } from "./lobby-model";

const mocks = vi.hoisted(() => ({ startRoom: vi.fn(), closeRoom: vi.fn(), removePlayer: vi.fn(), copyText: vi.fn(), useHostRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), startRoom: mocks.startRoom, closeRoom: mocks.closeRoom, removePlayer: mocks.removePlayer }));
vi.mock("../../lib/clipboard", () => ({ copyText: mocks.copyText }));
vi.mock("./use-host-room", () => ({ useHostRoom: mocks.useHostRoom }));

const room: RoomSummary = {
  id: "room-1", code: "AS3-KJ34", status: "lobby", topic_name: "Fracciones", question_count: 10, timer_seconds: null, current_position: 0,
  question_started_at: null, max_students: 4, lag_warning_students: 2, allow_guests: true, started_at: null, finished_at: null, revealed_at: null,
};

function lobbyWith(names: string[], onlineCount = names.length): LobbyState {
  return names.reduce((state, name, index) => {
    const joined = lobbyReducer(state, { type: "host_event", event: { type: "player_joined", payload: { player_id: `p${index}`, is_guest: false, display_name: name } }, now: index * 10_000 });
    return index < onlineCount ? lobbyReducer(joined, { type: "room_event", event: { type: "presence_join", key: `p${index}`, role: "player" }, now: index * 10_000 + 1000 }) : joined;
  }, emptyLobby);
}
let client: QueryClient;
function show(lobby: LobbyState, status: "connected" | "disconnected" = "connected", isLoading = false) {
  mocks.useHostRoom.mockReturnValue({ state: { isLoading }, lobby, status });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><CurtainProvider><HostLobby room={room} hostId="host-1" /></CurtainProvider></ModalProvider></ToastProvider></QueryClientProvider>);
}

describe("HostLobby", () => {
  afterEach(cleanup);
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.startRoom.mockResolvedValue({ room });
    mocks.closeRoom.mockResolvedValue({ status: "closed" });
    mocks.removePlayer.mockResolvedValue({ status: "removed" });
    mocks.copyText.mockResolvedValue(true);
  });

  it("muestra el código, los conectados y los estudiantes que entraron", () => {
    show(lobbyWith(["Juanito P. R.", "Ana L. M."]));
    expect(screen.getByText("AS3-KJ34")).toBeInTheDocument();
    expect(screen.getByLabelText("2 conectados")).toBeInTheDocument();
    expect(screen.getByText("Juanito P. R.")).toBeInTheDocument();
    expect(screen.getByText("Ana L. M.")).toBeInTheDocument();
    expect(screen.getByText(/Fracciones · 10 preguntas · sin límite de tiempo/)).toBeInTheDocument();
  });

  it("copia el código al hacer clic en él o en el ícono", async () => {
    const user = userEvent.setup();
    show(emptyLobby);
    await user.click(screen.getByText("AS3-KJ34"));
    await user.click(screen.getByRole("button", { name: "Copiar código" }));
    expect(mocks.copyText).toHaveBeenCalledTimes(2);
    expect(mocks.copyText).toHaveBeenCalledWith("AS3-KJ34");
  });

  it("quita a un estudiante con el tachito", async () => {
    const user = userEvent.setup();
    show(lobbyWith(["Juanito P. R.", "Ana L. M."]));
    await user.click(screen.getByRole("button", { name: "Quitar a Ana L. M." }));
    await waitFor(() => expect(mocks.removePlayer).toHaveBeenCalledWith("room-1", "p1"));
  });

  it("no deja empezar sin estudiantes", () => {
    show(emptyLobby);
    expect(screen.getByRole("button", { name: "Empezar" })).toBeDisabled();
    expect(screen.getByText("Esperando participantes")).toBeInTheDocument();
  });

  it("empieza el cuestionario", async () => {
    const user = userEvent.setup();
    show(lobbyWith(["Juanito P. R."]));
    await user.click(screen.getByRole("button", { name: "Empezar" }));
    await waitFor(() => expect(mocks.startRoom).toHaveBeenCalledWith("room-1"));
  });

  it("al empezar pinta la pregunta con la respuesta recibida y pide la lista de jugadores sin esperarla", async () => {
    const user = userEvent.setup();
    const opened = { room: { ...room, status: "question", current_position: 1 }, question: { position: 1 }, answer_counts: null, server_now: "2026-01-01T00:00:00Z" };
    mocks.startRoom.mockResolvedValue(opened);
    show(lobbyWith(["Juanito P. R."]));
    client.setQueryData(["live-room-state", "room-1"], { role: "host", room, question: null });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await user.click(screen.getByRole("button", { name: "Empezar" }));
    await waitFor(() => expect(client.getQueryData(["live-current-room"])).toEqual(opened.room));
    expect(client.getQueryData(["live-room-state", "room-1"])).toMatchObject({ room: opened.room, question: opened.question });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["live-room-state", "room-1"] });
  });

  it("al empezar baja el telón y, si falla, se queda en el lobby", async () => {
    const user = userEvent.setup();
    let fail: (error: Error) => void = () => undefined;
    mocks.startRoom.mockReturnValue(new Promise((_resolve, reject) => { fail = reject; }));
    show(lobbyWith(["Juanito P. R."]));
    await user.click(screen.getByRole("button", { name: "Empezar" }));
    expect(await screen.findByRole("status", { name: "Cargando" })).toBeInTheDocument();
    fail(new Error("falló"));
    await waitFor(() => expect(screen.queryByRole("status", { name: "Cargando" })).not.toBeInTheDocument(), { timeout: 2000 });
    expect(screen.getByText("AS3-KJ34")).toBeInTheDocument();
  });

  it("ofrece pantalla completa cuando el navegador la permite", async () => {
    const user = userEvent.setup();
    const request = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: request });
    show(emptyLobby);
    await user.click(screen.getByRole("button", { name: "Pantalla completa" }));
    expect(request).toHaveBeenCalled();
    delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen;
  });

  it("advierte del lag al superar el umbral pero deja empezar", () => {
    show(lobbyWith(["A", "B", "C"]));
    expect(screen.getByText(/Con más de 2 estudiantes en la sala es muy probable que haya retrasos/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empezar" })).toBeEnabled();
  });

  it("no advierte al igualar el umbral", () => {
    show(lobbyWith(["A", "B"]));
    expect(screen.queryByText(/retrasos en las respuestas/)).not.toBeInTheDocument();
  });

  it("bloquea empezar al superar el máximo y ofrece escribir por WhatsApp con el número del negocio", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    show(lobbyWith(["A", "B", "C", "D", "E"]));
    expect(screen.getByText(/hay 5 estudiantes en la sala y el máximo es 4/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empezar" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Escribir por WhatsApp" }));
    const [url] = open.mock.calls[0]!;
    expect(String(url)).toContain(`https://wa.me/${BUSINESS.whatsapp}?text=`);
    expect(decodeURIComponent(String(url))).toContain("tengo 5 estudiantes (el máximo es 4)");
    open.mockRestore();
  });

  it("avisa que se está reconectando cuando la conexión en vivo se cae", () => {
    show(lobbyWith(["A"]), "disconnected");
    expect(screen.getByText("Reconectando…")).toBeInTheDocument();
  });

  it("cancela la sala solo tras confirmar el aviso", async () => {
    const user = userEvent.setup();
    show(lobbyWith(["A"]));
    await user.click(screen.getByRole("button", { name: "Cancelar sala" }));
    expect(mocks.closeRoom).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("button", { name: "Cancelar sala" }).at(-1)!);
    await waitFor(() => expect(mocks.closeRoom).toHaveBeenCalledWith("room-1"));
  });

  it("baja el telón mientras carga el estado", () => {
    show(emptyLobby, "connected", true);
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
    expect(screen.queryByText("AS3-KJ34")).not.toBeInTheDocument();
  });

  it("marca como invitado solo a quien entró sin cuenta", () => {
    const withGuest = lobbyReducer(lobbyWith(["Pepe G."]), { type: "host_event", event: { type: "player_joined", payload: { player_id: "visita", display_name: "Pepe G.", is_guest: true } }, now: 99_000 });
    show(withGuest);
    expect(screen.getAllByText("Pepe G.")).toHaveLength(2);
    expect(screen.getAllByText("Invitado")).toHaveLength(1);
  });
});
