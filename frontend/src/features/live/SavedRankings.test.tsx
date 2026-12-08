import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { ToastProvider } from "../../components/ui/toast";
import type { SavedRanking } from "./api";
import { SavedRankingDetail } from "./SavedRankingDetail";
import { SavedRankingsList } from "./SavedRankingsList";

const mocks = vi.hoisted(() => ({ listSavedRankings: vi.fn(), getSavedRanking: vi.fn(), deleteSavedRanking: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), listSavedRankings: mocks.listSavedRankings, getSavedRanking: mocks.getSavedRanking, deleteSavedRanking: mocks.deleteSavedRanking }));

const saved: SavedRanking = { id: "r1", room_code: "AS3-KJ34", topic_name: "Fracciones", question_count: 10, timer_seconds: null, player_count: 3, created_at: "2026-12-02T15:00:00Z" };
const wrap = (ui: React.ReactNode) => { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); render(<QueryClientProvider client={client}><ToastProvider><ModalProvider>{ui}</ModalProvider></ToastProvider></QueryClientProvider>); };

describe("SavedRankingsList", () => {
  afterEach(cleanup);
  beforeEach(() => { mocks.listSavedRankings.mockReset(); mocks.getSavedRanking.mockReset(); mocks.deleteSavedRanking.mockReset(); });

  it("lista los resultados anteriores y abre el elegido", async () => {
    const user = userEvent.setup();
    mocks.listSavedRankings.mockResolvedValue([saved, { ...saved, id: "r2", topic_name: "Álgebra", player_count: 1, question_count: 1 }]);
    const onOpen = vi.fn();
    wrap(<SavedRankingsList onOpen={onOpen} />);
    expect(await screen.findByRole("region", { name: "Resultados anteriores" })).toBeInTheDocument();
    expect(screen.getByText(/3 estudiantes · 10 preguntas/)).toBeInTheDocument();
    expect(screen.getByText(/1 estudiante · 1 pregunta$/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Álgebra/ }));
    expect(onOpen).toHaveBeenCalledWith("r2");
  });

  it("elimina un resultado solo tras confirmar en el modal", async () => {
    const user = userEvent.setup();
    mocks.listSavedRankings.mockResolvedValue([saved]);
    mocks.deleteSavedRanking.mockResolvedValue({ status: "deleted" });
    wrap(<SavedRankingsList onOpen={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Eliminar resultado de Fracciones" }));
    expect(mocks.deleteSavedRanking).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Eliminar" }));
    await vi.waitFor(() => expect(mocks.deleteSavedRanking).toHaveBeenCalledWith("r1"));
  });

  it("sin resultados muestra un mensaje", async () => {
    mocks.listSavedRankings.mockResolvedValue([]);
    wrap(<SavedRankingsList onOpen={vi.fn()} />);
    await vi.waitFor(() => expect(mocks.listSavedRankings).toHaveBeenCalled());
    expect(await screen.findByText("Aún no tienes resultados guardados.")).toBeInTheDocument();
  });

  it("muestra un esqueleto mientras carga", () => {
    mocks.listSavedRankings.mockReturnValue(new Promise(() => undefined));
    wrap(<SavedRankingsList onOpen={vi.fn()} />);
    expect(screen.getByRole("status", { name: "Cargando resultados anteriores" })).toBeInTheDocument();
  });
});

describe("SavedRankingDetail", () => {
  afterEach(cleanup);
  beforeEach(() => { mocks.getSavedRanking.mockReset(); });

  it("muestra el podio completo sin animación y permite volver", async () => {
    const user = userEvent.setup();
    mocks.getSavedRanking.mockResolvedValue({ ranking: saved, entries: [{ position: 1, is_guest: false, display_name: "Ana P. B.", points: 2000, correct_count: 2 }, { position: 2, is_guest: false, display_name: "Carla P. B.", points: 1000, correct_count: 1 }, { position: 3, is_guest: false, display_name: "Beto P. B.", points: 0, correct_count: 0 }, { position: 4, is_guest: false, display_name: "Diego P. B.", points: 0, correct_count: 0 }] });
    const onBack = vi.fn();
    wrap(<SavedRankingDetail rankingId="r1" onBack={onBack} />);
    expect(await screen.findByRole("heading", { name: "Fracciones" })).toBeInTheDocument();
    expect(screen.getByText(/Código AS3-KJ34 · 3 estudiantes/)).toBeInTheDocument();
    for (const name of ["Ana P. B.", "Carla P. B.", "Beto P. B.", "Diego P. B."]) expect(screen.getByText(name)).toBeInTheDocument();
    expect(mocks.getSavedRanking).toHaveBeenCalledWith("r1");
    await user.click(screen.getByRole("button", { name: "Volver" }));
    expect(onBack).toHaveBeenCalled();
  });
});
