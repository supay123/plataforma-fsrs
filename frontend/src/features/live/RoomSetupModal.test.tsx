import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AppError } from "../../lib/api/errors";
import type { LiveTopic } from "./api";
import { RoomSetupModal } from "./RoomSetupModal";

const mocks = vi.hoisted(() => ({ createRoom: vi.fn(), closeRoom: vi.fn(), getCurrentRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), createRoom: mocks.createRoom, closeRoom: mocks.closeRoom, getCurrentRoom: mocks.getCurrentRoom }));

const topic: LiveTopic = { course_id: "c1", course_name: "Matemática", topic_id: "t1", topic_name: "Fracciones", question_count: 40 };

function open(onCancel = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={client}><RoomSetupModal topic={topic} onCancel={onCancel} /></QueryClientProvider></MemoryRouter>);
  return onCancel;
}

describe("RoomSetupModal", () => {
  afterEach(cleanup);
  let roomTab: { location: { href: string }; close: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    mocks.createRoom.mockReset().mockResolvedValue({});
    mocks.closeRoom.mockReset().mockResolvedValue({ status: "closed" });
    mocks.getCurrentRoom.mockReset().mockResolvedValue(null);
    roomTab = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(roomTab as unknown as Window);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("viene con 10 preguntas y sin límite de tiempo", () => {
    open();
    expect(screen.getByLabelText(/Número de preguntas/)).toHaveValue(10);
    expect(screen.queryByLabelText("Segundos por pregunta")).not.toBeInTheDocument();
  });

  it("crea la sala con los valores por defecto y la abre en otra pestaña", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalledWith({ topic_id: "t1", question_count: 10 }));
    await waitFor(() => expect(roomTab.location.href).toBe("/anfitrion/sala"));
  });

  it("si ya hay una sala abierta avisa que se cerrará y la cierra antes de crear la nueva", async () => {
    const user = userEvent.setup();
    mocks.getCurrentRoom.mockResolvedValue({ id: "vieja", code: "AAA-BBBB", topic_name: "Álgebra" });
    open();
    expect(await screen.findByText(/la anterior se cerrará/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalled());
    expect(mocks.closeRoom).toHaveBeenCalledWith("vieja");
  });

  it("al activar el límite de tiempo propone 120 segundos y los envía", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("checkbox", { name: /Límite de tiempo por pregunta/ }));
    expect(screen.getByLabelText("Segundos por pregunta")).toHaveValue(120);
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalledWith({ topic_id: "t1", question_count: 10, timer_seconds: 120 }));
  });

  it("no deja pedir más preguntas de las que tiene el tema ni 0", async () => {
    const user = userEvent.setup();
    open();
    const count = screen.getByLabelText(/Número de preguntas/);
    await user.clear(count);
    await user.type(count, "41");
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(screen.getByText("Elige entre 1 y 40.")).toBeInTheDocument();
    await user.clear(count);
    await user.type(count, "0");
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(screen.getByText("Elige entre 1 y 40.")).toBeInTheDocument();
    expect(mocks.createRoom).not.toHaveBeenCalled();
  });

  it("muestra el error del servidor dentro del modal y lo deja abierto", async () => {
    const user = userEvent.setup();
    mocks.createRoom.mockImplementation(() => Promise.reject(new AppError("host_has_active_room", "Ya tienes una sala abierta.")));
    const onCancel = open();
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(await screen.findByText("Ya tienes una sala abierta.")).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    expect(roomTab.close).toHaveBeenCalled();
  });
});
