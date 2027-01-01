import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, Menu, X } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { cn, getInitials } from '../../lib/format';

export interface SidebarItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  count?: number;
}

interface DashboardLayoutProps {
  areaLabel: string;
  title: string;
  items: SidebarItem[];
}

export function DashboardLayout({ areaLabel, title, items }: DashboardLayoutProps) {
  const { settings, user, logout } = useData();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-[#E5DFD2] px-6 py-5">
        <Link to="/" className="font-serif text-lg font-medium text-[#163324] whitespace-nowrap">
          {settings.brandName}
        </Link>
        <p className="mt-1 text-xs text-[#5D6B61]">{areaLabel}</p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label={areaLabel}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between gap-3 rounded-sm px-3 py-2.5 text-sm transition-colors duration-150 whitespace-nowrap',
                  isActive
                    ? 'bg-[#1B3B2B] text-[#FDFCF9] font-medium'
                    : 'text-[#3A473E] hover:bg-[#EFEAE0] hover:text-[#163324]'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-[#DCE5DC]' : 'text-[#5F7A61]'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={cn(
                        'text-xs tabular-nums',
                        isActive ? 'text-[#DCE5DC]' : 'text-[#73573E] font-medium'
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-[#E5DFD2] p-4 space-y-3">
        <div className="flex items-center gap-3 px-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#EBF0EB] text-xs font-medium text-[#1B3B2B]">
            {getInitials(user?.name ?? 'BF')}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[#1C261F]">{user?.name}</p>
            <p className="truncate text-xs text-[#5D6B61]">{user?.email}</p>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-sm px-2 py-2 text-xs text-[#526056] hover:bg-[#EFEAE0] hover:text-[#163324] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Public Website
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-sm px-2 py-2 text-xs text-[#8F2D27] hover:bg-[#F4E3E1] transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#1C261F] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#E3DDD0] bg-[#FDFCF9] sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#102419]/45"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#FDFCF9] border-r border-[#E3DDD0] h-full shadow-xl">
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="absolute right-3 top-4 inline-flex h-9 w-9 items-center justify-center rounded-sm text-[#5D6B61] hover:bg-[#F3EFE6] cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E3DDD0] bg-[#FAF8F3]/95 backdrop-blur-sm px-5 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[#DDD5C5] text-[#1B3B2B] lg:hidden cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#6B776E] whitespace-nowrap">{title}</span>
              <span className="hidden sm:inline text-[#B9B09F]">/</span>
              <span className="font-medium text-[#163324] truncate">{settings.brandName}</span>
            </div>
          </div>

          <Link
            to="/"
            className="text-xs font-medium text-[#4B584F] hover:text-[#163324] transition-colors whitespace-nowrap shrink-0"
          >
            View Website
          </Link>
        </header>

        <main className="flex-1 px-5 py-7 lg:px-8 lg:py-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
