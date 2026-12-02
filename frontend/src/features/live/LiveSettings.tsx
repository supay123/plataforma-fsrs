import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Alert, Button, Card, Field, Input } from "../../components/ui";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { DEFAULT_LIVE_SETTINGS, getLiveSettings, saveLiveSettings, type LiveSettings as Settings } from "./api";
import { freePlanSimultaneousRooms, liveSettingsErrors, parseLiveSettingsDraft, SUPABASE_FREE_REALTIME_CONNECTIONS, toLiveSettingsDraft, type LiveNumberField } from "./settings-rules";

interface FieldDefinition { key: LiveNumberField; label: string; hint: string }

const ROOM_FIELDS: FieldDefinition[] = [
  { key: "lag_warning_students", label: "Alumnos para avisar de posible lag", hint: "Con más alumnos que este número, el anfitrión ve una advertencia que puede ignorar." },
  { key: "max_students", label: "Máximo de alumnos por sala", hint: "Con más alumnos que este número el anfitrión no puede empezar el cuestionario." },
];
const POINTS_FIELDS: FieldDefinition[] = [
  { key: "max_points", label: "Puntaje máximo por pregunta", hint: "Lo que gana quien acierta al instante. Múltiplo de 10." },
  { key: "min_points", label: "Puntaje mínimo por pregunta", hint: "Lo que gana quien acierta tarde. Múltiplo de 10; quien falla no gana nada." },
  { key: "seconds_to_min_points", label: "Segundos hasta el puntaje mínimo", hint: "El puntaje baja en línea recta del máximo al mínimo en este tiempo. Si la sala tiene un timer más corto, se usa el del timer." },
];

function Editor({ collegeId, collegeName, saved }: { collegeId: string; collegeName: string; saved: Settings }) {
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const [enabled, setEnabled] = useState(saved.enabled);
  const [draft, setDraft] = useState(toLiveSettingsDraft(saved));
  const errors = liveSettingsErrors(draft);
  const hasErrors = Object.keys(errors).length > 0;
  const parsed = parseLiveSettingsDraft(draft);

  const save = useMutation({
    mutationFn: () => saveLiveSettings(collegeId, { enabled, ...parsed }),
    onSuccess: () => { toast.success(`Modo en vivo de ${collegeName} guardado.`); void client.invalidateQueries({ queryKey: ["live-settings", collegeId] }); },
    onError: async (error) => toast.error((await normalizeError(error)).message),
  });
  const renderField = (definition: FieldDefinition) => <Field key={definition.key} label={definition.label} hint={definition.hint} error={errors[definition.key]}>
    <Input type="number" inputMode="numeric" min={1} step={1} value={draft[definition.key]} onChange={(event) => setDraft((current) => ({ ...current, [definition.key]: event.target.value }))} />
  </Field>;
  const rooms = hasErrors ? null : freePlanSimultaneousRooms(parsed.max_students);

  return <>
    <Card>
      <label className="flex items-start gap-3">
        <input type="checkbox" role="switch" className="mt-1 h-5 w-5 accent-primary" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span><span className="type-heading block text-lg">Activar modo en vivo</span>
          <span className="text-sm text-fg-muted">Los anfitriones abren salas con un código y los estudiantes de su grupo responden juntos, al estilo Kahoot. Viene desactivado por defecto. Si lo desactivas, las salas en curso terminan con normalidad y no se pueden abrir nuevas.</span></span>
      </label>
    </Card>
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Card>
        <h2 className="type-heading text-lg">Tamaño de la sala</h2>
        <div className="mt-4 grid gap-4">{ROOM_FIELDS.map(renderField)}</div>
      </Card>
      <Card>
        <h2 className="type-heading text-lg">Puntos</h2>
        <div className="mt-4 grid gap-4">{POINTS_FIELDS.map(renderField)}</div>
      </Card>
    </div>
    <div className="mt-6"><Alert tone="info">
      <strong>Límite del plan gratuito de Supabase.</strong> Si tu proyecto está en el plan gratuito, admite como máximo {SUPABASE_FREE_REALTIME_CONNECTIONS} conexiones simultáneas de tiempo real, sumando todas las instituciones, y 2 000 000 de mensajes al mes. Cada sala usa una conexión por alumno y otra por el anfitrión
      {rooms !== null && <>: con {parsed.max_students} alumnos por sala caben <strong>{rooms} {rooms === 1 ? "sala llena" : "salas llenas"}</strong> a la vez</>}. Cuando se llena el cupo, nadie más puede conectarse hasta que termine alguna sala.
    </Alert></div>
    <div className="mt-6 flex flex-wrap gap-3">
      <Button disabled={save.isPending || hasErrors} onClick={() => modal.warning({
        title: "Guardar modo en vivo",
        body: <p>Este cambio afectará a <strong>toda la institución {collegeName}</strong>: {enabled
          ? "sus anfitriones podrán abrir salas con estas reglas. Las salas ya abiertas conservan las reglas con las que empezaron."
          : "sus anfitriones no podrán abrir salas nuevas. Las salas en curso terminan con normalidad."}</p>,
        confirmLabel: "Guardar", onConfirm: () => save.mutateAsync(),
      })}>Guardar modo en vivo</Button>
      <Button variant="secondary" disabled={save.isPending} onClick={() => setDraft(toLiveSettingsDraft(DEFAULT_LIVE_SETTINGS))}><RotateCcw aria-hidden size={16} className="mr-2 inline" />Valores por defecto</Button>
    </div>
  </>;
}

/** Pestaña "En vivo" del admin: interruptor, tamaño de sala y puntos de la institución elegida. */
export function LiveSettings({ college }: { college: { id: string; name: string } }) {
  const settings = useQuery({ queryKey: ["live-settings", college.id], queryFn: () => getLiveSettings(college.id) });
  if (settings.isLoading) return <PageSkeleton rows={2} rowHeight={220} columns={2} />;
  if (settings.error) return <Alert tone="error">{settings.error.message}</Alert>;
  // La clave reinicia el formulario al cambiar de institución o al recargar lo guardado.
  return <Editor key={`${college.id}-${settings.dataUpdatedAt}`} collegeId={college.id} collegeName={college.name} saved={settings.data ?? DEFAULT_LIVE_SETTINGS} />;
}
