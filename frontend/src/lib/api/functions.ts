import { supabase } from "../supabase/client";
import { normalizeError } from "./errors";

/** Sin respuesta en este tiempo se aborta y se muestra el error, en vez de dejar la pantalla cargando para siempre. */
const FUNCTION_TIMEOUT_MILLISECONDS = 30_000;

export async function invokeFunction<TResponse, TBody extends object>(name: string, body: TBody, options: { method?: "GET" | "POST" | "PUT" | "DELETE" } = {}): Promise<TResponse> {
  const method = options.method ?? "POST";
  const { data, error } = await supabase.functions.invoke<TResponse>(name, {
    method,
    body: method === "GET" || method === "DELETE" ? undefined : body,
    timeout: FUNCTION_TIMEOUT_MILLISECONDS,
    headers: { "x-client-request-id": crypto.randomUUID() },
  });
  if (error) throw await normalizeError(error);
  if (data === null) throw new Error(`La función ${name} no devolvió datos.`);
  return data;
}
