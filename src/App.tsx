import React, { useEffect } from 'react';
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
import { PublicLayout } from './components/layout/PublicLayout';
import { DashboardLayout, type SidebarItem } from './components/layout/DashboardLayout';

// Public pages
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { ProgramsPage } from './pages/public/ProgramsPage';
import { GalleryPage } from './pages/public/GalleryPage';
import { ApplyPage } from './pages/public/ApplyPage';
import { ContactPage } from './pages/public/ContactPage';
import { LoginPage } from './pages/public/LoginPage';

// Admin pages
import { AdminOverview } from './pages/admin/AdminOverview';
import { AdminStudents } from './pages/admin/AdminStudents';
import { AdminBatches } from './pages/admin/AdminBatches';
import { AdminAttendance } from './pages/admin/AdminAttendance';
import { AdminFees } from './pages/admin/AdminFees';
import { AdminWeight } from './pages/admin/AdminWeight';
import { AdminInquiries } from './pages/admin/AdminInquiries';
import { AdminSettings } from './pages/admin/AdminSettings';

// Student pages
import { StudentDashboard } from './pages/student/StudentDashboard';
import { StudentProfile } from './pages/student/StudentProfile';
import { StudentSchedule } from './pages/student/StudentSchedule';
import { StudentAttendance } from './pages/student/StudentAttendance';
import { StudentFees } from './pages/student/StudentFees';
import { StudentWeight } from './pages/student/StudentWeight';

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
    window.scrollTo({ top: 0, behavior: 'auto' });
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
          </BrowserRouter>
        </DataProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
