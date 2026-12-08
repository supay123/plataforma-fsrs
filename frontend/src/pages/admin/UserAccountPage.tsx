import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Alert, Badge, Button, Card, Field, Input, PageHeader } from "../../components/ui";
import { PageSkeleton, Skeleton } from "../../components/ui/skeleton";
import { useModal } from "../../components/ui/use-modal";
import { StudentDataCard, StudentPasswordResetCard, StudentRoleCard } from "../../features/users/StudentAccount";
import { getStudentProfile, listUsers, renewAccess, resetCredentials, roleLabel, studentProfileQueryKey, updateUser } from "../../features/users/api";
import { isLearnerRole } from "../../lib/student-access";
import type { Credentials } from "../../types/contracts";

export function UserAccountPage() {
  const { userId = "" } = useParams();
  const users = useQuery({ queryKey: ["users"], queryFn: listUsers });
  const user = users.data?.find((item) => item.id === userId);
  if (users.isLoading) return <PageSkeleton rows={2} rowHeight={220} columns={2} />;
  if (!user) return <Alert tone="error">No se encontró el usuario solicitado.</Alert>;
  return <UserAccountForm key={user.id} user={user} />;
}

function UserAccountForm({ user }: { user: NonNullable<Awaited<ReturnType<typeof listUsers>>>[number] }) {
  const client = useQueryClient();
  const modal = useModal();
  const [name, setName] = useState(user.full_name);
  const [code, setCode] = useState(user.user_code);
  const [validFrom, setValidFrom] = useState(user.access_valid_from ?? "");
  const [validUntil, setValidUntil] = useState(user.access_valid_until ?? "");
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["users"] });
  const update = useMutation({
    mutationFn: () => updateUser({ user_id: user.id, full_name: name, user_code: code }),
    onSuccess: refresh,
  });
  const reset = useMutation({
    mutationFn: () => resetCredentials({ user_id: user.id }),
    onSuccess: (data) => {
      setCredentials(data.credentials ?? null);
      void refresh();
    },
  });
  // Del estudiante o anfitrión se muestra su perfil completo y, si tiene correo, se le envía un link en vez de generar un PIN.
  const isLearner = isLearnerRole(user.role);
  const studentProfile = useQuery({
    queryKey: studentProfileQueryKey(user.id),
    queryFn: () => getStudentProfile(user.id),
    enabled: isLearner,
  });
  const renew = useMutation({
    mutationFn: () => renewAccess({
      user_id: user.id,
      access_valid_from: validFrom,
      access_valid_until: validUntil,
      reactivate: true,
    }),
    onSuccess: refresh,
  });

  const error = update.error ?? reset.error ?? renew.error ?? studentProfile.error;
  const studentEmail = studentProfile.data?.email;
  return <>
    <PageHeader
      title={user.full_name}
      description={`${roleLabel(user.role)} · ${user.user_code}`}
      actions={<Link className="text-sm font-semibold text-primary-text" to="/admin/usuarios">Volver a usuarios</Link>}
    />
    {isLearner && studentProfile.isPending ? <Skeleton height={220} /> : <div className="grid gap-6 lg:grid-cols-2">
      {/* Estudiante o anfitrión: sus datos ocupan la primera fila; credenciales y vigencia comparten la segunda. */}
      {isLearner && studentProfile.data ? <StudentDataCard className="lg:col-span-2" user={user} profile={studentProfile.data} /> : <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-bold">Datos del usuario</h2>
          <Badge tone={user.is_active ? "success" : "warning"}>{user.is_active ? "Activo" : "Inactivo"}</Badge>
        </div>
        {error && <Alert tone="error">{error.message}</Alert>}
        <form className="mt-4 grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          modal.warning({
            title: "Guardar cambios",
            confirmLabel: "Guardar cambios",
            body: <>
              <p>Se actualizarán el nombre y el código de acceso de {user.full_name}.</p>
              {code !== user.user_code && <p className="mt-2"><strong>El código cambiará de {user.user_code} a {code}.</strong> Deberá usar el nuevo código para iniciar sesión.</p>}
            </>,
            onConfirm: () => update.mutateAsync(),
          });
        }}>
          <Field label="Nombre completo"><Input required value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Código de acceso"><Input required value={code} onChange={(event) => setCode(event.target.value)} /></Field>
          <Button disabled={update.isPending}>Guardar cambios</Button>
        </form>
      </Card>}
      {isLearner && studentEmail ? <StudentPasswordResetCard user={user} email={studentEmail} /> : <Card>
        <h2 className="font-bold">Credenciales</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Se generará {isLearner ? "un PIN numérico de seis dígitos" : "una contraseña segura"} y se mostrará una sola vez.
        </p>
        {credentials && <Alert tone="success">
          <strong>Nueva credencial</strong><br />{credentials.user_code} / {credentials.temporary_password}
          <Button type="button" variant="ghost" onClick={() => void navigator.clipboard.writeText(`${credentials.user_code}\n${credentials.temporary_password ?? ""}`)}>Copiar</Button>
        </Alert>}
        <Button className="mt-4" variant="secondary" disabled={reset.isPending} onClick={() => modal.warning({
          title: "Restablecer credencial",
          confirmLabel: "Restablecer credencial",
          body: <>
            <p><strong>La credencial actual de {user.full_name} dejará de funcionar.</strong></p>
            <p className="mt-2">Se generará una nueva, que se mostrará una sola vez y deberás entregársela para que pueda volver a iniciar sesión.</p>
          </>,
          onConfirm: () => reset.mutateAsync(),
        })}>
          Restablecer credencial
        </Button>
      </Card>}
      {isLearner && <Card>
        <h2 className="font-bold">Vigencia de acceso</h2>
        {/* A media columna en lg las fechas se apilan; vuelven a ir lado a lado desde xl. */}
        <form className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" onSubmit={(event) => {
          event.preventDefault();
          modal.warning({
            title: "Renovar y reactivar",
            confirmLabel: "Renovar y reactivar",
            body: <>
              <p>El acceso de {user.full_name} quedará vigente desde el {validFrom} hasta el {validUntil} y la cuenta se reactivará.</p>
              <p className="mt-2">Esta vigencia reemplaza a la actual.</p>
            </>,
            onConfirm: () => renew.mutateAsync(),
          });
        }}>
          <Field label="Desde"><Input required type="date" value={validFrom} onChange={(event) => setValidFrom(event.target.value)} /></Field>
          <Field label="Hasta"><Input required type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></Field>
          <Button className="sm:col-span-2 lg:col-span-1 xl:col-span-2" disabled={renew.isPending}>Renovar y reactivar</Button>
        </form>
      </Card>}
      {(user.role === "student" || user.role === "host") && <StudentRoleCard user={{ ...user, role: user.role }} />}
    </div>}
  </>;
}
