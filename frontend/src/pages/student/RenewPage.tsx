import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthLayout } from "../../components/layout/AuthLayout";
import { findPlan } from "../../config/business";
import { useAuth } from "../../features/auth/AuthProvider";
import { createRenewalPayment, getRenewalPaymentStatus } from "../../features/payments/api";
import { PaymentPanel } from "../../features/payments/PaymentPanel";
import { PlanPicker } from "../../features/payments/PlanPicker";
import { formatDay } from "../../lib/dates";
import { PORTAL_HOME } from "../../lib/portal-paths";
import { studentAccess } from "../../lib/student-access";

/**
 * Renovación del plan. La ve el estudiante con el plan vigente (desde el aviso
 * de vencimiento) y también con el plan vencido, que solo puede entrar aquí.
 */
export function RenewPage() {
  const { profile, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const plan = findPlan(searchParams.get("plan"));
  if (!profile) return null;
  const expired = studentAccess(profile).state === "expired";

  return <AuthLayout dark wide cover={{ title: "Sigue avanzando", description: "Renueva tu plan y sigue justo donde te quedaste." }}>
    <div className="mb-4">
      <h1 className="type-display text-2xl">Renueva tu plan</h1>
      <p className="mt-2 text-sm text-fg-muted">
        {expired
          ? <>Tu plan venció el <strong>{formatDay(profile.access_valid_until)}</strong>. Renuévalo para volver a entrar.</>
          : <>Tu plan vence el <strong>{formatDay(profile.access_valid_until)}</strong>. Los meses que pagues se suman al final.</>}
      </p>
    </div>
    <div className="mb-5"><PlanPicker plan={plan} onChange={(id) => setSearchParams({ plan: id }, { replace: true })} /></div>
    <PaymentPanel plan={plan} createPayment={createRenewalPayment} fetchStatus={getRenewalPaymentStatus}
      onPaid={() => void refreshProfile().then(() => navigate(PORTAL_HOME[profile.role], { replace: true }))} />
    <div className="mt-6 text-center text-sm">
      {expired
        ? <button type="button" className="font-semibold text-fg-muted hover:text-fg" onClick={() => void logout()}>Salir</button>
        : <Link className="font-semibold text-primary-text hover:text-fg" to={PORTAL_HOME[profile.role]}>Volver a la plataforma</Link>}
    </div>
  </AuthLayout>;
}
