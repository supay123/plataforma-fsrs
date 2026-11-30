import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "../../lib/api/errors";
import { ModalProvider } from "../../components/ui/modal";
import { PromotionPage } from "./PromotionPage";

const mocks = vi.hoisted(() => ({ getPromotionStatus: vi.fn(), startPromotionAttempt: vi.fn(), finishPromotionAttempt: vi.fn() }));
vi.mock("../../features/promotions/api", () => mocks);
vi.mock("../../features/sessions/PracticeMascot", () => ({ PracticeMascot: () => null }));

const status = { state: "ready", question_count: 2, minimum_score: null, attempts_left: 1, correct_count: null, price_soles: null, claim_code: null };
const question = (id: string) => ({ id, statement: `Pregunta ${id}`, option_a: "a", option_b: "b", option_c: "c", option_d: "d", correct_option: "A", explanation: null });

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><ModalProvider><MemoryRouter initialEntries={["/promocion/p1"]}><Routes><Route path="/promocion/:promotionId" element={<PromotionPage />} /></Routes></MemoryRouter></ModalProvider></QueryClientProvider>);
}

describe("PromotionPage", () => {
  afterEach(cleanup);
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.startPromotionAttempt.mockResolvedValue({ questions: [question("q1"), question("q2")] });
  });

  it("starts the test when the device has not tried yet", async () => {
    mocks.getPromotionStatus.mockResolvedValue(status);
    renderPage();
    expect(await screen.findByText("Pregunta 1 de 2")).toBeInTheDocument();
  });

  it("shows the prize with the WhatsApp claim link to a winner who reloads", async () => {
    mocks.getPromotionStatus.mockResolvedValue({ ...status, state: "won", correct_count: 2, price_soles: 12.9, claim_code: "FTG-GSE" });
    renderPage();
    const link = await screen.findByRole("link", { name: "Reclamar por WhatsApp" });
    expect(link).toHaveAttribute("href", expect.stringContaining("https://wa.me/51942722127?text="));
    expect(mocks.startPromotionAttempt).not.toHaveBeenCalled();
  });

  it("offers another try when the minimum was missed and attempts remain", async () => {
    mocks.getPromotionStatus.mockResolvedValue({ ...status, state: "retry", minimum_score: 2, correct_count: 1, attempts_left: 1 });
    renderPage();
    expect(await screen.findByRole("button", { name: "Intentar de nuevo" })).toBeInTheDocument();
  });

  it("encourages when the attempts ran out", async () => {
    mocks.getPromotionStatus.mockResolvedValue({ ...status, state: "exhausted", minimum_score: 2, correct_count: 1, attempts_left: 0 });
    renderPage();
    expect(await screen.findByText("No te desanimes")).toBeInTheDocument();
  });

  it("says the link is unavailable when it does not exist", async () => {
    mocks.getPromotionStatus.mockRejectedValue(new AppError("promotion_not_found", "Promotion not found."));
    renderPage();
    expect(await screen.findByText("Este link ya no está disponible")).toBeInTheDocument();
  });
});
