import { useState } from "react";
import { Navigate, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";
import { cn, initials } from "../lib/format";
import {
  IconClose,
  IconHistory,
  IconLogOut,
  IconMenu,
  IconOverview,
  IconScale,
  IconSettings,
  IconSparkles,
  IconTarget,
  IconTransactions,
  IconTwin,
} from "./icons";
import { Badge, Button, Spinner } from "./ui";
import { NotificationsMenu } from "./NotificationsMenu";

const NAV = [
  { to: "/app", label: "Overview", icon: IconOverview, end: true },
  { to: "/app/twin", label: "Financial Twin", icon: IconTwin },
  { to: "/app/transactions", label: "Transactions", icon: IconTransactions },
  { to: "/app/goals", label: "Goals", icon: IconTarget },
  { to: "/app/ask", label: "Ask AI", icon: IconSparkles },
  { to: "/app/analyse", label: "Analyse", icon: IconScale },
  { to: "/app/history", label: "History", icon: IconHistory },
];

const MOBILE_NAV = NAV.filter((n) => ["/app", "/app/ask", "/app/analyse", "/app/goals", "/app/twin"].includes(n.to));

function BrandMark() {
  return (
    <NavLink to="/app" className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/25">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 18V7l5 4 5-8 6 6" />
          <path d="M4 18h16" />
        </svg>
      </span>
      <span className="text-base font-semibold tracking-tight text-ink-100">
        Kardox
      </span>
    </NavLink>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 py-5">
        <BrandMark />
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) => cn("nav-link", isActive && "nav-link-active")}
          >
            <item.icon className="h-[18px] w-[18px]" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-sm font-semibold text-ink-200">
            {initials(user?.preferences?.displayName ?? user?.email ?? "K")}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink-100">{user?.preferences?.displayName ?? "Account"}</p>
            <p className="truncate text-xs text-ink-500">{user?.email}</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-1 w-full justify-start"
          onClick={async () => {
            await logout();
            navigate("/");
          }}
        >
          <IconLogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}

export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface/40 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-canvas/80 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-72 border-r border-line bg-surface">
            <div className="flex justify-end p-3">
              <button onClick={() => setMenuOpen(false)} className="rounded-lg p-1.5 text-ink-400 hover:bg-surface-2" aria-label="Close menu">
                <IconClose className="h-4 w-4" />
              </button>
            </div>
            <SidebarContent onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/70 backdrop-blur-lg">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMenuOpen(true)}
                className="rounded-lg p-2 text-ink-300 hover:bg-surface-2 lg:hidden"
                aria-label="Open menu"
              >
                <IconMenu className="h-5 w-5" />
              </button>
              <div className="lg:hidden">
                <BrandMark />
              </div>
              <p className="hidden text-sm text-ink-400 lg:block">
                {user?.preferences?.displayName ? `Welcome back, ${user.preferences.displayName.split(" ")[0]}` : "Welcome back"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="info" className="hidden sm:inline-flex">
                Demo workspace
              </Badge>
              {!user?.verified && <Badge tone="warning">Email unverified</Badge>}
              <NotificationsMenu />
              <NavLink
                to="/app/settings"
                className={({ isActive }) => cn("rounded-lg p-2 hover:bg-surface-2", isActive ? "text-brand-300" : "text-ink-300")}
                aria-label="Settings"
                title="Settings"
              >
                <IconSettings className="h-5 w-5" />
              </NavLink>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:pb-10">
          <Outlet />
        </main>

        <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-surface/90 backdrop-blur-lg lg:hidden">
          <div className="grid grid-cols-5">
            {MOBILE_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition",
                    isActive ? "text-brand-300" : "text-ink-400",
                  )
                }
              >
                <item.icon className="h-5 w-5" />
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

export function ProtectedLayout() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner className="h-8 w-8 text-brand-400" />
      </div>
    );
  }

  if (!user) {
    // Redirect to sign-in; no sensitive state is carried across.
    return <Navigate to="/login" replace />;
  }

  return <AppShell />;
}
