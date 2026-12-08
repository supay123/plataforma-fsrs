import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModalProvider } from "../../components/ui/modal";
import { chooseSelectValue } from "../../components/ui/select-test-helpers";
import { ToastProvider } from "../../components/ui/toast";
import { PromotionManagement } from "./PromotionManagement";

const mocks = vi.hoisted(() => ({ listColleges: vi.fn(), listPromotions: vi.fn(), getPromotionCatalog: vi.fn(), createPromotion: vi.fn() }));
vi.mock("../colleges/api", () => ({ listColleges: mocks.listColleges }));
vi.mock("./api", () => ({ listPromotions: mocks.listPromotions, getPromotionCatalog: mocks.getPromotionCatalog, createPromotion: mocks.createPromotion, updatePromotion: vi.fn(), deletePromotion: vi.fn() }));

const catalog = (prefix: string) => [{ id: `${prefix}-grupo`, name: `Grupo ${prefix}`, courses: [{ id: `${prefix}-curso`, name: `Curso ${prefix}`, topics: [{ id: `${prefix}-tema`, name: `Tema ${prefix}`, question_count: 4 }] }] }];

describe("PromotionManagement", () => {
  afterEach(cleanup);
  beforeEach(() => {
    mocks.listColleges.mockReset().mockResolvedValue([{ id: "real", code: "SAN-JOSE", name: "San José", is_active: true }, { id: "demo", code: "CHANCON-DEMO", name: "Demo", is_active: true }]);
    mocks.listPromotions.mockReset().mockResolvedValue([]);
    mocks.getPromotionCatalog.mockReset().mockImplementation((collegeId: string) => Promise.resolve(catalog(collegeId)));
    mocks.createPromotion.mockReset().mockResolvedValue({});
  });

  async function openForm() {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><ToastProvider><ModalProvider><PromotionManagement /></ModalProvider></ToastProvider></QueryClientProvider>);
    await user.click(await screen.findByRole("button", { name: "Nueva promoción" }));
    return user;
  }

  const selector = (name: string) => screen.getByRole("combobox", { name });
  const chooseDemoTopic = async (user: ReturnType<typeof userEvent.setup>) => {
    await waitFor(() => expect(selector("Grupo")).toBeEnabled());
    await chooseSelectValue(user, selector("Grupo"), "demo-grupo");
    await chooseSelectValue(user, selector("Curso"), "demo-curso");
    await chooseSelectValue(user, selector("Tema"), "demo-tema");
  };

  it("parte de la institución demo y desbloquea grupo, curso y tema en orden", async () => {
    const user = await openForm();
    await waitFor(() => expect(selector("Institución")).toHaveTextContent("Demo"));
    await waitFor(() => expect(selector("Grupo")).toBeEnabled());
    expect(selector("Curso")).toBeDisabled();
    await chooseSelectValue(user, selector("Institución"), "real");
    await waitFor(() => expect(selector("Grupo")).toBeEnabled());
    await chooseSelectValue(user, selector("Grupo"), "real-grupo");
    expect(selector("Curso")).toBeEnabled();
    expect(selector("Tema")).toBeDisabled();
    expect(mocks.getPromotionCatalog).toHaveBeenLastCalledWith("real");
  });

  it("oculta la cantidad de preguntas y usa las que tenga el tema si son menos de 10", async () => {
    const user = await openForm();
    await chooseDemoTopic(user);
    await user.type(screen.getByLabelText("Nombre de la promoción"), "Verano");
    await user.type(screen.getByLabelText("Precio de la suscripción (S/)"), "20");
    expect(screen.queryByLabelText(/Cantidad de preguntas/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Crear promoción" }));
    await waitFor(() => expect(mocks.createPromotion).toHaveBeenCalledWith(expect.objectContaining({ college_id: "demo", topic_id: "demo-tema", question_count: 4 })));
  });
});
