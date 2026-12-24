import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { CapacitorPushInit } from "@/components/CapacitorPushInit";

import Login from "./pages/Login";
import ChangePassword from "./pages/ChangePassword";
import DeleteAccountPage from "./pages/DeleteAccountPage";
import NotFound from "./pages/NotFound";
import AppHub from "./pages/AppHub";

import AdminLayout from "./components/layouts/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import SessionsPage from "./pages/admin/SessionsPage";
import ClassesPage from "./pages/admin/ClassesPage";
import ImportPage from "./pages/admin/ImportPage";
import EventsPage from "./pages/admin/EventsPage";
import EventDetailPage from "./pages/admin/EventDetailPage";
import UsersPage from "./pages/admin/UsersPage";
import ReportsPage from "./pages/admin/ReportsPage";
import SessionAbsenceReportPage from "./pages/admin/SessionAbsenceReportPage";
import AuditPage from "./pages/admin/AuditPage";
import CredentialsPage from "./pages/admin/CredentialsPage";
import AdminScanPage from "./pages/admin/AdminScanPage";
import SchedulesPage from "./pages/admin/SchedulesPage";
import CurrentTimetableMasterPage from "./pages/admin/CurrentTimetableMasterPage";
import TimetableImportPage from "./pages/admin/TimetableImportPage";
import AttendanceBookPage from "./pages/admin/AttendanceBookPage";
import TimetableLabPage from "./pages/admin/TimetableLabPage";
import TimetableLabDraftPage from "./pages/admin/TimetableLabDraftPage";
import SubjectsPage from "./pages/admin/SubjectsPage";
import RoomsPage from "./pages/admin/RoomsPage";
import ClubsVolunteerHub from "./components/clubs/ClubsVolunteerHub";
import ClubDetailPage from "./components/clubs/ClubDetailPage";
import VolunteerProjectDetailPage from "./components/clubs/VolunteerProjectDetailPage";
import StudentClubsPage from "./components/clubs/StudentClubsPage";
import FeedbackListPage from "./pages/feedback/FeedbackListPage";
import FeedbackEditorPage from "./pages/feedback/FeedbackEditorPage";
import FeedbackFillPage from "./pages/feedback/FeedbackFillPage";
import FeedbackReportPage from "./pages/feedback/FeedbackReportPage";
import StudentFeedbackPage from "./pages/feedback/StudentFeedbackPage";

import StudentLayout from "./components/layouts/StudentLayout";
import StudentDashboard from "./pages/student/StudentDashboard";
import StudentEventsPage from "./pages/student/StudentEventsPage";
import StudentEventDetailPage from "./pages/student/StudentEventDetailPage";
import StudentTicketsPage from "./pages/student/StudentTicketsPage";
import StudentBadgePage from "./pages/student/StudentBadgePage";
import StudentScanPage from "./pages/student/StudentScanPage";
import StudentSchedulePage from "./pages/student/StudentSchedulePage";

import TeacherLayout from "./components/layouts/TeacherLayout";
import TeacherDashboard from "./pages/teacher/TeacherDashboard";
import TeacherReportsPage from "./pages/teacher/TeacherReportsPage";

import ProfLayout from "./components/layouts/ProfLayout";
import ProfDashboard from "./pages/prof/ProfDashboard";
import ProfEventsPage from "./pages/prof/ProfEventsPage";
import ProfEventDetailPage from "./pages/prof/ProfEventDetailPage";
import ProfScanPage from "./pages/prof/ProfScanPage";
import ProfEventParticipantsPage from "./pages/prof/ProfEventParticipantsPage";
import EventPreviewPage from "./pages/shared/EventPreviewPage";
import VolunteerProjectPreviewPage from "./pages/shared/VolunteerProjectPreviewPage";

import CoordinatorLayout from "./components/layouts/CoordinatorLayout";
import CoordinatorDashboard from "./pages/coordinator/CoordinatorDashboard";
import ScanPage from "./pages/coordinator/ScanPage";
import EventParticipantsPage from "./pages/coordinator/EventParticipantsPage";

import ManagerLayout from "./components/layouts/ManagerLayout";
import ManagerDashboard from "./pages/manager/ManagerDashboard";
import SessionReportPage from "./pages/manager/SessionReportPage";
import EventReportPage from "./pages/manager/EventReportPage";
import DayReportPage from "./pages/manager/DayReportPage";
import ClassReportPage from "./pages/manager/ClassReportPage";
import StudentReportPage from "./pages/manager/StudentReportPage";
import TeacherReportPage from "./pages/manager/TeacherReportPage";
import IncompleteNormPage from "./pages/manager/IncompleteNormPage";
import ISMBReportPage from "./pages/manager/ISMBReportPage";

import PublicEventsPage from "./pages/public/PublicEventsPage";
import PublicEventBookingPage from "./pages/public/PublicEventBookingPage";
import PublicTicketViewPage from "./pages/public/PublicTicketViewPage";
import PrivacyPolicyPage from "./pages/public/PrivacyPolicyPage";
import SupportPage from "./pages/public/SupportPage";
import UnsubscribePage from "./pages/public/UnsubscribePage";

import PortfolioLayout from "./components/layouts/PortfolioLayout";
import { PortfolioRoute } from "./components/PortfolioRoute";
import PortfolioDashboard from "./pages/portfolio/PortfolioDashboard";
import PortfolioClassesPage from "./pages/portfolio/PortfolioClassesPage";
import PortfolioStudentListPage from "./pages/portfolio/PortfolioStudentListPage";
import PortfolioStudentFilePage from "./pages/portfolio/PortfolioStudentFilePage";
import PortfolioAssignmentsPage from "./pages/portfolio/PortfolioAssignmentsPage";
import PortfolioAssignmentDetailPage from "./pages/portfolio/PortfolioAssignmentDetailPage";
import PortfolioInvolvementPage from "./pages/portfolio/PortfolioInvolvementPage";
import BoardPickerPage from "./pages/portfolio/BoardPickerPage";
import PortfolioCompetitionsPage from "./pages/portfolio/PortfolioCompetitionsPage";
import PortfolioCompetitionDetailPage from "./pages/portfolio/PortfolioCompetitionDetailPage";
import PortfolioDocumentsPage from "./pages/portfolio/PortfolioDocumentsPage";
import PortfolioJournalPage from "./pages/portfolio/PortfolioJournalPage";
import PortfolioTeacherPage from "./pages/portfolio/PortfolioTeacherPage";
import PortfolioReportsPage from "./pages/portfolio/PortfolioReportsPage";
import StudentPortfolioPage from "./pages/student/StudentPortfolioPage";

import SmartLabLayout from "./components/layouts/SmartLabLayout";
import { SmartLabRoute } from "./components/SmartLabRoute";
import CompetitionsPage from "./pages/competitions/CompetitionsPage";
import ProfDutyPage from "./pages/prof/ProfDutyPage";
import SmartLabPage from "./pages/smartlab/SmartLabPage";
import VrVolunteersPage from "./pages/smartlab/VrVolunteersPage";

import EventLinkRedirect from "./pages/shared/EventLinkRedirect";
import HubLinkRedirect from "./pages/shared/HubLinkRedirect";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } } });

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <CapacitorPushInit />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/change-password" element={<ChangePassword />} />
            <Route path="/delete-account" element={<DeleteAccountPage />} />
            <Route path="/" element={<Navigate to="/app" replace />} />
            <Route path="/e/:id" element={<ProtectedRoute><EventLinkRedirect /></ProtectedRoute>} />
            <Route path="/c/:id" element={<ProtectedRoute><HubLinkRedirect kind="club" /></ProtectedRoute>} />
            <Route path="/v/:id" element={<ProtectedRoute><HubLinkRedirect kind="volunteer" /></ProtectedRoute>} />
            <Route path="/f/:id" element={<ProtectedRoute><main className="min-h-screen bg-background px-4 py-8"><FeedbackFillPage /></main></ProtectedRoute>} />

            {/* App hub — post-login landing for all roles */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppHub />
                </ProtectedRoute>
              }
            />

            {/* Admin routes */}
            <Route
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/sessions" element={<SessionsPage />} />
              <Route path="/admin/classes" element={<ClassesPage />} />
              <Route path="/admin/import" element={<ImportPage />} />
              <Route path="/admin/events" element={<EventsPage />} />
              <Route path="/admin/events/:id" element={<EventDetailPage />} />
              <Route path="/admin/users" element={<UsersPage />} />
              <Route path="/admin/reports" element={<ReportsPage />} />
              <Route path="/admin/session-report" element={<SessionAbsenceReportPage />} />
              <Route path="/admin/audit" element={<AuditPage />} />
              <Route path="/admin/credentials" element={<CredentialsPage />} />
              <Route path="/admin/scan" element={<AdminScanPage />} />
              <Route path="/admin/schedules" element={<SchedulesPage />} />
              <Route path="/admin/schedules/master" element={<CurrentTimetableMasterPage />} />
              <Route path="/admin/schedules/lookup" element={<ProfDutyPage />} />
              <Route path="/admin/schedules/import" element={<TimetableImportPage />} />
              <Route path="/admin/schedules/condica" element={<AttendanceBookPage />} />
              <Route path="/admin/schedules/laborator" element={<TimetableLabPage />} />
              <Route path="/admin/schedules/laborator/:draftId" element={<TimetableLabDraftPage />} />
              <Route path="/admin/subjects" element={<SubjectsPage />} />
              <Route path="/admin/rooms" element={<RoomsPage />} />
              <Route path="/admin/clubs" element={<ClubsVolunteerHub mode="admin" />} />
              <Route path="/admin/clubs/:id" element={<ClubDetailPage mode="admin" />} />
              <Route path="/admin/volunteer/:id" element={<VolunteerProjectDetailPage mode="admin" />} />
              <Route path="/admin/feedback" element={<FeedbackListPage mode="admin" />} />
              <Route path="/admin/feedback/new" element={<FeedbackEditorPage mode="admin" />} />
              <Route path="/admin/feedback/:id/edit" element={<FeedbackEditorPage mode="admin" />} />
              <Route path="/admin/feedback/:id/report" element={<FeedbackReportPage mode="admin" />} />
            </Route>

            {/* Student routes */}
            <Route
              element={
                <ProtectedRoute allowedRoles={["student"]}>
                  <StudentLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/student" element={<StudentDashboard />} />
              <Route path="/student/events" element={<StudentEventsPage />} />
              <Route path="/student/events/:id" element={<StudentEventDetailPage />} />
              <Route path="/student/tickets" element={<StudentTicketsPage />} />
              <Route path="/student/badge" element={<StudentBadgePage />} />
              <Route path="/student/scan/:eventId" element={<StudentScanPage />} />
              <Route path="/student/orar" element={<StudentSchedulePage />} />
              <Route path="/student/clubs" element={<StudentClubsPage />} />
              <Route path="/student/clubs/:id" element={<ClubDetailPage mode="student" />} />
              <Route path="/student/volunteer/:id" element={<VolunteerProjectDetailPage mode="student" />} />
              <Route path="/student/feedback" element={<StudentFeedbackPage />} />
              <Route path="/student/feedback/:id/fill" element={<FeedbackFillPage />} />
              <Route path="/student/volunteer/preview/:id" element={<VolunteerProjectPreviewPage />} />
              <Route path="/student/portfolio" element={<StudentPortfolioPage />} />
            </Route>

            {/* Teacher (profesor) routes */}
            <Route
              element={
                <ProtectedRoute allowedRoles={["teacher", "homeroom_teacher", "cse"]}>
                  <ProfLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/prof" element={<ProfDashboard />} />
              <Route path="/prof/events" element={<ProfEventsPage />} />
              <Route path="/prof/events/:id" element={<ProfEventDetailPage />} />
              <Route path="/prof/badge" element={<StudentBadgePage />} />
              <Route path="/prof/orar" element={<ProfDutyPage />} />
              <Route path="/prof/scan/:eventId" element={<ProfScanPage />} />
              <Route path="/prof/event/:eventId" element={<ProfEventParticipantsPage />} />
              <Route path="/prof/clubs" element={<ClubsVolunteerHub mode="cse" />} />
              <Route path="/prof/clubs/:id" element={<ClubDetailPage mode="cse" />} />
              <Route path="/prof/volunteer/:id" element={<VolunteerProjectDetailPage mode="cse" />} />
              <Route path="/prof/feedback" element={<FeedbackListPage mode="teacher" />} />
              <Route path="/prof/feedback/new" element={<FeedbackEditorPage mode="teacher" />} />
              <Route path="/prof/feedback/:id/edit" element={<FeedbackEditorPage mode="teacher" />} />
              <Route path="/prof/feedback/:id/report" element={<FeedbackReportPage mode="teacher" />} />
              <Route path="/prof/feedback/:id/fill" element={<FeedbackFillPage />} />
              <Route path="/prof/events/preview/:id" element={<EventPreviewPage />} />
              <Route path="/prof/volunteer/preview/:id" element={<VolunteerProjectPreviewPage />} />
            </Route>

            {/* Homeroom teacher routes */}
            <Route
              element={
                <ProtectedRoute allowedRoles={["homeroom_teacher"]}>
                  <TeacherLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/teacher" element={<TeacherDashboard />} />
              <Route path="/teacher/reports" element={<TeacherReportsPage />} />
              <Route path="/teacher/events/preview/:id" element={<EventPreviewPage />} />
              <Route path="/teacher/volunteer/preview/:id" element={<VolunteerProjectPreviewPage />} />
            </Route>

            {/* Coordinator routes */}
            <Route
              element={
                <ProtectedRoute allowedRoles={["coordinator_teacher"]}>
                  <CoordinatorLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/coordinator" element={<CoordinatorDashboard />} />
              <Route path="/coordinator/scan/:eventId" element={<ScanPage />} />
              <Route path="/coordinator/event/:eventId" element={<EventParticipantsPage />} />
            </Route>

            {/* Manager routes */}
            <Route
              element={
                <ProtectedRoute allowedRoles={["manager"]}>
                  <ManagerLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/manager" element={<ManagerDashboard />} />
              <Route path="/manager/sessions" element={<SessionReportPage />} />
              <Route path="/manager/events" element={<EventReportPage />} />
              <Route path="/manager/days" element={<DayReportPage />} />
              <Route path="/manager/classes" element={<ClassReportPage />} />
              <Route path="/manager/students" element={<StudentReportPage />} />
              <Route path="/manager/teachers" element={<TeacherReportPage />} />
              <Route path="/manager/incomplete" element={<IncompleteNormPage />} />
              <Route path="/manager/ismb-report" element={<ISMBReportPage />} />
            </Route>

            {/* Portfolio module (gated by module_access) */}
            <Route
              element={
                <PortfolioRoute>
                  <PortfolioLayout />
                </PortfolioRoute>
              }
            >
              <Route path="/portfolio" element={<PortfolioDashboard />} />
              <Route path="/portfolio/classes" element={<PortfolioClassesPage />} />
              <Route path="/portfolio/classes/:classId" element={<PortfolioStudentListPage />} />
              <Route path="/portfolio/classes/:classId/students/:studentId" element={<PortfolioStudentFilePage />} />
              <Route path="/portfolio/assignments" element={<PortfolioAssignmentsPage />} />
              <Route path="/portfolio/assignments/:id" element={<PortfolioAssignmentDetailPage />} />
              <Route path="/portfolio/involvement" element={<PortfolioInvolvementPage />} />
              <Route path="/portfolio/board-picker" element={<BoardPickerPage />} />
              <Route path="/portfolio/competitions" element={<PortfolioCompetitionsPage />} />
              <Route path="/portfolio/competitions/:id" element={<PortfolioCompetitionDetailPage />} />
              <Route path="/portfolio/documents" element={<PortfolioDocumentsPage />} />
              <Route path="/portfolio/journal" element={<PortfolioJournalPage />} />
              <Route path="/portfolio/teacher" element={<PortfolioTeacherPage />} />
              <Route path="/portfolio/reports" element={<PortfolioReportsPage />} />
            </Route>

            {/* Smart Lab (rezervări VR) */}
            <Route
              element={
                <SmartLabRoute>
                  <SmartLabLayout />
                </SmartLabRoute>
              }
            >
              <Route path="/smartlab" element={<SmartLabPage />} />
              <Route path="/smartlab/volunteers" element={<VrVolunteersPage />} />
            </Route>

            <Route
              path="/concursuri"
              element={
                <ProtectedRoute allowedRoles={["admin", "teacher", "homeroom_teacher", "cse", "manager"]}>
                  <CompetitionsPage />
                </ProtectedRoute>
              }
            />

            {/* Public routes (no auth) */}
            <Route path="/public/events" element={<PublicEventsPage />} />
            <Route path="/public/events/:id" element={<PublicEventBookingPage />} />
            <Route path="/public/tickets/:code" element={<PublicTicketViewPage />} />
            <Route path="/public/tickets" element={<PublicTicketViewPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/unsubscribe" element={<UnsubscribePage />} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
