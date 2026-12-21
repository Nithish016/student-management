import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Menu, Search, Settings, LogOut, UserCircle, CheckCheck } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Breadcrumbs } from './Breadcrumbs';
import { formatDate, getInitials } from '@/utils/formatters';

export function Navbar({
  user,
  basePath,
  navGroups = [],
  notifications = [],
  unreadCount = 0,
  onMarkAllRead,
  onOpenMobileMenu,
  onLogout,
}) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const flatNavItems = useMemo(
    () => navGroups.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label }))),
    [navGroups]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return flatNavItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
    );
  }, [searchQuery, flatNavItems]);

  const handleSearchSelect = (to) => {
    setSearchQuery('');
    setSearchFocused(false);
    navigate(to);
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 space-y-0.5">
          <Breadcrumbs basePath={basePath} />
          <p className="hidden text-[11px] text-slate-400 sm:block">
            Academic Year 2026–2027 • {user?.role} Workspace
          </p>
        </div>
      </div>

      {/* Right Controls: Quick Search, Notification Dropdown, Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Global Module Search */}
        <div className="relative hidden md:block w-56 lg:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
            placeholder="Jump to module..."
            className="h-9 pl-9 bg-slate-50/80 border-slate-200 text-xs"
          />
          {searchFocused && searchQuery.trim() && (
            <div className="absolute left-0 right-0 top-10 z-50 rounded-xl border border-slate-200 bg-white p-1.5 shadow-elevated">
              {searchResults.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400">No matching modules</p>
              ) : (
                searchResults.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.to}
                      type="button"
                      onMouseDown={() => handleSearchSelect(item.to)}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-900"
                    >
                      <Icon className="h-3.5 w-3.5 text-indigo-600" />
                      <span className="font-medium">{item.label}</span>
                      <span className="ml-auto text-[10px] text-slate-400">{item.group}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Notification Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
              <Bell className="h-5 w-5 text-slate-600" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-80 p-0">
            <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-slate-900">
                Notifications ({unreadCount} unread)
              </span>
              {unreadCount > 0 && onMarkAllRead && (
                <button
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline"
                >
                  <CheckCheck className="h-3 w-3" /> Mark all read
                </button>
              )}
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500">No recent notifications</p>
              ) : (
                notifications.slice(0, 5).map((n) => (
                  <Link
                    key={n._id}
                    to={`${basePath}/notifications`}
                    className={`block px-3.5 py-2.5 hover:bg-slate-50 transition-colors ${
                      !n.isRead ? 'bg-indigo-50/30' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-slate-900">{n.title}</p>
                      {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-600" />}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{n.message}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{formatDate(n.createdAt)}</p>
                  </Link>
                ))
              )}
            </div>
            <div className="border-t border-slate-100 p-2">
              <Link
                to={`${basePath}/notifications`}
                className="block rounded-lg py-1.5 text-center text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                View all notifications
              </Link>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="hidden h-6 w-px bg-slate-200 sm:block" />

        {/* Profile Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2.5 rounded-lg p-1 pr-2 hover:bg-slate-100 transition-colors focus:outline-none">
              <Avatar className="h-8 w-8">
                <AvatarFallback>{getInitials(user?.name)}</AvatarFallback>
              </Avatar>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-semibold text-slate-800">{user?.name}</p>
                <p className="text-[11px] text-slate-500">{user?.email}</p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56">
            <DropdownMenuLabel>
              <div className="flex items-center justify-between">
                <span>Signed in</span>
                <Badge>{user?.role}</Badge>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate(`${basePath}/settings`)}>
              <UserCircle className="h-4 w-4 text-slate-500" />
              My Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate(`${basePath}/settings`)}>
              <Settings className="h-4 w-4 text-slate-500" />
              Account Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onLogout} className="text-rose-600 focus:bg-rose-50 focus:text-rose-700">
              <LogOut className="h-4 w-4" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
