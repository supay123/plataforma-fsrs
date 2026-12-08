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

const topic: LiveTopic = { topic_id: "t1", topic_name: "Fracciones", question_count: 40 };

function open(onCancel = vi.fn(), savedRoom?: object) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  if (savedRoom) client.setQueryData(["live-current-room"], savedRoom);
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

  const formReady = () => screen.findByLabelText(/Número de preguntas/);

  it("mientras comprueba si hay una sala abierta muestra un esqueleto y no deja crear", async () => {
    let answer: (room: null) => void = () => undefined;
    mocks.getCurrentRoom.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    open();
    expect(screen.getByRole("status", { name: "Cargando" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Número de preguntas/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear sala" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled();
    answer(null);
    expect(await formReady()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear sala" })).toBeEnabled();
  });

  it("viene con 10 preguntas y sin límite de tiempo", async () => {
    open();
    expect(await formReady()).toHaveValue(10);
    expect(screen.queryByLabelText("Segundos por pregunta")).not.toBeInTheDocument();
  });

  it("crea la sala con los valores por defecto y la abre en otra pestaña", async () => {
    const user = userEvent.setup();
    open();
    await formReady();
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalledWith({ topic_id: "t1", question_count: 10, allow_guests: true }));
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

  it("no avisa de una sala que ya se cerró en otra pestaña, aunque esta la recuerde", async () => {
    const user = userEvent.setup();
    open(vi.fn(), { id: "cerrada", code: "SRB-B6BV", topic_name: "Historia" });
    expect(screen.queryByText(/la anterior se cerrará/)).not.toBeInTheDocument();
    await formReady();
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalled());
    expect(screen.queryByText(/la anterior se cerrará/)).not.toBeInTheDocument();
    expect(mocks.closeRoom).not.toHaveBeenCalled();
  });

  it("al activar el límite de tiempo propone 120 segundos y los envía", async () => {
    const user = userEvent.setup();
    open();
    await formReady();
    await user.click(screen.getByRole("checkbox", { name: /Límite de tiempo por pregunta/ }));
    expect(screen.getByLabelText("Segundos por pregunta")).toHaveValue(120);
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalledWith({ topic_id: "t1", question_count: 10, allow_guests: true, timer_seconds: 120 }));
  });

  it("no deja pedir más preguntas de las que tiene el tema ni 0", async () => {
    const user = userEvent.setup();
    open();
    await formReady();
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
    await formReady();
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(await screen.findByText("Ya tienes una sala abierta.")).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    expect(roomTab.close).toHaveBeenCalled();
  });
});
