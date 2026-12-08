import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortalModeContext, type PortalModeApi } from "../../components/layout/portal-mode";
import { CurtainProvider } from "../../components/ui/curtain";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { AppError } from "../../lib/api/errors";
import type { LiveQuestion, RoomSummary } from "./api";
import { initialStudentRoom, type StudentRoomModel } from "./student-room-model";
import { StudentRoom } from "./StudentRoom";

const mocks = vi.hoisted(() => ({ submitAnswer: vi.fn(), leaveRoom: vi.fn(), useStudentRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), submitAnswer: mocks.submitAnswer, leaveRoom: mocks.leaveRoom }));
vi.mock("./use-student-room", () => ({ useStudentRoom: mocks.useStudentRoom }));

const room = { id: "room-1", code: "AS3-KJ34", topic_name: "Fracciones" } as RoomSummary;
const question: LiveQuestion = { position: 2, statement: "¿Cuánto es 1/2 + 1/2?", options: { A: "Medio", B: "Uno", C: "Dos", D: "Cero" } };
const model = (changes: Partial<StudentRoomModel>): StudentRoomModel => ({ ...initialStudentRoom, loaded: true, questionCount: 5, position: 2, ...changes });

function show(current: StudentRoomModel, error: Error | null = null) {
  const dispatch = vi.fn(); const onLeft = vi.fn();
  mocks.useStudentRoom.mockReturnValue({ model: current, dispatch, connection: "connected", error });
  const portal: PortalModeApi = { setFocus: vi.fn(), setLeaveWarning: vi.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><PortalModeContext.Provider value={portal}><CurtainProvider><StudentRoom room={room} userId="me" onLeft={onLeft} /></CurtainProvider></PortalModeContext.Provider></ModalProvider></ToastProvider></QueryClientProvider>);
  return { dispatch, onLeft, portal };
}

describe("StudentRoom", () => {
  afterEach(cleanup);
  beforeEach(() => { mocks.submitAnswer.mockReset(); mocks.leaveRoom.mockReset(); mocks.useStudentRoom.mockReset(); mocks.submitAnswer.mockResolvedValue({ status: "recorded" }); mocks.leaveRoom.mockResolvedValue({ status: "left" }); });

  it("mientras carga baja el telón", () => {
    show(initialStudentRoom);
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
  });

  it("antes de empezar: mascota feliz que espera al dueño de la sala, con un consejo", () => {
    show(model({ status: "lobby", position: 0 }));
    expect(screen.queryByText(/Espera a que el dueño de la sala le dé a empezar/)).not.toBeInTheDocument();
    expect(screen.getByText("Consejo")).toBeInTheDocument();
  });

  it("en marcha, salir por el menú o recargar pide confirmación", () => {
    const { portal } = show(model({ status: "lobby", position: 0 }));
    expect(portal.setFocus).toHaveBeenCalledWith(true);
    expect(portal.setLeaveWarning).toHaveBeenLastCalledWith(expect.objectContaining({ title: "¿Salir de la sala?" }));
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("al elegir una alternativa la envía y pasa a esperar", async () => {
    const user = userEvent.setup();
    const { dispatch } = show(model({ status: "question", question }));
    await user.click(screen.getByRole("button", { name: /Alternativa B:\s*Uno/ }));
    expect(dispatch).toHaveBeenCalledWith({ type: "answered", option: "B" });
    await waitFor(() => expect(mocks.submitAnswer).toHaveBeenCalledWith("room-1", 2, "B"));
    expect(dispatch).not.toHaveBeenCalledWith({ type: "answer_failed" });
  });

  it("si la pregunta ya había cerrado, la respuesta no cuenta y no se muestra como error", async () => {
    const user = userEvent.setup();
    mocks.submitAnswer.mockRejectedValue(new AppError("question_closed", "La pregunta ya no acepta respuestas."));
    const { dispatch } = show(model({ status: "question", question }));
    await user.click(screen.getByRole("button", { name: /Alternativa A:\s*Medio/ }));
    await waitFor(() => expect(mocks.submitAnswer).toHaveBeenCalled());
    await waitFor(() => expect(dispatch).toHaveBeenCalledWith({ type: "answer_failed" }));
    expect(screen.queryByText("La pregunta ya no acepta respuestas.")).not.toBeInTheDocument();
  });

  it("si falla por otra causa (red), avisa y deja volver a elegir", async () => {
    const user = userEvent.setup();
    mocks.submitAnswer.mockRejectedValue(new AppError("network_error", "No se pudo conectar con el servicio."));
    const { dispatch } = show(model({ status: "question", question }));
    await user.click(screen.getByRole("button", { name: /Alternativa D:\s*Cero/ }));
    expect(await screen.findByText("No se pudo conectar con el servicio.")).toBeInTheDocument();
    expect(dispatch).toHaveBeenCalledWith({ type: "answer_failed" });
  });

  it("ya respondió: espera a que la pregunta finalice", () => {
    show(model({ status: "question", question, myAnswer: "B" }));
    expect(screen.getByText(/Elegiste la B\. Espera a que la pregunta finalice/)).toBeInTheDocument();
  });

  it("pregunta cerrada: su resultado, sus puntos y su puesto", () => {
    show(model({ status: "results", question, myAnswer: "A", result: { is_correct: true, points_earned: 980, total_points: 980, position: 1, time_expired: false } }));
    expect(screen.getByText(/¡Respondiste bien! \+980 puntos/)).toBeInTheDocument();
    expect(screen.getByLabelText("Vas en el puesto 1")).toBeInTheDocument();
  });

  it("terminó la prueba pero el anfitrión no mostró el podio: calculando", () => {
    const { portal } = show(model({ status: "finished", position: 5 }));
    expect(screen.getByText("Calculando los resultados finales…")).toBeInTheDocument();
    expect(portal.setLeaveWarning).toHaveBeenLastCalledWith(expect.objectContaining({ title: "¿Salir de la sala?" }));
  });

  it("con su puesto final: lo muestra, ya no pide confirmación y deja salir", async () => {
    const user = userEvent.setup();
    const { portal, onLeft } = show(model({ status: "finished", final: { points: 2000, position: 1 } }));
    expect(screen.getByText(/Terminaste en el puesto 1 con 2000 puntos/)).toBeInTheDocument();
    expect(portal.setLeaveWarning).toHaveBeenLastCalledWith(null);
    await user.click(screen.getByRole("button", { name: "Salir de la sala" }));
    await waitFor(() => expect(mocks.leaveRoom).toHaveBeenCalledWith("room-1"));
    await waitFor(() => expect(onLeft).toHaveBeenCalled());
  });

  it("sala cerrada por el anfitrión: lo dice y deja salir", () => {
    show(model({ status: "closed" }));
    expect(screen.getByText("La sala se cerró.")).toBeInTheDocument();
  });

  it("salir desde la espera pide confirmar y solo entonces sale", async () => {
    const user = userEvent.setup();
    const { onLeft } = show(model({ status: "lobby", position: 0 }));
    await user.click(screen.getByRole("button", { name: "Salir de la sala" }));
    expect(mocks.leaveRoom).not.toHaveBeenCalled();
    await user.click(screen.getAllByRole("button", { name: "Salir de la sala" }).at(-1)!);
    await waitFor(() => expect(mocks.leaveRoom).toHaveBeenCalledWith("room-1"));
    await waitFor(() => expect(onLeft).toHaveBeenCalled());
  });

  it("si el anfitrión se desconecta: 'La sala se cerró inesperadamente' con la opción de salir", async () => {
    const user = userEvent.setup();
    const { onLeft } = show(model({ status: "question", question, hostAway: true }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("La sala se cerró inesperadamente");
    expect(screen.queryByRole("button", { name: "Cerrar" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salir de la sala" }));
    await waitFor(() => expect(onLeft).toHaveBeenCalled());
  });

  it("si el anfitrión vuelve, el aviso desaparece", () => {
    show(model({ status: "question", question, hostAway: false }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("si la sala ya no existe lo dice y deja salir", async () => {
    const user = userEvent.setup();
    const { onLeft } = show(initialStudentRoom, new AppError("room_not_found", "Room not found."));
    expect(screen.getByText("La sala ya no está disponible.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salir" }));
    expect(onLeft).toHaveBeenCalled();
  });
});
