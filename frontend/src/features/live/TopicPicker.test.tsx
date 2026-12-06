import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TopicPicker } from "./TopicPicker";

const mocks = vi.hoisted(() => ({ listLiveTopics: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), listLiveTopics: mocks.listLiveTopics }));

function show(onSelect = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><TopicPicker onSelect={onSelect} /></QueryClientProvider>);
  return onSelect;
}

describe("TopicPicker", () => {
  afterEach(cleanup);
  beforeEach(() => { mocks.listLiveTopics.mockReset(); });

  it("agrupa los temas por curso y entrega el elegido", async () => {
    const user = userEvent.setup();
    const topics = [
      { course_id: "c1", course_name: "Matemática", topic_id: "t1", topic_name: "Fracciones", question_count: 40 },
      { course_id: "c1", course_name: "Matemática", topic_id: "t2", topic_name: "Álgebra", question_count: 1 },
      { course_id: "c2", course_name: "Historia", topic_id: "t3", topic_name: "Incas", question_count: 12 },
    ];
    mocks.listLiveTopics.mockResolvedValue(topics);
    const onSelect = show();
    expect(await screen.findByRole("heading", { name: "Matemática" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Historia" })).toBeInTheDocument();
    expect(screen.getByText("1 pregunta")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Incas/ }));
    expect(onSelect).toHaveBeenCalledWith(topics[2]);
  });

  it("explica cuando el grupo no tiene temas con preguntas", async () => {
    mocks.listLiveTopics.mockResolvedValue([]);
    show();
    expect(await screen.findByText(/Tu grupo todavía no tiene temas con preguntas/)).toBeInTheDocument();
  });

  it("muestra un esqueleto mientras carga", () => {
    mocks.listLiveTopics.mockReturnValue(new Promise(() => undefined));
    show();
    expect(screen.getByRole("status", { name: "Cargando temas" })).toBeInTheDocument();
  });
});
