import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { AppError } from "../../lib/api/errors";
import type { RoomSummary } from "./api";
import { JoinRoomForm } from "./JoinRoomForm";

const mocks = vi.hoisted(() => ({ joinRoom: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), joinRoom: mocks.joinRoom }));

const room = { id: "r1", code: "AS3-KJ34" } as RoomSummary;
function show() {
  const onJoined = vi.fn(); const onAlreadyInRoom = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><JoinRoomForm onJoined={onJoined} onAlreadyInRoom={onAlreadyInRoom} /></ModalProvider></ToastProvider></QueryClientProvider>);
  return { onJoined, onAlreadyInRoom };
}
const field = () => screen.getByLabelText(/Ingresa el código que se te proporciona/);

describe("JoinRoomForm", () => {
  afterEach(cleanup);
  beforeEach(() => { mocks.joinRoom.mockReset(); mocks.joinRoom.mockResolvedValue({ room, rejoined: false }); });

  it("pide el código y no deja conectar hasta que está completo", async () => {
    const user = userEvent.setup();
    show();
    expect(screen.getByRole("button", { name: "Conectar" })).toBeDisabled();
    await user.type(field(), "as3kj3");
    expect(screen.getByRole("button", { name: "Conectar" })).toBeDisabled();
    await user.type(field(), "4");
    expect(screen.getByRole("button", { name: "Conectar" })).toBeEnabled();
  });

  it("pone el guion solo, las mayúsculas y recorta lo que sobra", async () => {
    const user = userEvent.setup();
    show();
    await user.type(field(), "as3kj34999");
    expect(field()).toHaveValue("AS3-KJ34");
  });

  it("acepta un código pegado con guion y minúsculas", async () => {
    const user = userEvent.setup();
    show();
    await user.click(field());
    await user.paste("as3-kj34");
    expect(field()).toHaveValue("AS3-KJ34");
  });

  it("conecta con el código completo y avisa a quien lo usa", async () => {
    const user = userEvent.setup();
    const { onJoined } = show();
    await user.type(field(), "AS3KJ34");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    await waitFor(() => expect(mocks.joinRoom).toHaveBeenCalledWith("AS3-KJ34"));
    await waitFor(() => expect(onJoined).toHaveBeenCalledWith(room));
  });

  it.each([
    ["room_not_found", "Código no encontrado", /no existe o está mal escrito/],
    ["room_started", "No puedes entrar", /ya empezó y ya no es posible ingresar/],
    ["not_in_group", "No puedes entrar", /es de otro grupo/],
  ])("si el servidor responde %s muestra un modal que lo explica", async (code, title, body) => {
    const user = userEvent.setup();
    mocks.joinRoom.mockRejectedValue(new AppError(code, "mensaje del servidor"));
    const { onJoined } = show();
    await user.type(field(), "AS3KJ34");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(title);
    expect(screen.getByRole("dialog")).toHaveTextContent(body);
    expect(onJoined).not.toHaveBeenCalled();
  });

  it("si ya está en otra sala lo explica y recarga su sala actual", async () => {
    const user = userEvent.setup();
    mocks.joinRoom.mockRejectedValue(new AppError("already_in_other_room", "x"));
    const { onAlreadyInRoom } = show();
    await user.type(field(), "AS3KJ34");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Ya estás en otra sala");
    expect(onAlreadyInRoom).toHaveBeenCalled();
  });

  it("un error inesperado se avisa con un mensaje, no con un modal", async () => {
    const user = userEvent.setup();
    mocks.joinRoom.mockRejectedValue(new AppError("network_error", "No se pudo conectar con el servicio."));
    show();
    await user.type(field(), "AS3KJ34");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    expect(await screen.findByText("No se pudo conectar con el servicio.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
