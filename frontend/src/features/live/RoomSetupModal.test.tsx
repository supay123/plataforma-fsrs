import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../lib/api/errors";
import type { LiveTopic } from "./api";
import { RoomSetupModal } from "./RoomSetupModal";

const mocks = vi.hoisted(() => ({ createRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), createRoom: mocks.createRoom }));

const topic: LiveTopic = { course_id: "c1", course_name: "Matemática", topic_id: "t1", topic_name: "Fracciones", question_count: 40 };

function open(onCancel = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RoomSetupModal topic={topic} onCancel={onCancel} /></QueryClientProvider>);
  return onCancel;
}

describe("RoomSetupModal", () => {
  afterEach(cleanup);
  beforeEach(() => { mocks.createRoom.mockReset().mockResolvedValue({}); });

  it("viene con 10 preguntas y sin límite de tiempo", () => {
    open();
    expect(screen.getByLabelText(/Número de preguntas/)).toHaveValue(10);
    expect(screen.queryByLabelText("Segundos por pregunta")).not.toBeInTheDocument();
  });

  it("abre la sala con los valores por defecto", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("button", { name: "Abrir sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalledWith({ topic_id: "t1", question_count: 10 }));
  });

  it("al activar el límite de tiempo propone 120 segundos y los envía", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("checkbox", { name: /Límite de tiempo por pregunta/ }));
    expect(screen.getByLabelText("Segundos por pregunta")).toHaveValue(120);
    await user.click(screen.getByRole("button", { name: "Abrir sala" }));
    await waitFor(() => expect(mocks.createRoom).toHaveBeenCalledWith({ topic_id: "t1", question_count: 10, timer_seconds: 120 }));
  });

  it("no deja pedir más preguntas de las que tiene el tema ni 0", async () => {
    const user = userEvent.setup();
    open();
    const count = screen.getByLabelText(/Número de preguntas/);
    await user.clear(count);
    await user.type(count, "41");
    await user.click(screen.getByRole("button", { name: "Abrir sala" }));
    expect(screen.getByText("Elige entre 1 y 40.")).toBeInTheDocument();
    await user.clear(count);
    await user.type(count, "0");
    await user.click(screen.getByRole("button", { name: "Abrir sala" }));
    expect(screen.getByText("Elige entre 1 y 40.")).toBeInTheDocument();
    expect(mocks.createRoom).not.toHaveBeenCalled();
  });

  it("muestra el error del servidor dentro del modal y lo deja abierto", async () => {
    const user = userEvent.setup();
    mocks.createRoom.mockImplementation(() => Promise.reject(new AppError("host_has_active_room", "Ya tienes una sala abierta.")));
    const onCancel = open();
    await user.click(screen.getByRole("button", { name: "Abrir sala" }));
    expect(await screen.findByText("Ya tienes una sala abierta.")).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
  });
});
