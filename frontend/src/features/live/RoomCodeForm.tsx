import { useState, type FormEvent } from "react";
import { Button, Field, Input } from "../../components/ui";
import { formatCodeInput, isCompleteCode } from "./live-code";

/** El campo para escribir el código de la sala (3 letras o dígitos, un guion y 4 más) y el botón para conectarse. */
export function RoomCodeForm({ pending, onSubmit }: { pending: boolean; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState("");
  const submit = (event: FormEvent) => { event.preventDefault(); if (isCompleteCode(code) && !pending) onSubmit(code); };

  return <form onSubmit={submit} className="grid gap-5" noValidate>
    <Field label="Ingresa el código que se te proporciona" hint="Son 3 letras o números, un guion y 4 más. Por ejemplo, AS3-KJ34.">
      <Input value={code} onChange={(event) => setCode(formatCodeInput(event.target.value))} placeholder="AAA-1234" inputMode="text" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={8}
        className="type-display text-center text-3xl tracking-widest" />
    </Field>
    <Button disabled={!isCompleteCode(code) || pending}>{pending ? "Conectando…" : "Conectar"}</Button>
  </form>;
}
