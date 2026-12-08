import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIVE_TIPS } from "./live-tips";
import { StudentAnsweredView, StudentClosedView, StudentFinalView, StudentResultView, StudentWaitingView } from "./StudentRoomViews";

const answered = { option: "B" as const, question: { position: 1, statement: "¿Cuánto?", options: { A: "Uno", B: "Dos", C: "Tres", D: "Cuatro" } } };

describe("pantallas del estudiante", () => {
  afterEach(cleanup);

  it("espera: el mensaje, un consejo para responder rápido y bien y la salida", async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();
    render(<StudentWaitingView mood="happy" onLeave={onLeave} leaving={false} />);
    expect(screen.queryByText(/Espera a que el dueño de la sala le dé a empezar/)).not.toBeInTheDocument();
    expect(screen.getByText("Consejo")).toBeInTheDocument();
    const tip = screen.getByText("Consejo").parentElement!.textContent!.replace("Consejo", "");
    expect(LIVE_TIPS).toContain(tip);
    await user.click(screen.getByRole("button", { name: "Salir de la sala" }));
    expect(onLeave).toHaveBeenCalled();
  });

  it("ya respondió: dice qué eligió y que espere a que la pregunta finalice", () => {
    render(<StudentAnsweredView option="B" position={2} />);
    expect(screen.getByText(/Elegiste la B\. Espera a que la pregunta finalice para ver tus resultados\./)).toBeInTheDocument();
    expect(screen.queryByText("Consejo")).not.toBeInTheDocument();
  });

  it("respondió pero no alcanzó a enviarse: no inventa una alternativa", () => {
    render(<StudentAnsweredView option={null} position={2} />);
    expect(screen.queryByText(/Elegiste/)).not.toBeInTheDocument();
    expect(screen.getByText(/Espera a que la pregunta finalice/)).toBeInTheDocument();
  });

  it("acertó: lo celebra con los puntos ganados, sus puntos totales y su puesto", () => {
    render(<StudentResultView position={1} {...answered} result={{ is_correct: true, points_earned: 980, total_points: 1980, position: 3, time_expired: false }} />);
    expect(screen.getByText(/¡Respondiste bien! \+980 puntos/)).toBeInTheDocument();
    expect(screen.getByLabelText("Tienes 1980 puntos")).toBeInTheDocument();
    expect(screen.getByLabelText("Vas en el puesto 3")).toBeInTheDocument();
  });

  it("falló: lo anima y muestra +0 puntos", () => {
    render(<StudentResultView position={1} {...answered} result={{ is_correct: false, points_earned: 0, total_points: 500, position: 2, time_expired: false }} />);
    expect(screen.getByText(/Qué mal, ya lo vas a conseguir\. \+0 puntos/)).toBeInTheDocument();
    expect(screen.getByLabelText("Tienes 500 puntos")).toBeInTheDocument();
    expect(screen.getByLabelText("Vas en el puesto 2")).toBeInTheDocument();
  });

  it("muestra solo la alternativa elegida, en verde o rojo, sin revelar la correcta", () => {
    render(<StudentResultView position={1} {...answered} result={{ is_correct: false, points_earned: 0, total_points: 0, position: 2, time_expired: false }} />);
    expect(screen.getByText("Dos")).toBeInTheDocument();
    expect(screen.getByLabelText("Incorrecta")).toBeInTheDocument();
    expect(screen.getByTestId("result-glow")).toHaveAttribute("data-result", "wrong");
    expect(screen.queryByText("Uno")).not.toBeInTheDocument();
  });

  it.each([[true, "Se acabó el tiempo"], [false, "No respondiste"]])("sin respuesta (tiempo agotado: %s) lo dice y no hay resplandor", (timeExpired, message) => {
    render(<StudentResultView position={1} {...answered} option={null} result={{ is_correct: false, points_earned: 0, total_points: 0, position: 2, time_expired: timeExpired }} />);
    expect(screen.getByText(new RegExp(message))).toBeInTheDocument();
    expect(screen.queryByTestId("result-glow")).not.toBeInTheDocument();
  });

  it("nunca dice cuántos estudiantes hay en la sala", () => {
    render(<StudentResultView position={1} {...answered} result={{ is_correct: true, points_earned: 100, total_points: 100, position: 4, time_expired: false }} />);
    expect(screen.queryByText(/de \d+ estudiantes|participantes|\/ ?\d+/i)).not.toBeInTheDocument();
  });

  it("con 1 punto usa el singular", () => {
    render(<StudentResultView position={1} {...answered} result={{ is_correct: true, points_earned: 1, total_points: 1, position: 1, time_expired: false }} />);
    expect(screen.getByText(/\+1 punto$/)).toBeInTheDocument();
  });

  it("puesto final dentro del podio: lo celebra", () => {
    render(<StudentFinalView final={{ points: 2000, position: 2 }} onLeave={vi.fn()} leaving={false} />);
    expect(screen.getByText(/¡Muy bien! Terminaste en el puesto 2 con 2000 puntos\./)).toBeInTheDocument();
    expect(screen.getByLabelText("Puesto 2")).toBeInTheDocument();
  });

  it("puesto final fuera del podio: lo dice sin exagerar", () => {
    render(<StudentFinalView final={{ points: 100, position: 7 }} onLeave={vi.fn()} leaving={false} />);
    expect(screen.getByText(/Terminaste en el puesto 7 con 100 puntos\./)).toBeInTheDocument();
    expect(screen.queryByText(/¡Muy bien!/)).not.toBeInTheDocument();
  });

  it("sala cerrada: ofrece salir", async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();
    render(<StudentClosedView onLeave={onLeave} leaving={false} />);
    expect(screen.getByText("La sala se cerró.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salir de la sala" }));
    expect(onLeave).toHaveBeenCalled();
  });
});
