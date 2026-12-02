/**
 * Consejos que ve el estudiante mientras espera en una sala en vivo. Insisten en lo que más pesa en el puntaje:
 * responder rápido y bien. Deben seguir siendo ciertos con las reglas de puntos (solo suman las correctas; fallar da 0,
 * no resta; el puntaje baja con el tiempo).
 */
export const LIVE_TIPS: readonly string[] = [
  "Responde lo antes posible si quieres quedar en el primer lugar: cuanto más rápido aciertas, más puntos ganas.",
  "Una respuesta correcta vale más que una equivocada: si fallas, esa pregunta te da 0 puntos.",
  "Fallar no te quita puntos, solo no suma. Si dudas, es mejor responder que dejarla en blanco.",
  "Rápido y bien: acertar tarde da pocos puntos, y fallar rápido no da ninguno.",
  "Cada segundo cuenta: tu puntaje baja poco a poco desde el máximo mientras lo piensas.",
  "Lee toda la pregunta con calma, pero sin eternizarte: el tiempo es parte del puntaje.",
  "Descarta primero las opciones que sabes que son falsas: te ayuda a decidir más rápido.",
  "El ranking se actualiza después de cada pregunta: todavía puedes remontar hasta la última.",
  "No esperes a los demás para responder: tu tiempo se mide desde que aparece la pregunta.",
  "Mantén abierta esta pantalla: si sales de la sala, dejas de sumar puntos.",
];
