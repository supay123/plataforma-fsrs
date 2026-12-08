import { createContext, useContext, useEffect, useId } from "react";

export type CurtainRegister = (id: string, loading: boolean) => void;

// Sin proveedor (por ejemplo, al probar una pantalla suelta) no hay telón y todo lo demás funciona igual.
export const CurtainContext = createContext<CurtainRegister>(() => undefined);

/**
 * Baja el telón de carga mientras `loading` sea verdadero. Si una pantalla deja de cargar y la que la
 * reemplaza empieza a hacerlo a la vez, el telón no sube entre una y otra.
 */
export function useCurtain(loading: boolean) {
  const register = useContext(CurtainContext);
  const id = useId();
  useEffect(() => {
    register(id, loading);
    return () => register(id, false);
  }, [register, id, loading]);
}
