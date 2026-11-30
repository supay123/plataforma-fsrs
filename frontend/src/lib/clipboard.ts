/** Copia con el textarea y `execCommand`: lo que aún funciona en Safari antiguo, en iOS y en páginas sin HTTPS. */
function copyWithSelection(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  // 16 px evita el zoom automático de iOS al enfocar; fuera de pantalla para que no se vea ni mueva el scroll.
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px;";
  document.body.appendChild(field);
  field.focus();
  field.select();
  // iOS ignora select() en un textarea: necesita el rango explícito.
  field.setSelectionRange(0, text.length);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

/**
 * Copia texto al portapapeles. Debe llamarse directamente desde el gesto del usuario (un clic):
 * Safari rechaza la copia si antes hay un `await` o un temporizador. Si la API moderna falla,
 * prueba con la selección; devuelve si alguna funcionó.
 */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permiso denegado o contexto no seguro: se intenta el método clásico.
    }
  }
  return copyWithSelection(text);
}
