import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, PageHeader } from "../../components/ui";
import { ModalForm } from "../../components/ui/modal-form";
import { PageSkeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { TopicCascadeSelects } from "../free-mode/TopicCascadeSelects";
import { EMPTY_TOPIC_SELECTION, type TopicSelection } from "../free-mode/topic-selection";
import { createPromotion, deletePromotion, getPromotionCatalog, listPromotions, updatePromotion, type Promotion } from "./api";
import { promotionUrl } from "./promotion-link";

interface PromotionForm { selection: TopicSelection; questionCount: string; hasMinimum: boolean; minimumScore: string; price: string; maxAttempts: string; claimCode: string }

const EMPTY_FORM: PromotionForm = { selection: EMPTY_TOPIC_SELECTION, questionCount: "10", hasMinimum: false, minimumScore: "", price: "", maxAttempts: "1", claimCode: "" };

const formFromPromotion = (promotion: Promotion): PromotionForm => ({
  selection: { groupId: promotion.teacher_id ?? "", courseId: promotion.course_id ?? "", topicId: promotion.topic_id },
  questionCount: String(promotion.question_count),
  hasMinimum: promotion.minimum_score !== null,
  minimumScore: promotion.minimum_score === null ? "" : String(promotion.minimum_score),
  price: String(promotion.price_soles),
  maxAttempts: String(promotion.max_attempts),
  claimCode: promotion.claim_code ?? "",
});

function CopyLinkButton({ promotionId }: { promotionId: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return <Button size="sm" variant="secondary" onClick={() => {
    navigator.clipboard.writeText(promotionUrl(promotionId)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }, () => toast.error("No se pudo copiar el link."));
  }}>{copied ? <Check size={16} className="mr-1.5" /> : <Copy size={16} className="mr-1.5" />}{copied ? "Copiado" : "Copiar link"}</Button>;
}

/** Sección Promociones del admin: crea, edita y elimina los links de prueba con precio exclusivo. */
export function PromotionManagement() {
  const client = useQueryClient();
  const modal = useModal();
  const [form, setForm] = useState<PromotionForm | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const promotions = useQuery({ queryKey: ["promotions"], queryFn: listPromotions });
  const catalog = useQuery({ queryKey: ["promotions", "catalog"], queryFn: getPromotionCatalog });

  const questionCount = Number(form?.questionCount);
  const availableQuestions = catalog.data?.flatMap((group) => group.courses).flatMap((course) => course.topics).find((topic) => topic.id === form?.selection.topicId)?.question_count;

  const close = () => { setForm(null); setEditingId(null); setSubmitted(false); };
  const save = useMutation({
    mutationFn: () => {
      const current = form!;
      const input = {
        topic_id: current.selection.topicId,
        question_count: Number(current.questionCount),
        minimum_score: current.hasMinimum ? Number(current.minimumScore) : null,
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

  const validationMessage = !form ? null
    : !form.selection.topicId ? "Elige el grupo, el curso y el tema."
      : !Number.isInteger(questionCount) || questionCount < 1 ? "La cantidad de preguntas debe ser un número entero mayor que 0."
        : availableQuestions !== undefined && questionCount > availableQuestions ? `Este tema solo tiene ${availableQuestions} preguntas activas.`
          : form.hasMinimum && !(Number.isInteger(Number(form.minimumScore)) && form.minimumScore !== "" && Number(form.minimumScore) >= 0 && Number(form.minimumScore) <= questionCount) ? `La nota mínima debe estar entre 0 y ${questionCount}.`
            : form.price === "" || !(Number(form.price) >= 0) ? "Escribe el precio de la suscripción."
              : !Number.isInteger(Number(form.maxAttempts)) || Number(form.maxAttempts) < 1 ? "Los intentos deben ser 1 o más."
                : null;

  if (promotions.isLoading) return <PageSkeleton />;
  return <>
    <PageHeader title="Promociones" description="Links de prueba con un precio exclusivo para quien la complete."
      actions={<Button onClick={() => { save.reset(); setEditingId(null); setForm(EMPTY_FORM); }}>Nueva promoción</Button>} />
    {promotions.error && <Alert tone="error">{promotions.error.message}</Alert>}
    {remove.error && <Alert tone="error">{remove.error.message}</Alert>}
    <div className="grid gap-4">
      {promotions.data?.length ? promotions.data.map((promotion) => <Card key={promotion.id} className="grid gap-4 @xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center">
        <div className="min-w-0">
          <h2 className="type-heading truncate">{promotion.topic_name ?? "Tema eliminado"}</h2>
          <p className="mt-1 truncate text-sm text-fg-muted">{[promotion.teacher_name, promotion.course_name].filter(Boolean).join(" · ")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>{promotion.question_count} preguntas</Badge>
            <Badge>{promotion.minimum_score === null ? "Sin nota mínima" : `Mínimo ${promotion.minimum_score}`}</Badge>
            <Badge>S/ {promotion.price_soles.toFixed(2)}</Badge>
            <Badge>{promotion.max_attempts} {promotion.max_attempts === 1 ? "intento" : "intentos"}</Badge>
            <Badge tone="success">{promotion.participants} {promotion.participants === 1 ? "persona" : "personas"}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <CopyLinkButton promotionId={promotion.id} />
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
      onSubmit={() => { setSubmitted(true); if (!validationMessage) save.mutate(); }}
      error={save.error?.message ?? (submitted ? validationMessage ?? undefined : undefined)}
    >
      {catalog.isLoading ? <PageSkeleton rows={3} rowHeight={44} />
        : catalog.error ? <Alert tone="error">{catalog.error.message}</Alert>
          : <>
            <TopicCascadeSelects groups={catalog.data ?? []} value={form.selection} onChange={(selection) => setForm({ ...form, selection })} />
            <Field label="Cantidad de preguntas" hint={availableQuestions === undefined ? undefined : `El tema tiene ${availableQuestions} preguntas activas.`}>
              <Input type="number" inputMode="numeric" min={1} required value={form.questionCount} onChange={(event) => setForm({ ...form, questionCount: event.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={form.hasMinimum} onChange={(event) => setForm({ ...form, hasMinimum: event.target.checked, minimumScore: "" })} />
              Pedir una nota mínima para ganar
            </label>
            {form.hasMinimum && <Field label="Nota mínima" hint={`Aciertos necesarios, de 0 a ${Number.isInteger(questionCount) ? questionCount : "…"}.`}>
              <Input type="number" inputMode="numeric" min={0} max={Number.isInteger(questionCount) ? questionCount : undefined} required value={form.minimumScore} onChange={(event) => setForm({ ...form, minimumScore: event.target.value })} />
            </Field>}
            <Field label="Precio de la suscripción (S/)">
              <Input type="number" inputMode="decimal" min={0} step="0.01" required value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
            </Field>
            <Field label="Intentos">
              <Input type="number" inputMode="numeric" min={1} required value={form.maxAttempts} onChange={(event) => setForm({ ...form, maxAttempts: event.target.value })} />
            </Field>
            <Field label="Código (opcional)" hint="Si lo pones, va en el mensaje de WhatsApp con el que reclaman el precio.">
              <Input maxLength={40} value={form.claimCode} onChange={(event) => setForm({ ...form, claimCode: event.target.value })} />
            </Field>
          </>}
    </ModalForm>}
  </>;
}
