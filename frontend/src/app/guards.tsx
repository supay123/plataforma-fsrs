import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { BaseBackground } from "../components/ui/base-background";
import { useAuth } from "../features/auth/AuthProvider";
import { PORTAL_HOME } from "../lib/portal-paths";
import { isLearnerRole, studentAccess } from "../lib/student-access";
import type { AppRole } from "../types/contracts";

/** allowExpired: la página también la ve quien tiene el plan vencido (renovación). */
export function RoleGuard({ role, children, allowExpired = false }: { role: AppRole; children: ReactNode; allowExpired?: boolean }) {
  const { loading, profile } = useAuth();
  const location = useLocation();
  if (loading) return <BaseBackground />;
  if (!profile) return <Navigate to={`${PORTAL_HOME[role]}/login`} state={{ from: location.pathname }} replace />;
  if (!profile.is_active) return <Navigate to={`${PORTAL_HOME[role]}/login`} replace />;
  if (profile.role !== role) return <Navigate to={PORTAL_HOME[profile.role]} replace />;
  if (isLearnerRole(role)) {
    const access = studentAccess(profile);
    if (access.state === "not_started") return <Navigate to={`${PORTAL_HOME[role]}/login?acceso=vencido`} replace />;
    if (access.state === "expired" && !allowExpired) return <Navigate to={`${PORTAL_HOME[role]}/renovar`} replace />;
  }
  return children;
}
