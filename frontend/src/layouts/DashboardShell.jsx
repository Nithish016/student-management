import React, { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useAuth } from '@/context/AuthContext';
import { notificationApi } from '@/services/edumanageApi';
import { fetchUnreadNotifications } from '@/store/slices/notificationsSlice';
import { toggleSidebar, setMobileDrawerOpen } from '@/store/slices/uiSlice';
import { Sidebar } from '@/components/common/Sidebar';
import { Navbar } from '@/components/common/Navbar';
import { cn } from '@/lib/utils';

export function DashboardShell({ navGroups, portalTitle, basePath }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { items: notifications, unreadCount } = useSelector((state) => state.notifications);
  const { sidebarCollapsed, mobileDrawerOpen } = useSelector((state) => state.ui);

  useEffect(() => {
    dispatch(fetchUnreadNotifications());
    const timer = setInterval(() => dispatch(fetchUnreadNotifications()), 60000);
    return () => clearInterval(timer);
  }, [dispatch]);

  const handleMarkAllRead = async () => {
    try {
      await notificationApi.markAllRead();
      dispatch(fetchUnreadNotifications());
    } catch {
      // silent
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 lg:block sticky top-0 h-screen transition-all duration-200',
          sidebarCollapsed ? 'w-20' : 'w-64'
        )}
      >
        <Sidebar
          navGroups={navGroups}
          portalTitle={portalTitle}
          basePath={basePath}
          user={user}
          onLogout={handleLogout}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => dispatch(toggleSidebar())}
        />
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => dispatch(setMobileDrawerOpen(false))}
          />
          <aside className="relative z-10 w-64 max-w-[82vw]">
            <Sidebar
              navGroups={navGroups}
              portalTitle={portalTitle}
              basePath={basePath}
              user={user}
              onLogout={handleLogout}
              isMobile
              onCloseMobile={() => dispatch(setMobileDrawerOpen(false))}
            />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <Navbar
          user={user}
          basePath={basePath}
          navGroups={navGroups}
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkAllRead={handleMarkAllRead}
          onOpenMobileMenu={() => dispatch(setMobileDrawerOpen(true))}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
