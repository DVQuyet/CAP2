import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ProtectedRoute from "../shared/components/ProtectedRoute";
import RouteErrorBoundary from "../shared/components/RouteErrorBoundary";
import UserLayout from "../layouts/PublicLayout";

// Layout theo vai trò chỉ tải khi vào khu đăng nhập (kéo theo socket, chuông thông báo, chatbot).
const AdminLayout = lazy(() => import("../layouts/AdminLayout"));
const ManagerLayout = lazy(() => import("../layouts/ManagerLayout"));
const MemberLayout = lazy(() => import("../layouts/MemberLayout"));
const Login = lazy(() => import("../features/auth/pages/Login"));
const Register = lazy(() => import("../features/auth/pages/Register"));
const Home = lazy(() => import("../features/public/pages/Home"));
const NotFound = lazy(() => import("../features/public/pages/NotFound"));
const FeatureDetailPage = lazy(() => import("../features/public/pages/FeatureDetailPage"));
const BenefitsDetailPage = lazy(() => import("../features/public/pages/BenefitsDetailPage"));
const NewsDetailPage = lazy(() => import("../features/public/pages/NewsDetailPage"));
const NewsArticlePage = lazy(() => import("../features/public/pages/NewsArticlePage"));
const GuideDetailPage = lazy(() => import("../features/public/pages/GuideDetailPage"));
const LegalPage = lazy(() => import("../features/public/pages/LegalPage"));
const ClanRegister = lazy(() => import("../features/clan/pages/ClanRegister"));
const ForgotPassword = lazy(() => import("../features/auth/pages/ForgotPassword"));
const AuthCallback = lazy(() => import("../features/auth/pages/AuthCallback"));
const Waiting = lazy(() => import("../features/auth/pages/Waiting"));
const AccountDisabled = lazy(() => import("../features/auth/pages/AccountDisabled"));
const InviteAccept = lazy(() => import("../features/auth/pages/InviteAccept"));
const CompleteProfile = lazy(() => import("../features/auth/pages/CompleteProfile"));
const InvitationPage = lazy(() => import("../features/invitations/pages/InvitationPage"));

const DashboardHome = lazy(() => import("../features/admin/pages/DashboardHome"));
const GenealogyManagement = lazy(() => import("../features/admin/pages/GenealogyManagement"));
const PostsPage = lazy(() => import("../features/admin/pages/PostsPage"));
const MembersPage = lazy(() => import("../features/admin/pages/MembersPage"));
const LandingManagement = lazy(() => import("../features/admin/pages/LandingManagement"));

const AccountPage = lazy(() => import("../features/manager/pages/AccountPage"));
const GenealogySection = lazy(() => import("../features/tree/pages/ManagerGenealogy"));
const ManagerDashboard = lazy(() => import("../features/manager/pages/ManagerDashboard"));
const PendingApprovals = lazy(() => import("../features/manager/pages/PendingApprovals"));
const BillingPage = lazy(() => import("../features/billing-payment/pages/BillingPage"));
const ClanFundPage = lazy(() => import("../features/fund/pages/ClanFundPage"));
const MemberFundPage = lazy(() => import("../features/fund/pages/MemberFundPage"));

const FamilyTreePage = lazy(() => import("../features/tree/pages/UserFamilyTree"));
const GenealogyBookPage = lazy(() => import("../features/genealogy-book/pages/GenealogyBookPage"));
const ClanStatsPage = lazy(() => import("../features/stats/pages/ClanStatsPage"));
const DuplicatesPage = lazy(() => import("../features/duplicates/pages/DuplicatesPage"));
const MemberDashboard = lazy(() => import("../features/member/pages/MemberDashboard"));
const MemberProfile = lazy(() => import("../features/member/pages/MemberProfile"));
const MemberSubmissions = lazy(() => import("../features/member/pages/MemberSubmissions"));
const TaskManagementPage = lazy(() => import("../features/events-tasks/pages/TaskManagementPage"));
const MemberTaskRedirect = lazy(() => import("../features/events-tasks/pages/MemberTaskRedirect"));
const GeneralPosts = lazy(() => import("../features/posts/pages/GeneralPosts"));
const TimeCapsulePage = lazy(() => import("../features/time-capsule/pages/TimeCapsulePage"));
const VietnamCalendarPage = lazy(() => import("../features/calendar/pages/VietnamCalendarPage"));

// Lỗi render của một trang chỉ thay phần nội dung; layout và thanh điều hướng vẫn còn.
function PageBoundary() {
  return (<RouteErrorBoundary><Outlet /></RouteErrorBoundary>);
}

function RouteFallback() {
  const { t } = useTranslation();
  return (
  <div
    role="status"
    aria-busy="true"
    aria-label={t("common.loadingAria")}
    style={{ display: "grid", placeItems: "center", minHeight: "40vh", color: "#9a3412" }}
  >
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: "50%",
        border: "4px solid rgba(124, 45, 18, 0.15)",
        borderTopColor: "#7c2d12",
        animation: "route-spin 0.8s linear infinite",
      }}
    />
    <style>{"@keyframes route-spin{to{transform:rotate(360deg)}}"}</style>
  </div>
  );
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/clan-register" element={<ClanRegister />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/forgot-password" element={<Navigate to="/forgot" replace />} />
        <Route path="/waiting" element={<Waiting />} />
        <Route path="/account-disabled" element={<AccountDisabled />} />
        <Route path="/invite/accept" element={<InviteAccept />} />

        <Route element={<ProtectedRoute allowedRoles={["member", "manager", "admin"]} />}>
          <Route path="/complete-profile" element={<CompleteProfile />} />
        </Route>

        {/* Public Routes under UserLayout */}
        <Route element={<UserLayout />}>
          <Route element={<PageBoundary />}>
            <Route path="/" element={<Home />} />
            <Route path="/tinh-nang" element={<FeatureDetailPage />} />
            <Route path="/loi-ich" element={<BenefitsDetailPage />} />
            <Route path="/tin-tuc" element={<NewsDetailPage />} />
            <Route path="/tin-tuc/:id" element={<NewsArticlePage />} />
            <Route path="/huong-dan" element={<GuideDetailPage />} />
            <Route path="/privacy-policy" element={<LegalPage type="privacy" />} />
            <Route path="/terms" element={<LegalPage type="terms" />} />
            <Route path="/delete-data" element={<LegalPage type="deleteData" />} />
          </Route>
        </Route>

        {/* Protected Member Portal Routes */}
        <Route element={<ProtectedRoute allowedRoles={["member", "manager", "admin"]} />}>
          <Route element={<MemberLayout />}>
            <Route element={<PageBoundary />}>
              <Route path="/user/dashboard" element={<MemberDashboard />} />
              <Route path="/user/family-tree" element={<FamilyTreePage />} />
              <Route path="/user/genealogy-book" element={<GenealogyBookPage role="member" />} />
              <Route path="/user/stats" element={<ClanStatsPage role="member" />} />
              <Route path="/user/posts" element={<GeneralPosts />} />
              <Route path="/posts/general" element={<GeneralPosts />} />
              <Route path="/user/time-capsule" element={<TimeCapsulePage />} />
              {/* Việc được giao: backend (route.memberTasks) chỉ cho member; manager/admin dùng /manager/tasks, /dashboard/tasks. */}
              <Route element={<ProtectedRoute allowedRoles={["member"]} />}>
                <Route path="/user/tasks" element={<TaskManagementPage role="member" />} />
                <Route path="/member/tasks/:taskId" element={<MemberTaskRedirect />} />
              </Route>
              <Route path="/user/submissions" element={<MemberSubmissions />} />
              <Route path="/user/profile" element={<MemberProfile />} />
              <Route path="/user/fund" element={<MemberFundPage />} />
              <Route path="/user/calendar" element={<VietnamCalendarPage />} />
            </Route>
          </Route>
        </Route>

        {/* Protected Manager Routes */}
        <Route element={<ProtectedRoute allowedRoles={["manager", "admin"]} />}>
          <Route element={<ManagerLayout />}>
            <Route element={<PageBoundary />}>
              <Route path="/manager" element={<Navigate to="/manager/dashboard" replace />} />
              <Route path="/manager/dashboard" element={<ManagerDashboard />} />
              <Route path="/manager/account" element={<AccountPage />} />
              <Route path="/manager/invitations" element={<InvitationPage />} />
              <Route path="/manager/genealogy" element={<GenealogySection />} />
              <Route path="/manager/genealogy-book" element={<GenealogyBookPage role="manager" />} />
              <Route path="/manager/stats" element={<ClanStatsPage role="manager" />} />
              <Route path="/manager/duplicates" element={<DuplicatesPage />} />
              <Route path="/manager/tasks" element={<TaskManagementPage role="manager" />} />
              <Route path="/manager/tasks/:taskId" element={<TaskManagementPage role="manager" />} />
              <Route path="/manager/time-capsule" element={<TimeCapsulePage />} />
              <Route path="/manager/posts" element={<GeneralPosts />} />
              <Route path="/manager/pending" element={<PendingApprovals />} />
              <Route path="/manager/media" element={<Navigate to="/manager/posts" replace />} />
              <Route path="/manager/billing" element={<BillingPage />} />
              <Route path="/manager/fund" element={<ClanFundPage />} />
              <Route path="/manager/calendar" element={<VietnamCalendarPage />} />
            </Route>
          </Route>
        </Route>

        {/* Protected Admin Routes */}
        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
          <Route element={<AdminLayout />}>
            <Route element={<PageBoundary />}>
              <Route path="/dashboard" element={<DashboardHome />} />
              <Route path="/dashboard/genealogy" element={<GenealogyManagement />} />
              <Route path="/dashboard/stats" element={<ClanStatsPage role="admin" />} />
              <Route path="/dashboard/posts" element={<PostsPage />} />
              <Route path="/dashboard/posts/clan/:clanId" element={<PostsPage />} />
              <Route path="/dashboard/tasks" element={<TaskManagementPage role="admin" />} />
              <Route path="/dashboard/tasks/clan/:clanId" element={<TaskManagementPage role="admin" />} />
              <Route path="/dashboard/members" element={<MembersPage />} />
              <Route path="/dashboard/landing" element={<LandingManagement />} />
              <Route path="/dashboard/invitations" element={<InvitationPage />} />
              <Route path="/dashboard/events" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard/gallery" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard/billing" element={<BillingPage />} />
              <Route path="/dashboard/calendar" element={<VietnamCalendarPage />} />
            </Route>
          </Route>
        </Route>

        {/* Redirects & 404 */}
        <Route path="/account" element={<Navigate to="/dashboard" replace />} />
        <Route path="/admin" element={<Navigate to="/dashboard" replace />} />
        <Route path="/member" element={<Navigate to="/user/dashboard" replace />} />
        <Route path="/root/user" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
