import { useEffect } from 'react';
import { useAuth } from './context/AuthContext.js';
import { getDefaultRouteForRole, useRoute } from './router/useRoute.js';
import { AppShell } from './components/layout/AppShell.js';
import { ErrorBoundary } from './components/layout/ErrorBoundary.js';
import { LoadingState } from './components/common/LoadingState.js';

import { LoginPage } from './pages/LoginPage.js';
import { StudentDashboardPage } from './pages/StudentDashboardPage.js';
import { SubmitComplaintPage } from './pages/SubmitComplaintPage.js';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage.js';
import { FacultyDashboardPage } from './pages/FacultyDashboardPage.js';
import { HodDashboardPage } from './pages/HodDashboardPage.js';
import { AdminDashboardPage } from './pages/AdminDashboardPage.js';
import { NotificationsPage } from './pages/NotificationsPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';

export function AppContent() {
  const { user, isBootstrapping: loading } = useAuth();
  const { route, navigate } = useRoute();

  // Redirect handling
  useEffect(() => {
    if (loading) return;

    if (!user) {
      if (route.name !== 'login') {
        navigate('/login');
      }
    } else {
      if (route.name === 'root' || route.name === 'login') {
        navigate(getDefaultRouteForRole(user.role));
      }
    }
  }, [user, loading, route.name, navigate]);

  if (loading) {
    return (
      <div className="login-wrapper">
        <LoadingState message="Initializing secure session..." />
      </div>
    );
  }

  const renderContent = () => {
    if (!user) {
      return <LoginPage onNavigate={navigate} />;
    }

    switch (route.name) {
      case 'root':
      case 'login':
        return <LoadingState message="Redirecting to dashboard..." />;

      case 'student':
        return user.role === 'student' ? (
          <StudentDashboardPage onNavigate={navigate} />
        ) : (
          <NotFoundPage path="/student" onNavigate={navigate} />
        );

      case 'complaint_new':
        return user.role === 'student' ? (
          <SubmitComplaintPage onNavigate={navigate} />
        ) : (
          <NotFoundPage path="/complaints/new" onNavigate={navigate} />
        );

      case 'complaint_detail':
        return <ComplaintDetailPage complaintId={route.id} onNavigate={navigate} />;

      case 'faculty':
        return user.role === 'faculty' ? (
          <FacultyDashboardPage onNavigate={navigate} />
        ) : (
          <NotFoundPage path="/faculty" onNavigate={navigate} />
        );

      case 'hod':
        return user.role === 'hod' ? (
          <HodDashboardPage onNavigate={navigate} />
        ) : (
          <NotFoundPage path="/hod" onNavigate={navigate} />
        );

      case 'admin':
      case 'admin_users':
      case 'admin_directories':
      case 'admin_audit':
      case 'admin_support':
        return user.role === 'admin' ? (
          <AdminDashboardPage
            initialTab={
              route.name === 'admin_users'
                ? 'users'
                : route.name === 'admin_directories'
                ? 'directories'
                : route.name === 'admin_audit'
                ? 'audit'
                : route.name === 'admin_support'
                ? 'support'
                : 'metrics'
            }
            onNavigate={navigate}
          />
        ) : (
          <NotFoundPage path="/admin" onNavigate={navigate} />
        );

      case 'notifications':
        return <NotificationsPage onNavigate={navigate} />;

      case 'not_found':
      default:
        return <NotFoundPage path={route.name === 'not_found' ? route.path : window.location.pathname} onNavigate={navigate} />;
    }
  };

  const getPageTitle = () => {
    switch (route.name) {
      case 'login':
        return 'Sign In';
      case 'student':
        return 'Student Grievances';
      case 'complaint_new':
        return 'Submit Grievance';
      case 'complaint_detail':
        return 'Grievance Detail';
      case 'faculty':
        return 'Faculty Queue';
      case 'hod':
        return 'Department Triage';
      case 'admin':
      case 'admin_users':
      case 'admin_directories':
      case 'admin_audit':
      case 'admin_support':
        return 'System Administration';
      case 'notifications':
        return 'Notifications';
      default:
        return 'CampusDesk';
    }
  };

  return (
    <AppShell
      title={getPageTitle()}
      currentPath={window.location.pathname}
      onNavigate={navigate}
    >
      <ErrorBoundary>{renderContent()}</ErrorBoundary>
    </AppShell>
  );
}

export function App() {
  return <AppContent />;
}
