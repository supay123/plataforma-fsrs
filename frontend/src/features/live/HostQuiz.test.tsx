import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { PortalModeContext, type PortalModeApi } from "../../components/layout/portal-mode";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { AppError } from "../../lib/api/errors";
import type { AnswerCounts, HostRoomState, RoomSummary } from "./api";
import { HostQuiz } from "./HostQuiz";
import { emptyLobby } from "./lobby-model";

const mocks = vi.hoisted(() => ({ closeQuestion: vi.fn(), nextQuestion: vi.fn(), closeRoom: vi.fn(), useHostRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), closeQuestion: mocks.closeQuestion, nextQuestion: mocks.nextQuestion, closeRoom: mocks.closeRoom }));
vi.mock("./use-host-room", () => ({ useHostRoom: mocks.useHostRoom }));

const baseRoom: RoomSummary = {
  id: "room-1", code: "AS3-KJ34", status: "question", topic_name: "Fracciones", question_count: 10, timer_seconds: null, current_position: 3,
  question_started_at: new Date().toISOString(), max_students: 60, lag_warning_students: 30, started_at: null, finished_at: null, revealed_at: null,
};
const counts = (answered: number, total = 5, position = 3): AnswerCounts => ({ position, answered, total_players: total, counts: { A: 1, B: answered - 1, C: 0, D: 0 } });
const question = { position: 3, statement: "¿Cuánto es 1/2 + 1/2?", options: { A: "Medio", B: "Uno", C: "Dos", D: "Cero" } };

function show(overrides: { room?: Partial<RoomSummary>; data?: Partial<HostRoomState>; counts?: AnswerCounts | null; loading?: boolean } = {}) {
  const room = { ...baseRoom, ...overrides.room };
  const data: HostRoomState | undefined = overrides.loading ? undefined : {
    role: "host", server_now: new Date().toISOString(), room, players: [], question, answer_counts: counts(2), ranking: null, final_ranking: null, ...overrides.data,
  };
  mocks.useHostRoom.mockReturnValue({ state: { data, dataUpdatedAt: Date.now() }, lobby: emptyLobby, status: "connected", counts: overrides.counts === undefined ? counts(2) : overrides.counts });
  const portal: PortalModeApi = { setFocus: vi.fn(), setLeaveWarning: vi.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <ModalProvider>
            <PortalModeContext.Provider value={portal}>
              <HostQuiz room={room} hostId="host-1" />
            </PortalModeContext.Provider>
          </ModalProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return portal;
}

describe("HostQuiz", () => {
  afterEach(cleanup);
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.closeQuestion.mockResolvedValue({});
    mocks.nextQuestion.mockResolvedValue({});
    mocks.closeRoom.mockResolvedValue({ status: "closed" });
  });

  describe("pregunta abierta", () => {
    it("muestra la pregunta, las alternativas sin conteos y cuántos respondieron", () => {
      show({ counts: counts(4) });
      expect(screen.getByText("Pregunta 3 de 10")).toBeInTheDocument();
      expect(screen.getByText(/¿Cuánto es/)).toBeInTheDocument();
      expect(screen.getByText("Uno")).toBeInTheDocument();
      expect(screen.queryByLabelText(/estudiantes? eligi/)).not.toBeInTheDocument();
      expect(screen.getByText("4 de 5 respondieron")).toBeInTheDocument();
    });

    it("los primeros segundos muestra solo la pregunta, sin alternativas ni botón de finalizar", () => {
      show({ room: { question_started_at: new Date(Date.now() + 4000).toISOString() } });
      expect(screen.getByText(/¿Cuánto es/)).toBeInTheDocument();
      expect(screen.queryByText("Uno")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Finalizar/ })).not.toBeInTheDocument();
    });

    it("el botón de finalizar y el de cerrar la sala van debajo del encabezado", () => {
      show();
      expect(screen.getByRole("button", { name: "Finalizar pregunta" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cerrar sala" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cerrar la sala" })).toBeInTheDocument();
    });

    it("sin timer, el anfitrión la finaliza con el botón", async () => {
      const user = userEvent.setup();
      show();
      await user.click(screen.getByRole("button", { name: "Finalizar pregunta" }));
      await waitFor(() => expect(mocks.closeQuestion).toHaveBeenCalledWith("room-1"));
    });

    it("en la última pregunta sin timer el botón dice Finalizar prueba", () => {
      show({ room: { current_position: 10 } });
      expect(screen.getByRole("button", { name: "Finalizar prueba" })).toBeInTheDocument();
    });

    it("avisa cuando todos ya respondieron", () => {
      show({ counts: counts(5, 5) });
      expect(screen.getByText("Todos ya respondieron esta pregunta.")).toBeInTheDocument();
    });

    it("no lo avisa mientras falta alguien", () => {
      show({ counts: counts(4, 5) });
      expect(screen.queryByText("Todos ya respondieron esta pregunta.")).not.toBeInTheDocument();
    });

    it("con timer muestra el tiempo que queda y no ofrece finalizar", () => {
      show({ room: { timer_seconds: 120 } });
      expect(screen.getByText(/Quedan \d+ s/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Finalizar/ })).not.toBeInTheDocument();
      expect(screen.getByText(/se cierra sola/)).toBeInTheDocument();
    });

    it("con timer vencido la cierra sola", async () => {
      show({ room: { timer_seconds: 30, question_started_at: new Date(Date.now() - 60_000).toISOString() } });
      await waitFor(() => expect(mocks.closeQuestion).toHaveBeenCalledTimes(1));
    });

    it("si el servidor aún no da por vencido el timer, reintenta y no avisa de error", async () => {
      mocks.closeQuestion.mockRejectedValueOnce(new AppError("timer_running", "El timer sigue corriendo.")).mockResolvedValue({});
      show({ room: { timer_seconds: 30, question_started_at: new Date(Date.now() - 60_000).toISOString() } });
      await waitFor(() => expect(mocks.closeQuestion).toHaveBeenCalledTimes(2), { timeout: 3000 });
      expect(screen.queryByText("El timer sigue corriendo.")).not.toBeInTheDocument();
    });

    it("si el cierre automático falla de verdad, ofrece reintentarlo", async () => {
      const user = userEvent.setup();
      mocks.closeQuestion.mockRejectedValueOnce(new AppError("invalid_state", "La sala ya no permite esa acción.")).mockResolvedValue({});
      show({ room: { timer_seconds: 30, question_started_at: new Date(Date.now() - 60_000).toISOString() } });
      await user.click(await screen.findByRole("button", { name: "Reintentar cierre" }));
      await waitFor(() => expect(mocks.closeQuestion).toHaveBeenCalledTimes(2));
    });
  });

  describe("resultados", () => {
    const results = { room: { status: "results" as const }, data: { question: { ...question, correct_option: "B" as const, explanation: "Porque 1/2 + 1/2 = 1." }, ranking: [{ position: 1, previous_position: 2, display_name: "Ana P. B.", points: 980 }, { position: 2, previous_position: 1, display_name: "Beto P. B.", points: 0 }] } };

    it("marca la correcta y muestra cuántos eligió cada alternativa", () => {
      show({ ...results, counts: counts(4) });
      expect(screen.getByText("Correcta")).toBeInTheDocument();
      expect(screen.getByLabelText("3 estudiantes eligieron la B")).toBeInTheDocument();
      expect(screen.getByLabelText("1 estudiante eligió la A")).toBeInTheDocument();
    });

    it("la explicación está oculta y se abre en un modal con «Ver explicación»", async () => {
      const user = userEvent.setup();
      show(results);
      expect(screen.queryByText(/Porque 1\/2/)).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Ver explicación" }));
      expect(screen.getByRole("dialog")).toHaveTextContent(/Porque 1\/2/);
    });

    it("sin explicación lo dice", async () => {
      const user = userEvent.setup();
      show({ ...results, data: { ...results.data, question: { ...results.data.question, explanation: null } } });
      await user.click(screen.getByRole("button", { name: "Ver explicación" }));
      expect(screen.getByText("Esta pregunta no tiene explicación.")).toBeInTheDocument();
    });

    it("el ranking no se ve hasta pulsar «Siguiente»; entonces aparece con los puntajes", async () => {
      const user = userEvent.setup();
      show(results);
      expect(screen.queryByText("Ana P. B.")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Siguiente pregunta" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Siguiente" }));
      expect(screen.getByText("Ana P. B.")).toBeInTheDocument();
      expect(screen.getByText("980")).toBeInTheDocument();
      expect(screen.getByText(/puesto más arriba/)).toBeInTheDocument();
    });

    it("tras ver el ranking pasa a la siguiente pregunta", async () => {
      const user = userEvent.setup();
      show(results);
      await user.click(screen.getByRole("button", { name: "Siguiente" }));
      await user.click(screen.getByRole("button", { name: "Siguiente pregunta" }));
      await waitFor(() => expect(mocks.nextQuestion).toHaveBeenCalledWith("room-1"));
    });
  });

  describe("fin de la prueba", () => {
    const final = [{ position: 1, display_name: "Ana P. B.", points: 1900, correct_count: 2 }, { position: 2, display_name: "Beto P. B.", points: 980, correct_count: 1 }];
    const finished = (revealedAt: string | null) => ({ room: { status: "finished" as const, revealed_at: revealedAt }, data: { final_ranking: final, question: { ...question, correct_option: "B" as const } } });

    it("si los estudiantes ya vieron su puesto, muestra el podio completo y cierra la sala", async () => {
      const user = userEvent.setup();
      show(finished("2026-12-02T15:00:00Z"));
      expect(screen.getByText("Prueba finalizada")).toBeInTheDocument();
      expect(screen.getByText("1900")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Cerrar sala" }));
      await waitFor(() => expect(mocks.closeRoom).toHaveBeenCalledWith("room-1"));
    });

    it("antes de avisar a los estudiantes sigue pidiendo confirmación para salir", () => {
      const portal = show(finished(null));
      expect(portal.setLeaveWarning).toHaveBeenLastCalledWith(expect.objectContaining({ title: "¿Salir de la sala?" }));
    });

    it("cuando ya les avisó, salir ya no pide confirmación", () => {
      const portal = show(finished("2026-12-02T15:00:00Z"));
      expect(portal.setLeaveWarning).toHaveBeenLastCalledWith(null);
    });
  });

  describe("salir de la sala", () => {
    it("en marcha, salir por el menú pide confirmación y se reduce el menú", () => {
      const portal = show();
      expect(portal.setFocus).toHaveBeenCalledWith(true);
      expect(portal.setLeaveWarning).toHaveBeenLastCalledWith(expect.objectContaining({ title: "¿Salir de la sala?" }));
    });

    it("recargar o cerrar la pestaña muestra el aviso del navegador", () => {
      show();
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });

    it("al desmontarse deja de avisar", () => {
      show();
      cleanup();
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });

    it("cierra la sala solo tras confirmar", async () => {
      const user = userEvent.setup();
      show();
      await user.click(screen.getByRole("button", { name: "Cerrar sala" }));
      expect(mocks.closeRoom).not.toHaveBeenCalled();
      await user.click(screen.getAllByRole("button", { name: "Cerrar sala" }).at(-1)!);
      await waitFor(() => expect(mocks.closeRoom).toHaveBeenCalledWith("room-1"));
    });
  });

  it("muestra la pantalla de carga mientras llega el estado", () => {
    show({ loading: true });
    expect(screen.getByRole("status", { name: "Cargando la sala" })).toBeInTheDocument();
  });
});
