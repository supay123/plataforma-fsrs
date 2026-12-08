import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { PortalLayout } from "../components/layout/PortalLayout";
import { BaseBackground } from "../components/ui/base-background";
import { LoginPage } from "../features/auth/LoginPage";
import { HomePage, NotFoundPage } from "../pages/HomePage";
import { RoleGuard } from "./guards";
// Referencias visuales de estilo: solo en desarrollo (no se incluyen en producción)
const ChanconStylePage = import.meta.env.DEV ? lazy(() => import("../pages/style-guide/ChanconStylePage").then((m) => ({ default: m.ChanconStylePage }))) : null;
const GuestRoomPage = lazy(() => import("../pages/public/GuestRoomPage").then((m) => ({ default: m.GuestRoomPage })));
const SignUpPage = lazy(() => import("../pages/public/SignUpPage").then((m) => ({ default: m.SignUpPage })));
const PromotionPage = lazy(() => import("../pages/public/PromotionPage").then((m) => ({ default: m.PromotionPage })));
const FreeModePage = lazy(() => import("../pages/public/FreeModePage").then((m) => ({ default: m.FreeModePage })));
const InvitationPage = lazy(() => import("../pages/public/InvitationPage").then((m) => ({ default: m.InvitationPage })));
const ResetPasswordPage = lazy(() => import("../pages/public/ResetPasswordPage").then((m) => ({ default: m.ResetPasswordPage })));
const TermsPage = lazy(() => import("../pages/public/LegalPages").then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import("../pages/public/LegalPages").then((m) => ({ default: m.PrivacyPage })));
const RefundPolicyPage = lazy(() => import("../pages/public/LegalPages").then((m) => ({ default: m.RefundPolicyPage })));
const ComplaintsBookPage = lazy(() => import("../pages/public/ComplaintsBookPage").then((m) => ({ default: m.ComplaintsBookPage })));
const VersionPage = lazy(() => import("../pages/public/VersionPage").then((m) => ({ default: m.VersionPage })));
const AdminPromotionsPage = lazy(() => import("../pages/admin/PromotionsPage").then((m) => ({ default: m.PromotionsPage })));
const AdminRoutePage = lazy(() => import("../pages/admin/RoutePage").then((m) => ({ default: m.RoutePage })));
const AdminRouteLessonsPage = lazy(() => import("../pages/admin/RoutePage").then((m) => ({ default: m.RouteLessonsPage })));
const AdminRouteLessonJsonPage = lazy(() => import("../pages/admin/RoutePage").then((m) => ({ default: m.RouteLessonJsonPage })));
const AdminCoursesPage = lazy(() => import("../pages/admin/CoursesPage").then((m) => ({ default: m.CoursesPage })));
const CollegesPage = lazy(() => import("../pages/admin/CollegesPage").then((m) => ({ default: m.CollegesPage })));
const AssignmentsPage = lazy(() => import("../pages/admin/AssignmentsPage").then((m) => ({ default: m.AssignmentsPage })));
const TeacherDetailPage = lazy(() => import("../pages/admin/UserDetailPage").then((m) => ({ default: m.TeacherDetailPage })));
const UserAccountPage = lazy(() => import("../pages/admin/UserAccountPage").then((m) => ({ default: m.UserAccountPage })));
const UsersPage = lazy(() => import("../pages/admin/UsersPage").then((m) => ({ default: m.UsersPage })));
const ReviewPage = lazy(() => import("../pages/shared/ReviewPage").then((m) => ({ default: m.ReviewPage })));
const RankingPage = lazy(() => import("../pages/shared/RankingPage").then((m) => ({ default: m.RankingPage })));
const SecurityPage = lazy(() => import("../pages/shared/SecurityPage").then((m) => ({ default: m.SecurityPage })));
const StudentCoursePage = lazy(() => import("../pages/student/CoursePage").then((m) => ({ default: m.StudentCoursePage })));
const StudentAchievementsPage = lazy(() => import("../pages/student/AchievementsPage").then((m) => ({ default: m.StudentAchievementsPage })));
const StudentReviewTopicsPage = lazy(() => import("../pages/student/ReviewTopicsPage").then((m) => ({ default: m.StudentReviewTopicsPage })));
const StudentLivePage = lazy(() => import("../pages/student/LivePage").then((m) => ({ default: m.StudentLivePage })));
const HostCoursePage = lazy(() => import("../pages/host/HostCoursePage").then((m) => ({ default: m.HostCoursePage })));
const HostHistoryPage = lazy(() => import("../pages/host/HostHistoryPage").then((m) => ({ default: m.HostHistoryPage })));
const HostRoomPage = lazy(() => import("../pages/host/HostRoomPage").then((m) => ({ default: m.HostRoomPage })));
const HostRoomsPage = lazy(() => import("../pages/host/HostRoomsPage").then((m) => ({ default: m.HostRoomsPage })));
const StudentDashboardPage = lazy(() => import("../pages/student/DashboardPage").then((m) => ({ default: m.StudentDashboardPage })));
const RenewPage = lazy(() => import("../pages/student/RenewPage").then((m) => ({ default: m.RenewPage })));
const SessionPage = lazy(() => import("../pages/student/SessionPage").then((m) => ({ default: m.SessionPage })));
const TeacherRoutePage = lazy(() => import("../pages/teacher/RoutePage").then((m) => ({ default: m.RoutePage })));
const TeacherRouteLessonsPage = lazy(() => import("../pages/teacher/RoutePage").then((m) => ({ default: m.RouteLessonsPage })));
const TeacherRouteLessonJsonPage = lazy(() => import("../pages/teacher/RoutePage").then((m) => ({ default: m.RouteLessonJsonPage })));
const StudentRoutePage = lazy(() => import("../pages/student/RoutePage").then((m) => ({ default: m.RoutePage })));
const StudentRouteLessonPage = lazy(() => import("../pages/student/RouteLessonPage").then((m) => ({ default: m.RouteLessonPage })));
const CoursesPage = lazy(() => import("../pages/teacher/CoursesPage").then((m) => ({ default: m.CoursesPage })));
const ImportPage = lazy(() => import("../pages/teacher/ImportPage").then((m) => ({ default: m.ImportPage })));
const StudentResultsPage = lazy(() => import("../pages/teacher/StudentResultsPage").then((m) => ({ default: m.StudentResultsPage })));
const StudentsPage = lazy(() => import("../pages/teacher/StudentsPage").then((m) => ({ default: m.StudentsPage })));
const TopicsPage = lazy(() => import("../pages/teacher/TopicsPage").then((m) => ({ default: m.TopicsPage })));

export function AppRouter() {
  return <Suspense fallback={<BaseBackground />}><Routes>
    <Route path="/" element={<HomePage />} />
    {ChanconStylePage && <Route path="/textura/chancon" element={<ChanconStylePage />} />}
    <Route path="/gratis" element={<FreeModePage />} />
    <Route path="/sala" element={<GuestRoomPage />} />
    <Route path="/promocion/:promotionId" element={<PromotionPage />} />
    <Route path="/terminos" element={<TermsPage />} />
    <Route path="/privacidad" element={<PrivacyPage />} />
    <Route path="/reembolsos" element={<RefundPolicyPage />} />
    <Route path="/libro-reclamaciones" element={<ComplaintsBookPage />} />
    <Route path="/version" element={<VersionPage />} />
    <Route path="/admin/login" element={<LoginPage role="admin" />} />
    <Route path="/profesor/login" element={<LoginPage role="teacher" />} />
    <Route path="/estudiante/login" element={<LoginPage role="student" />} />
    <Route path="/anfitrion/login" element={<LoginPage role="host" />} />
    <Route path="/estudiante/sign-up" element={<SignUpPage />} />
    <Route path="/estudiante/reset" element={<ResetPasswordPage />} />
    <Route path="/estudiante/invitacion" element={<InvitationPage />} />
    <Route path="/estudiante/renovar" element={<RoleGuard role="student" allowExpired><RenewPage /></RoleGuard>} />
    <Route path="/anfitrion/renovar" element={<RoleGuard role="host" allowExpired><RenewPage /></RoleGuard>} />
    <Route path="/admin" element={<RoleGuard role="admin"><PortalLayout role="admin" /></RoleGuard>}>
      <Route index element={<Navigate to="usuarios" replace />} /><Route path="usuarios" element={<UsersPage />} /><Route path="usuarios/:userId" element={<UserAccountPage />} /><Route path="cursos" element={<AdminCoursesPage />} /><Route path="cursos/:courseId" element={<TopicsPage />} /><Route path="temas/:topicId/importar" element={<ImportPage />} /><Route path="colegios" element={<CollegesPage />} /><Route path="asignaciones" element={<AssignmentsPage />} /><Route path="ruta" element={<AdminRoutePage />} /><Route path="promociones" element={<AdminPromotionsPage />} /><Route path="ruta/temas/:topicId" element={<AdminRouteLessonsPage />} /><Route path="ruta/lecciones/:lessonId/json" element={<AdminRouteLessonJsonPage />} /><Route path="profesores/:teacherId" element={<TeacherDetailPage />} /><Route path="configuracion" element={<SecurityPage />} />
    </Route>
    <Route path="/profesor" element={<RoleGuard role="teacher"><PortalLayout role="teacher" /></RoleGuard>}>
      <Route index element={<Navigate to="cursos" replace />} /><Route path="ranking" element={<RankingPage role="teacher" />} /><Route path="cursos" element={<CoursesPage />} /><Route path="cursos/:courseId" element={<TopicsPage />} /><Route path="temas/:topicId/importar" element={<ImportPage />} /><Route path="estudiantes" element={<StudentsPage />} /><Route path="ruta" element={<TeacherRoutePage />} /><Route path="ruta/temas/:topicId" element={<TeacherRouteLessonsPage />} /><Route path="ruta/lecciones/:lessonId/json" element={<TeacherRouteLessonJsonPage />} /><Route path="estudiantes/:studentId/resultados" element={<StudentResultsPage />} /><Route path="sesiones/:sessionId" element={<ReviewPage />} /><Route path="configuracion" element={<SecurityPage />} />
    </Route>
    <Route path="/estudiante" element={<RoleGuard role="student"><PortalLayout role="student" /></RoleGuard>}>
      <Route index element={<StudentDashboardPage />} /><Route path="ranking" element={<RankingPage role="student" />} /><Route path="en-vivo" element={<StudentLivePage />} /><Route path="logros" element={<StudentAchievementsPage />} /><Route path="repasar" element={<StudentReviewTopicsPage />} /><Route path="cursos/:courseId" element={<StudentCoursePage />} /><Route path="ruta" element={<StudentRoutePage />} /><Route path="ruta/lecciones/:lessonId" element={<StudentRouteLessonPage />} /><Route path="temas/:topicId/sesion" element={<SessionPage />} /><Route path="sesiones/:sessionId/revision" element={<ReviewPage />} /><Route path="configuracion" element={<SecurityPage />} />
    </Route>
    <Route path="/anfitrion" element={<RoleGuard role="host"><PortalLayout role="host" /></RoleGuard>}>
      <Route index element={<HostRoomsPage />} /><Route path="cursos/:courseId" element={<HostCoursePage />} /><Route path="sala" element={<HostRoomPage />} /><Route path="historial" element={<HostHistoryPage />} /><Route path="configuracion" element={<SecurityPage />} />
    </Route>
    <Route path="*" element={<NotFoundPage />} />
  </Routes></Suspense>;
}
