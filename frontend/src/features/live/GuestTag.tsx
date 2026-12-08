/** Distingue a quien entró sin cuenta, para que no se confunda con un estudiante del mismo nombre. */
export function GuestTag() {
  return <span className="shrink-0 rounded-md bg-secondary-soft px-1.5 py-0.5 text-xs font-normal text-secondary-text">Invitado</span>;
}
