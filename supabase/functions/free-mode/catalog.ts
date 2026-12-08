import { json } from "../_shared/errors.ts";
import { buildCatalog } from "../_shared/free-mode.ts";
import { demoCollegeId } from "../_shared/demo-college.ts";
import { loadCatalogSource } from "../_shared/free-mode-catalog.ts";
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
  const source = await loadCatalogSource(context, await demoCollegeId(context));
  return json({ groups: buildCatalog(source) });
}
