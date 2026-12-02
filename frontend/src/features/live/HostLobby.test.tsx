import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { BUSINESS } from "../../config/business";
import type { RoomSummary } from "./api";
import { HostLobby } from "./HostLobby";
import { emptyLobby, lobbyReducer, type LobbyState } from "./lobby-model";

const mocks = vi.hoisted(() => ({ startRoom: vi.fn(), closeRoom: vi.fn(), useHostRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), startRoom: mocks.startRoom, closeRoom: mocks.closeRoom }));
vi.mock("./use-host-room", () => ({ useHostRoom: mocks.useHostRoom }));

const room: RoomSummary = {
  id: "room-1", code: "AS3-KJ34", status: "lobby", topic_name: "Fracciones", question_count: 10, timer_seconds: null, current_position: 0,
  question_started_at: null, max_students: 4, lag_warning_students: 2, started_at: null, finished_at: null, revealed_at: null,
};

function lobbyWith(names: string[], onlineCount = names.length): LobbyState {
  return names.reduce((state, name, index) => {
    const joined = lobbyReducer(state, { type: "host_event", event: { type: "player_joined", payload: { player_id: `p${index}`, display_name: name } }, now: index * 10_000 });
    return index < onlineCount ? lobbyReducer(joined, { type: "room_event", event: { type: "presence_join", key: `p${index}`, role: "player" }, now: index * 10_000 + 1000 }) : joined;
  }, emptyLobby);
}
let client: QueryClient;
function show(lobby: LobbyState, status: "connected" | "disconnected" = "connected", isLoading = false) {
  mocks.useHostRoom.mockReturnValue({ state: { isLoading }, lobby, status });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><HostLobby room={room} hostId="host-1" /></ModalProvider></ToastProvider></QueryClientProvider>);
}

describe("HostLobby", () => {
  afterEach(cleanup);
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.startRoom.mockResolvedValue({});
    mocks.closeRoom.mockResolvedValue({ status: "closed" });
  });

  it("muestra el código, los conectados y los avisos de quién entró", () => {
    show(lobbyWith(["Juanito P. R.", "Ana L. M."]));
    expect(screen.getByText("AS3-KJ34")).toBeInTheDocument();
    expect(screen.getByLabelText("2 conectados")).toBeInTheDocument();
    expect(screen.getByText("Juanito P. R.")).toBeInTheDocument();
    expect(screen.getByText("Ana L. M. se acaba de conectar")).toBeInTheDocument();
    expect(screen.getByText(/Fracciones · 10 preguntas · sin límite de tiempo/)).toBeInTheDocument();
  });

  it("distingue a los conectados de los que están dentro de la sala sin conexión", () => {
    show(lobbyWith(["Juanito P. R.", "Ana L. M."], 1));
    expect(screen.getByLabelText("1 conectados")).toBeInTheDocument();
    expect(screen.getByText("2 dentro de la sala")).toBeInTheDocument();
  });

  it("no deja empezar sin estudiantes", () => {
    show(emptyLobby);
    expect(screen.getByRole("button", { name: "Empezar cuestionario" })).toBeDisabled();
    expect(screen.getByText(/Esperando a que los estudiantes entren/)).toBeInTheDocument();
  });

  it("empieza el cuestionario", async () => {
    const user = userEvent.setup();
    show(lobbyWith(["Juanito P. R."]));
    await user.click(screen.getByRole("button", { name: "Empezar cuestionario" }));
    await waitFor(() => expect(mocks.startRoom).toHaveBeenCalledWith("room-1"));
  });

  it("al empezar refresca la sala actual Y el estado de la sala, para que la pantalla de preguntas no arranque con el estado del lobby", async () => {
    const user = userEvent.setup();
    show(lobbyWith(["Juanito P. R."]));
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await user.click(screen.getByRole("button", { name: "Empezar cuestionario" }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["live-current-room"] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["live-room-state", "room-1"] });
  });

  it("advierte del lag al superar el umbral pero deja empezar", () => {
    show(lobbyWith(["A", "B", "C"]));
    expect(screen.getByText(/Con más de 2 estudiantes en la sala es muy probable que haya retrasos/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Empezar cuestionario" })).toBeEnabled();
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
    expect(screen.getByRole("button", { name: "Empezar cuestionario" })).toBeDisabled();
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

  it("muestra un esqueleto mientras carga el estado", () => {
    show(emptyLobby, "connected", true);
    expect(screen.getByRole("status", { name: "Cargando la sala" })).toBeInTheDocument();
    expect(screen.queryByText("AS3-KJ34")).not.toBeInTheDocument();
  });
});
