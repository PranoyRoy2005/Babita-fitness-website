import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarClock,
  CreditCard,
  Inbox,
  LayoutDashboard,
  Scale,
  Settings,
  UserCircle,
  Users,
} from 'lucide-react';
import { DataProvider, useData } from './store/DataContext';
import { ToastProvider } from './components/ui/Toast';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoadingState } from './components/ui/States';
import { PublicLayout } from './components/layout/PublicLayout';
import { DashboardLayout, type SidebarItem } from './components/layout/DashboardLayout';

// Eagerly load the homepage for fast initial landing paint
import { HomePage } from './pages/public/HomePage';

// Lazy-load secondary public pages
const AboutPage = lazy(() =>
  import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const ProgramsPage = lazy(() =>
  import('./pages/public/ProgramsPage').then((m) => ({ default: m.ProgramsPage }))
);
const GalleryPage = lazy(() =>
  import('./pages/public/GalleryPage').then((m) => ({ default: m.GalleryPage }))
);
const ApplyPage = lazy(() =>
  import('./pages/public/ApplyPage').then((m) => ({ default: m.ApplyPage }))
);
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const LoginPage = lazy(() =>
  import('./pages/public/LoginPage').then((m) => ({ default: m.LoginPage }))
);

// Lazy-load Admin dashboard chunks (keeps Recharts and admin logic off the public bundle)
const AdminOverview = lazy(() =>
  import('./pages/admin/AdminOverview').then((m) => ({ default: m.AdminOverview }))
);
const AdminStudents = lazy(() =>
  import('./pages/admin/AdminStudents').then((m) => ({ default: m.AdminStudents }))
);
const AdminBatches = lazy(() =>
  import('./pages/admin/AdminBatches').then((m) => ({ default: m.AdminBatches }))
);
const AdminAttendance = lazy(() =>
  import('./pages/admin/AdminAttendance').then((m) => ({ default: m.AdminAttendance }))
);
const AdminFees = lazy(() =>
  import('./pages/admin/AdminFees').then((m) => ({ default: m.AdminFees }))
);
const AdminWeight = lazy(() =>
  import('./pages/admin/AdminWeight').then((m) => ({ default: m.AdminWeight }))
);
const AdminInquiries = lazy(() =>
  import('./pages/admin/AdminInquiries').then((m) => ({ default: m.AdminInquiries }))
);
const AdminSettings = lazy(() =>
  import('./pages/admin/AdminSettings').then((m) => ({ default: m.AdminSettings }))
);

// Lazy-load Student portal chunks
const StudentDashboard = lazy(() =>
  import('./pages/student/StudentDashboard').then((m) => ({ default: m.StudentDashboard }))
);
const StudentProfile = lazy(() =>
  import('./pages/student/StudentProfile').then((m) => ({ default: m.StudentProfile }))
);
const StudentSchedule = lazy(() =>
  import('./pages/student/StudentSchedule').then((m) => ({ default: m.StudentSchedule }))
);
const StudentAttendance = lazy(() =>
  import('./pages/student/StudentAttendance').then((m) => ({ default: m.StudentAttendance }))
);
const StudentFees = lazy(() =>
  import('./pages/student/StudentFees').then((m) => ({ default: m.StudentFees }))
);
const StudentWeight = lazy(() =>
  import('./pages/student/StudentWeight').then((m) => ({ default: m.StudentWeight }))
);

function RouteFallback() {
  return <LoadingState label="Loading page..." />;
}

function RequireRole({ role, children }: { role: 'admin' | 'student'; children: React.ReactNode }) {
  const { user, authLoading } = useData();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-6 w-6 rounded-full border-2 border-[#C8D6C9] border-t-[#1B3B2B] animate-spin" />
          <p className="text-xs text-[#5D6B61]">Verifying studio access...</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.role !== role) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/student'} replace />;
  }
  return <>{children}</>;
}

function AdminShell() {
  const { inquiries } = useData();
  const newInquiryCount = inquiries.filter((i) => i.inquiry_status === 'New').length;

  const items: SidebarItem[] = [
    { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
    { label: 'Students', to: '/admin/students', icon: Users },
    { label: 'Classes & Batches', to: '/admin/batches', icon: CalendarClock },
    { label: 'Attendance', to: '/admin/attendance', icon: CalendarCheck },
    { label: 'Fees', to: '/admin/fees', icon: CreditCard },
    { label: 'Weight Monitoring', to: '/admin/weight', icon: Scale },
    { label: 'Inquiries', to: '/admin/inquiries', icon: Inbox, count: newInquiryCount },
    { label: 'Settings', to: '/admin/settings', icon: Settings },
  ];

  return (
    <RequireRole role="admin">
      <DashboardLayout areaLabel="Admin Dashboard" title="Admin Dashboard" items={items} />
    </RequireRole>
  );
}

function StudentShell() {
  const items: SidebarItem[] = [
    { label: 'Dashboard', to: '/student', icon: LayoutDashboard, end: true },
    { label: 'My Profile', to: '/student/profile', icon: UserCircle },
    { label: 'My Schedule', to: '/student/schedule', icon: CalendarClock },
    { label: 'My Attendance', to: '/student/attendance', icon: CalendarCheck },
    { label: 'My Fees', to: '/student/fees', icon: CreditCard },
    { label: 'My Weight Progress', to: '/student/weight', icon: Scale },
  ];

  return (
    <RequireRole role="student">
      <DashboardLayout areaLabel="Student Portal" title="Student Portal" items={items} />
    </RequireRole>
  );
}

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Babita Fitness — Yoga Coaching & Wellness',
  '/about': 'About Babita Roy — Babita Fitness',
  '/programs': 'Yoga Programs & Classes — Babita Fitness',
  '/gallery': 'Studio Gallery — Babita Fitness',
  '/apply': 'Apply for Yoga Classes — Babita Fitness',
  '/contact': 'Contact — Babita Fitness',
  '/login': 'Sign In — Babita Fitness',
  '/admin': 'Admin Overview — Babita Fitness',
  '/admin/students': 'Students — Admin | Babita Fitness',
  '/admin/batches': 'Classes & Batches — Admin | Babita Fitness',
  '/admin/attendance': 'Attendance — Admin | Babita Fitness',
  '/admin/fees': 'Fees & Payments — Admin | Babita Fitness',
  '/admin/weight': 'Weight Monitoring — Admin | Babita Fitness',
  '/admin/inquiries': 'Inquiries — Admin | Babita Fitness',
  '/admin/settings': 'Settings — Admin | Babita Fitness',
  '/student': 'Student Dashboard — Babita Fitness',
  '/student/profile': 'My Profile — Babita Fitness',
  '/student/schedule': 'My Schedule — Babita Fitness',
  '/student/attendance': 'My Attendance — Babita Fitness',
  '/student/fees': 'My Fees — Babita Fitness',
  '/student/weight': 'My Weight Progress — Babita Fitness',
};

function RouteMetaSync() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = ROUTE_TITLES[pathname] ?? 'Babita Fitness — Yoga Coaching & Wellness';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <DataProvider>
          <BrowserRouter>
            <RouteMetaSync />
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Public Website */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/programs" element={<ProgramsPage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/apply" element={<ApplyPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                </Route>

                {/* Sign In */}
                <Route path="/login" element={<LoginPage />} />

                {/* Admin Dashboard */}
                <Route path="/admin" element={<AdminShell />}>
                  <Route index element={<AdminOverview />} />
                  <Route path="students" element={<AdminStudents />} />
                  <Route path="batches" element={<AdminBatches />} />
                  <Route path="attendance" element={<AdminAttendance />} />
                  <Route path="fees" element={<AdminFees />} />
                  <Route path="weight" element={<AdminWeight />} />
                  <Route path="inquiries" element={<AdminInquiries />} />
                  <Route path="settings" element={<AdminSettings />} />
                </Route>

                {/* Student Portal */}
                <Route path="/student" element={<StudentShell />}>
                  <Route index element={<StudentDashboard />} />
                  <Route path="profile" element={<StudentProfile />} />
                  <Route path="schedule" element={<StudentSchedule />} />
                  <Route path="attendance" element={<StudentAttendance />} />
                  <Route path="fees" element={<StudentFees />} />
                  <Route path="weight" element={<StudentWeight />} />
                </Route>

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </DataProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
