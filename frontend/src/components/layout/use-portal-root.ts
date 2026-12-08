import { useLayoutEffect } from "react";

/**
 * Pone `portal` (y `dark`) también en <html>, para que los toasts y modales, que se montan fuera de
 * la pantalla, hereden el estilo.
 */
export function usePortalRoot(isDark: boolean, enabled = true) {
  useLayoutEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    const added = ["portal", ...(isDark ? ["dark"] : [])].filter((name) => !root.classList.contains(name));
    root.classList.add(...added);
    return () => root.classList.remove(...added);
  }, [isDark, enabled]);
}
