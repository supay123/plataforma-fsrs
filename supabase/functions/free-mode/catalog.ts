import { json } from "../_shared/errors.ts";
import { buildCatalog } from "../_shared/free-mode.ts";
import { loadDemoCatalogSource } from "../_shared/free-mode-catalog.ts";
import type { EdgeContext } from "../_shared/types.ts";

/**
 * GET /free-mode/catalog
 * Grupos (profesores) de la institución demo con sus cursos y temas, para los
 * tres selectores en cascada. Solo salen los temas con preguntas suficientes.
 */
export async function getCatalog(
  _request: Request,
  context: EdgeContext,
): Promise<Response> {
  return json({ groups: buildCatalog(await loadDemoCatalogSource(context)) });
}
