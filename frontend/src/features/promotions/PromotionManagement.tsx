import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Alert, Button, Card, EmptyState, Field, Input, PageHeader, Select } from "../../components/ui";
import { ModalForm } from "../../components/ui/modal-form";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { listColleges } from "../colleges/api";
import { isDemoCollege } from "../colleges/demo";
import { TopicCascadeSelects } from "../free-mode/TopicCascadeSelects";
import { EMPTY_TOPIC_SELECTION, type TopicSelection } from "../free-mode/topic-selection";
import { createPromotion, deletePromotion, getPromotionCatalog, listPromotions, updatePromotion, type Promotion } from "./api";
import { copyText } from "../../lib/clipboard";
import { promotionUrl } from "./promotion-link";

const DEFAULT_QUESTION_COUNT = 10;

// `collegeId` y `questionCount` en null significan «el de por defecto»: la institución demo y 10 preguntas (o las que tenga el tema).
interface PromotionForm { name: string; collegeId: string | null; selection: TopicSelection; questionCount: string | null; minimumScore: string; price: string; maxAttempts: string; claimCode: string }

const EMPTY_FORM: PromotionForm = { name: "", collegeId: null, selection: EMPTY_TOPIC_SELECTION, questionCount: null, minimumScore: "0", price: "", maxAttempts: "1", claimCode: "" };

const formFromPromotion = (promotion: Promotion): PromotionForm => ({
  name: promotion.name,
  collegeId: promotion.college_id,
  selection: { groupId: promotion.teacher_id ?? "", courseId: promotion.course_id ?? "", topicId: promotion.topic_id },
  questionCount: String(promotion.question_count),
  minimumScore: String(promotion.minimum_score),
  price: String(promotion.price_soles),
  maxAttempts: String(promotion.max_attempts),
  claimCode: promotion.claim_code ?? "",
});

/** Datos de la promoción para el modal de información. */
function PromotionDetails({ promotion }: { promotion: Promotion }) {
  const rows: Array<[string, string]> = [
    ["Institución", promotion.college_name ?? "—"],
    ["Grupo", promotion.teacher_name ?? "—"],
    ["Curso", promotion.course_name ?? "—"],
    ["Tema", promotion.topic_name ?? "Tema eliminado"],
    ["Preguntas por intento", String(promotion.question_count)],
    ["Preguntas mínimas", promotion.minimum_score === 0 ? "Sin mínimo (gana quien termine)" : String(promotion.minimum_score)],
    ["Precio de la suscripción", `S/ ${promotion.price_soles.toFixed(2)}`],
    ["Intentos", String(promotion.max_attempts)],
    ["Código", promotion.claim_code ?? "Sin código"],
    ["Personas que lo intentaron", String(promotion.participants)],
  ];
  return <dl className="grid gap-2 text-left text-sm">
    {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-b border-line pb-2 last:border-0"><dt className="text-fg-muted">{label}</dt><dd className="min-w-0 text-right font-semibold">{value}</dd></div>)}
  </dl>;
}

/** El link de la promoción con un botón de icono al lado para copiarlo. */
function PromotionLink({ promotionId }: { promotionId: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const link = promotionUrl(promotionId);
  return <div className="mt-3 flex min-w-0 items-center gap-2">
    <code className="min-w-0 flex-1 truncate rounded-lg bg-sunken px-3 py-2 text-left text-xs text-fg-muted">{link}</code>
    <Button size="sm" variant="secondary" aria-label={copied ? "Link copiado" : "Copiar link"} title={copied ? "Copiado" : "Copiar link"} className="shrink-0 px-2.5" onClick={() => {
      void copyText(link).then((ok) => {
        if (!ok) return toast.error("No se pudo copiar el link. Selecciónalo y cópialo a mano.");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      });
    }}>{copied ? <Check size={16} /> : <Copy size={16} />}</Button>
  </div>;
}

/** Sección Promociones del admin: crea, edita y elimina los links de prueba con precio exclusivo. */
export function PromotionManagement() {
  const client = useQueryClient();
  const modal = useModal();
  const [form, setForm] = useState<PromotionForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [showMoreSettings, setShowMoreSettings] = useState(false);
  const promotions = useQuery({ queryKey: ["promotions"], queryFn: listPromotions });
  const colleges = useQuery({ queryKey: ["colleges"], queryFn: listColleges });
  const collegeId = form?.collegeId ?? colleges.data?.find((college) => isDemoCollege(college.code))?.id ?? "";
  const catalog = useQuery({ queryKey: ["promotions", "catalog", collegeId], queryFn: () => getPromotionCatalog(collegeId), enabled: Boolean(form && collegeId) });

  const availableQuestions = catalog.data?.flatMap((group) => group.courses).flatMap((course) => course.topics).find((topic) => topic.id === form?.selection.topicId)?.question_count;
  const questionCountText = form?.questionCount ?? String(Math.min(DEFAULT_QUESTION_COUNT, availableQuestions ?? DEFAULT_QUESTION_COUNT));
  const questionCount = Number(questionCountText);

  const close = () => { setForm(null); setEditingId(null); setSubmitted(false); setShowMoreSettings(false); };
  const save = useMutation({
    mutationFn: () => {
      const current = form!;
      const input = {
        name: current.name.trim(),
        college_id: collegeId,
        topic_id: current.selection.topicId,
        question_count: questionCount,
        minimum_score: Number(current.minimumScore),
        price_soles: Number(current.price),
        max_attempts: Number(current.maxAttempts),
        claim_code: current.claimCode.trim() || null,
      };
      return editingId ? updatePromotion(editingId, input) : createPromotion(input);
    },
    onSuccess: () => { close(); void client.invalidateQueries({ queryKey: ["promotions"] }); },
  });
  const remove = useMutation({
    mutationFn: deletePromotion,
    onSuccess: () => client.invalidateQueries({ queryKey: ["promotions"] }),
  });

  const basicMessage = !form ? null
    : form.name.trim() === "" ? "Escribe el nombre de la promoción."
      : !form.selection.topicId ? "Elige la institución, el grupo, el curso y el tema."
          : form.price === "" || !(Number(form.price) >= 0) ? "Escribe el precio de la suscripción."
            : null;
  const advancedMessage = !form ? null
    : !Number.isInteger(questionCount) || questionCount < 1 ? "La cantidad de preguntas debe ser un número entero mayor que 0."
      : availableQuestions !== undefined && questionCount > availableQuestions ? `Este tema solo tiene ${availableQuestions} preguntas activas.`
    : !(Number.isInteger(Number(form.minimumScore)) && form.minimumScore !== "" && Number(form.minimumScore) >= 0 && Number(form.minimumScore) <= questionCount) ? `Las preguntas mínimas deben estar entre 0 y ${questionCount}.`
      : !Number.isInteger(Number(form.maxAttempts)) || Number(form.maxAttempts) < 1 ? "Los intentos deben ser 1 o más."
        : null;
  const validationMessage = basicMessage ?? advancedMessage;

  if (promotions.isLoading) return <PageSkeleton />;
  return <>
    <PageHeader title="Promociones" description="Links de prueba con un precio exclusivo para quien la complete."
      actions={<Button onClick={() => { save.reset(); setEditingId(null); setForm(EMPTY_FORM); }}>Nueva promoción</Button>} />
    {promotions.error && <Alert tone="error">{promotions.error.message}</Alert>}
    {remove.error && <Alert tone="error">{remove.error.message}</Alert>}
    <div className="grid gap-4">
      {promotions.data?.length ? promotions.data.map((promotion) => <Card key={promotion.id} className="grid gap-4 @xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center">
        <div className="min-w-0">
          <h2 className="type-heading truncate">{promotion.name}</h2>
          <PromotionLink promotionId={promotion.id} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => modal.info({ title: promotion.name, body: <PromotionDetails promotion={promotion} /> })}>Información</Button>
          <Button size="sm" variant="ghost" onClick={() => { save.reset(); setEditingId(promotion.id); setForm(formFromPromotion(promotion)); }}>Editar</Button>
          <Button size="sm" variant="danger" disabled={remove.isPending} onClick={() => modal.delete({
            title: "Eliminar promoción",
            mascot: "wrong",
            confirmLabel: "Eliminar definitivamente",
            body: <>
              <p><strong>Esta acción no se puede deshacer.</strong></p>
              <p className="mt-2">El link dejará de funcionar y se borrarán los intentos de las {promotion.participants} personas que lo probaron.</p>
            </>,
            onConfirm: () => remove.mutateAsync(promotion.id),
          })}>Eliminar</Button>
        </div>
      </Card>) : <Card><EmptyState mascot>Aún no hay promociones. Crea la primera con «Nueva promoción».</EmptyState></Card>}
    </div>
    {form && <ModalForm
      title={editingId ? "Editar promoción" : "Nueva promoción"}
      confirmLabel={editingId ? "Guardar cambios" : "Crear promoción"}
      pending={save.isPending}
      onCancel={close}
      onSubmit={() => {
        setSubmitted(true);
        if (!basicMessage && advancedMessage) setShowMoreSettings(true);
        if (!validationMessage) save.mutate();
      }}
      error={save.error?.message ?? (submitted ? validationMessage ?? undefined : undefined)}
    >
      {colleges.isLoading ? <PageSkeleton rows={3} rowHeight={44} />
        : colleges.error ?? catalog.error ? <Alert tone="error">{(colleges.error ?? catalog.error)!.message}</Alert>
          : <>
            <Field label="Nombre de la promoción">
              <Input required maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </Field>
            <Field label="Institución">
              <Select value={collegeId} onChange={(event) => setForm({ ...form, collegeId: event.target.value, selection: EMPTY_TOPIC_SELECTION })}>
                {colleges.data?.filter((college) => college.is_active || college.id === collegeId).map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}
              </Select>
            </Field>
            <TopicCascadeSelects groups={catalog.data ?? []} value={form.selection} onChange={(selection) => setForm({ ...form, selection })} />
            <Field label="Precio de la suscripción (S/)">
              <Input type="number" inputMode="decimal" min={0} step="0.01" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={showMoreSettings} onChange={(event) => setShowMoreSettings(event.target.checked)} />
              Más configuraciones
            </label>
            {showMoreSettings && <>
              <Field label="Cantidad de preguntas" hint={availableQuestions === undefined ? undefined : `El tema tiene ${availableQuestions} preguntas activas.`}>
                <Input type="number" inputMode="numeric" min={1} required value={questionCountText} onChange={(event) => setForm({ ...form, questionCount: event.target.value })} />
              </Field>
              <Field label="Preguntas mínimas" hint={`Aciertos necesarios para ganar, de 0 a ${Number.isInteger(questionCount) ? questionCount : "…"}. Con 0 gana quien termine la prueba.`}>
                <Input type="number" inputMode="numeric" min={0} max={Number.isInteger(questionCount) ? questionCount : undefined} required value={form.minimumScore} onChange={(event) => setForm({ ...form, minimumScore: event.target.value })} />
              </Field>
              <Field label="Intentos">
                <Input type="number" inputMode="numeric" min={1} required value={form.maxAttempts} onChange={(event) => setForm({ ...form, maxAttempts: event.target.value })} />
              </Field>
              <Field label="Código (opcional)" hint="Si lo pones, va en el mensaje de WhatsApp con el que reclaman el precio.">
                <Input maxLength={40} value={form.claimCode} onChange={(event) => setForm({ ...form, claimCode: event.target.value })} />
              </Field>
            </>}
          </>}
    </ModalForm>}
  </>;
}
