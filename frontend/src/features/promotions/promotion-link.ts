import { BUSINESS } from "../../config/business";

const DEVICE_TOKEN_KEY = "promotionDeviceToken";

/**
 * Token anónimo del dispositivo: enlaza los intentos sin guardar la IP ni datos personales.
 * Si el navegador bloquea el almacenamiento, vale solo mientras la página siga abierta.
 */
export function deviceToken(): string {
  try {
    const stored = localStorage.getItem(DEVICE_TOKEN_KEY);
    if (stored) return stored;
    const created = crypto.randomUUID();
    localStorage.setItem(DEVICE_TOKEN_KEY, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export const promotionUrl = (promotionId: string) => `${window.location.origin}/promocion/${promotionId}`;

/** Link de WhatsApp al número de reclamos con el mensaje para reclamar el precio; el código es opcional. */
export function claimWhatsappUrl(priceSoles: number, claimCode: string | null): string {
  const message = `Acabo de completar la prueba y quiero reclamar el precio exclusivo de S/${priceSoles.toFixed(2)}.${claimCode ? ` Mi código es: ${claimCode}` : ""}`;
  return `https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(message)}`;
}
