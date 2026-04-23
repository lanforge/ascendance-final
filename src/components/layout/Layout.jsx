import React, { useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { 
  LayoutDashboard, 
  Ticket, 
  Receipt, 
  Users, 
  Settings, 
  Menu, 
  X,
  Folders,
  LogOut,
  Bell,
  Search
} from 'lucide-react';
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs) {
  return twMerge(clsx(inputs));
}

const menuItems = [
  { text: 'Dashboard', icon: LayoutDashboard, path: '/' },
  { text: 'Tickets', icon: Ticket, path: '/tickets' },
  { text: 'Invoices', icon: Receipt, path: '/invoices' },
  { text: 'Customers', icon: Users, path: '/customers' },
  { text: 'Staff', icon: Users, path: '/staff', requireAdmin: true },
  { text: 'Categories', icon: Folders, path: '/categories', requireAdmin: true },
  { text: 'Settings', icon: Settings, path: '/settings', requireAdmin: true },
];

const SidebarContent = ({ user, location, setMobileOpen, logout }) => (
  <div className="flex flex-col h-full bg-slate-900 border-r border-slate-800 text-slate-300 w-64">
    <div className="p-4 sm:p-6 flex items-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20 text-white font-bold text-xl">
        A
      </div>
      <div>
        <h1 className="font-bold text-slate-50 leading-tight tracking-tight">Ascendance</h1>
        <p className="text-[10px] font-semibold text-slate-500 tracking-widest uppercase">Admin Portal</p>
      </div>
    </div>

    <div className="px-4 pb-2">
      <p className="text-xs font-semibold text-slate-500 tracking-wider">MENU</p>
    </div>

    <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
      {menuItems.map((item) => {
        if (item.requireAdmin && user?.role !== 'admin') return null;
        const isActive = location.pathname === item.path;
        const Icon = item.icon;
        
        return (
          <Link
            key={item.text}
            to={item.path}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 text-sm font-medium",
              isActive 
                ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shadow-sm" 
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
            )}
            onClick={() => setMobileOpen(false)}
          >
            <Icon className={cn("w-5 h-5", isActive ? "text-indigo-400" : "text-slate-500")} />
            {item.text}
          </Link>
        );
      })}
    </nav>

    <div className="p-4 border-t border-slate-800">
      <div className="flex items-center gap-3 mb-4 px-2">
        <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">
          {user?.username?.charAt(0) || 'A'}
        </div>
        <div className="flex-1 overflow-hidden">
          <p className="text-sm font-semibold text-slate-200 truncate">
            {user?.username || 'Admin User'}
          </p>
          <p className="text-xs text-slate-500 capitalize">
            {user?.role || 'Administrator'}
          </p>
        </div>
      </div>
      <button
        onClick={logout}
        className="flex items-center justify-center gap-2 w-full py-2 px-4 rounded-lg border border-slate-700 text-slate-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 transition-colors text-sm font-medium"
      >
        <LogOut className="w-4 h-4" />
        Sign Out
      </button>
    </div>
  </div>
);

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { user, logout } = useAuth();

  const toggleSidebar = () => setMobileOpen(!mobileOpen);

  return (
    <div className="flex min-h-screen bg-slate-950">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={toggleSidebar}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:block",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <SidebarContent user={user} location={location} setMobileOpen={setMobileOpen} logout={logout} />
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 bg-slate-900/50 backdrop-blur-md border-b border-slate-800 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <button
              onClick={toggleSidebar}
              className="p-2 -ml-2 rounded-lg text-slate-400 hover:bg-slate-800 focus:outline-none lg:hidden"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className="hidden sm:flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 focus-within:border-indigo-500/50 focus-within:ring-1 focus-within:ring-indigo-500/50 transition-all">
              <Search className="w-4 h-4 text-slate-500" />
              <input 
                type="text" 
                placeholder="Search..." 
                className="bg-transparent border-none outline-none text-sm text-slate-200 placeholder:text-slate-600 w-64"
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button className="relative p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-indigo-500 ring-2 ring-slate-900"></span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-auto">
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
