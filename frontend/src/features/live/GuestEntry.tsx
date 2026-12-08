import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button, Field, Input } from "../../components/ui";
import { useCurtain } from "../../components/ui/curtain-context";
import { checkGuestCode, joinAsGuest } from "./guest-api";
import { RoomCodeForm } from "./RoomCodeForm";
import { useJoinProblem } from "./use-join-problem";

const MAX_NAME_LENGTH = 20;

/** Entrada de un externo: primero el código de la sala y luego solo su nombre. */
export function GuestEntry() {
  const explain = useJoinProblem();
  const [code, setCode] = useState<string | null>(null);
  const [name, setName] = useState("");
  const check = useMutation({ mutationFn: (value: string) => checkGuestCode(value), onSuccess: (accepted) => setCode(accepted.code), onError: explain });
  const join = useMutation({
    mutationFn: () => joinAsGuest(code!, name.trim()),
    onError: async (error) => { if (await explain(error) !== "name_taken") setCode(null); },
  });
  useCurtain(join.isPending);
  const submitName = (event: FormEvent) => { event.preventDefault(); if (name.trim() && !join.isPending) join.mutate(); };

  if (code === null) return <>
    <h1 className="type-display mb-6 text-2xl">Entrar a una sala en vivo</h1>
    <RoomCodeForm pending={check.isPending} onSubmit={(value) => check.mutate(value)} />
  </>;

  return <>
    <h1 className="type-display text-2xl">¿Cómo te llamas?</h1>
    <p className="mt-2 text-sm text-fg-muted">Así te verán en la sala {code}.</p>
    <form onSubmit={submitName} className="mt-6 grid gap-5" noValidate>
      <Field label="Tu nombre"><Input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={MAX_NAME_LENGTH} autoComplete="off" className="text-center text-xl" /></Field>
      <Button disabled={!name.trim() || join.isPending}>{join.isPending ? "Entrando…" : "Entrar"}</Button>
      <button type="button" className="text-sm font-semibold text-primary-text hover:text-fg" onClick={() => setCode(null)}>Usar otro código</button>
    </form>
  </>;
}
