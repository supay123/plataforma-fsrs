import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { AppError } from "../../lib/api/errors";
import { GuestEntry } from "./GuestEntry";

const mocks = vi.hoisted(() => ({ checkGuestCode: vi.fn(), joinAsGuest: vi.fn() }));
vi.mock("./guest-api", () => mocks);

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><MemoryRouter><GuestEntry /></MemoryRouter></ModalProvider></ToastProvider></QueryClientProvider>);
}

describe("entrada de un invitado", () => {
  afterEach(cleanup);
  beforeEach(() => {
    mocks.checkGuestCode.mockReset().mockResolvedValue({ code: "AS3-KJ34" });
    mocks.joinAsGuest.mockReset().mockResolvedValue(undefined);
  });

  it("pide primero el código y luego solo el nombre", async () => {
    const user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText(/Ingresa el código/), "as3kj34");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    await user.type(await screen.findByLabelText("Tu nombre"), "  Lucía ");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(mocks.joinAsGuest).toHaveBeenCalledWith("AS3-KJ34", "Lucía");
  });

  it("si la sala no admite externos lo explica y no pide el nombre", async () => {
    mocks.checkGuestCode.mockRejectedValue(new AppError("guests_not_allowed", "No"));
    const user = userEvent.setup();
    show();
    await user.type(screen.getByLabelText(/Ingresa el código/), "as3kj34");
    await user.click(screen.getByRole("button", { name: "Conectar" }));
    expect(await screen.findByText("Esta sala no admite personas externas.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tu nombre")).not.toBeInTheDocument();
  });
});
