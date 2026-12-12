import { ChevronDown, ChevronRight, Droplets, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { NAV_BY_ROLE } from '../../routes/navConfig';
import { ROLE_LABELS } from '../../utils/constants';

const isChildMatch = (child, pathname, search) => {
  const full = `${pathname}${search}`;
  if (child.to.includes('?')) {
    if (full === child.to) return true;
  } else if (pathname === child.to) {
    return true;
  }
  return Boolean(child.matchPaths?.some((p) => pathname === p));
};

export const Sidebar = ({ mobileOpen, onClose }) => {
  const { user } = useAuth();
  const location = useLocation();
  const items = NAV_BY_ROLE[user?.role] || [];

  const getActiveGroupId = () => {
    const match = items.find(
      (it) =>
        it.children &&
        it.children.some((c) => isChildMatch(c, location.pathname, location.search))
    );
    return match?.id || null;
  };

  const [openGroup, setOpenGroup] = useState(getActiveGroupId);

  useEffect(() => {
    const activeId = getActiveGroupId();
    if (activeId) setOpenGroup(activeId);
  }, [location.pathname, location.search]);

  const toggleGroup = (id) => {
    setOpenGroup((prev) => (prev === id ? null : id));
  };

  const navContent = (
    <div className="flex h-full flex-col border-r border-slate-200/80 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5 dark:border-slate-800">
        <Link to="/" onClick={onClose} className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white shadow-2xs">
            <Droplets className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              AquaGrid
            </span>
            <p className="text-[10px] font-medium text-slate-400">Water Operations</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {user?.organizationId?.name && (
        <div className="mx-3 mt-3 rounded-lg border border-slate-200/70 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
          <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Community
          </p>
          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
            {user.organizationId.name}
          </p>
        </div>
      )}

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const Icon = item.icon;

          if (item.children) {
            const isExpanded = openGroup === item.id;
            const hasActiveChild = item.children.some((c) =>
              isChildMatch(c, location.pathname, location.search)
            );
            return (
              <div key={item.id} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => toggleGroup(item.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    hasActiveChild
                      ? 'bg-sky-50/80 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {isExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                  )}
                </button>

                {isExpanded && (
                  <div className="ml-4 space-y-0.5 border-l border-slate-200 pl-3 pt-0.5 dark:border-slate-800">
                    {item.children.map((child) => {
                      const active = isChildMatch(child, location.pathname, location.search);
                      return (
                        <Link
                          key={child.to}
                          to={child.to}
                          onClick={onClose}
                          className={`block rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                          }`}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-100 px-4 py-3 text-xs dark:border-slate-800">
        <p className="truncate font-semibold text-slate-900 dark:text-white">{user?.name}</p>
        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
          {ROLE_LABELS[user?.role] || user?.role}
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 lg:block">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />
          <aside className="relative z-10 w-64 max-w-[82vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
};
