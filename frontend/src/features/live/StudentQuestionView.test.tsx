import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveQuestion } from "./api";
import { StudentQuestionView } from "./StudentQuestionView";

const question: LiveQuestion = { position: 2, statement: "¿Cuánto es 1/2 + 1/2?", options: { A: "Medio", B: "Uno", C: "Dos", D: "Cero" } };
const show = (props: Partial<Parameters<typeof StudentQuestionView>[0]> = {}) => {
  const onAnswer = vi.fn();
  render(<StudentQuestionView question={question} questionCount={5} timerSeconds={null} startsAt={null} endsAt={null} onAnswer={onAnswer} {...props} />);
  return onAnswer;
};

describe("StudentQuestionView", () => {
  afterEach(cleanup);

  it("muestra la pregunta con sus cuatro alternativas", () => {
    show();
    expect(screen.getByText("Pregunta 2 de 5")).toBeInTheDocument();
    expect(screen.getByText(/¿Cuánto es/)).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(4);
    expect(screen.getByRole("button", { name: /Alternativa B:\s*Uno/ })).toBeInTheDocument();
  });

  it("los primeros segundos muestra solo la pregunta con un mensaje y sin alternativas", () => {
    show({ startsAt: Date.now() + 4800 });
    expect(screen.getByText("Preparado")).toBeInTheDocument();
    expect(screen.getByText(/¿Cuánto es/)).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("al elegir una alternativa avisa cuál fue", async () => {
    const user = userEvent.setup();
    const onAnswer = show();
    await user.click(screen.getByRole("button", { name: /Alternativa C:\s*Dos/ }));
    expect(onAnswer).toHaveBeenCalledWith("C");
  });

  it("sin timer no muestra cuenta regresiva", () => {
    show();
    expect(screen.queryByText(/Quedan/)).not.toBeInTheDocument();
  });

  it("con timer muestra los segundos que quedan", () => {
    show({ timerSeconds: 30, endsAt: Date.now() + 20_000 });
    expect(screen.getByText(/Quedan (19|20) s/)).toBeInTheDocument();
    expect(screen.getAllByRole("button").every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
  });

  it("al acabarse el tiempo desactiva las alternativas y lo dice", () => {
    show({ timerSeconds: 30, endsAt: Date.now() - 1000 });
    expect(screen.getByText("Se acabó el tiempo")).toBeInTheDocument();
    expect(screen.getByText(/Espera a que se muestren los resultados/)).toBeInTheDocument();
    expect(screen.getAllByRole("button").every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
  });
});
