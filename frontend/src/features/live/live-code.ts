/** El código de una sala tiene 3 letras o dígitos, un guion y 4 más (por ejemplo AS3-KJ34). */
export const LIVE_CODE_LENGTH = 7;

/**
 * Da forma al código mientras se escribe o se pega: mayúsculas, sin caracteres que no sean letras o dígitos, y el guion
 * puesto solo después de la tercera. El guion no aparece hasta que hay una cuarta (así se puede borrar sin pelear con él).
 */
export function formatCodeInput(raw: string): string {
  const characters = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, LIVE_CODE_LENGTH);
  return characters.length > 3 ? `${characters.slice(0, 3)}-${characters.slice(3)}` : characters;
}

export const isCompleteCode = (code: string) => /^[A-Z0-9]{3}-[A-Z0-9]{4}$/.test(code);
