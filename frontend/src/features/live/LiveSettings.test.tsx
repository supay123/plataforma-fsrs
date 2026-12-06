import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import { DEFAULT_LIVE_SETTINGS } from "./api";
import { LiveSettings } from "./LiveSettings";

const mocks = vi.hoisted(() => ({ getLiveSettings: vi.fn(), saveLiveSettings: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), ...mocks }));

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><LiveSettings college={{ id: "c1", name: "Colegio Uno" }} /></ModalProvider></ToastProvider></QueryClientProvider>);
}

describe("LiveSettings", () => {
  afterEach(cleanup);
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.getLiveSettings.mockResolvedValue({ college_id: "c1", ...DEFAULT_LIVE_SETTINGS });
    mocks.saveLiveSettings.mockResolvedValue({});
  });

  it("viene desactivado, con alerta en 30, máximo en 60 y la nota del plan gratuito", async () => {
    renderTab();
    expect(await screen.findByRole("switch", { name: /Activar modo en vivo/ })).not.toBeChecked();
    expect(screen.getByLabelText(/Alumnos para avisar de posible lag/)).toHaveValue(30);
    expect(screen.getByLabelText(/Máximo de alumnos por sala/)).toHaveValue(60);
    expect(screen.getByText(/Límite del plan gratuito de Supabase/)).toBeInTheDocument();
    expect(screen.getByText(/3 salas llenas/)).toBeInTheDocument();
  });

  it("guarda lo editado solo tras confirmar el aviso", async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(await screen.findByRole("switch", { name: /Activar modo en vivo/ }));
    const maxStudents = screen.getByLabelText(/Máximo de alumnos por sala/);
    await user.clear(maxStudents);
    await user.type(maxStudents, "90");
    await user.click(screen.getByRole("button", { name: "Guardar modo en vivo" }));
    expect(mocks.saveLiveSettings).not.toHaveBeenCalled();
    expect(screen.getByText(/toda la institución Colegio Uno/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mocks.saveLiveSettings).toHaveBeenCalledWith("c1", { ...DEFAULT_LIVE_SETTINGS, enabled: true, max_students: 90 }));
  });

  it("no deja guardar un puntaje que no es múltiplo de 10", async () => {
    const user = userEvent.setup();
    renderTab();
    const maxPoints = await screen.findByLabelText(/Puntaje máximo por pregunta/);
    await user.clear(maxPoints);
    await user.type(maxPoints, "995");
    expect(screen.getByText("Debe ser múltiplo de 10.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar modo en vivo" })).toBeDisabled();
  });
});
