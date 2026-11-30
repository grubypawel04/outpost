import clsx from "clsx";
import { BarChart3, LayoutDashboard, LogOut, Menu, Moon, Package, Search, Settings, Sun, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { ROLE_PL } from "../lib/format";
import { ROLES, useSession } from "../lib/session";

export function Logo({ light = false, size = "md" }: { light?: boolean; size?: "md" | "lg" }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className={size === "lg" ? "size-11" : "size-8"} aria-hidden>
        <rect width="64" height="64" rx="16" fill={light ? "#fff" : "#111"} />
        <path d="M14 40 32 14l18 26H38l-6-9-6 9z" fill="#F28C00" />
        <rect x="14" y="44" width="36" height="6" rx="3" fill="#FFC107" />
      </svg>
      <span className={clsx("font-bold tracking-tight", size === "lg" ? "text-2xl" : "text-lg", light ? "text-white" : "")}>Outpost</span>
    </div>
  );
}

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("outpost-theme", dark ? "dark" : "light");
  }, [dark]);
  return { dark, toggle: () => setDark((d) => !d) };
}

const NAV = [
  { to: "/", label: "Pulpit", icon: LayoutDashboard, roles: ROLES.dashboard, end: true },
  { to: "/zamowienia", label: "Zamówienia", icon: Package, roles: null },
  { to: "/planowanie", label: "Planowanie zasobów", icon: BarChart3, roles: ROLES.planning },
  { to: "/sledzenie", label: "Śledzenie przesyłki", icon: Search, roles: null },
  { to: "/ustawienia", label: "Ustawienia firmy", icon: Settings, roles: ROLES.dashboard },
];

export function Layout() {
  const { me, logout, can } = useSession();
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const items = NAV.filter((n) => !n.roles || can(...n.roles));

  const sidebar = (
    <div className="flex h-full flex-col bg-ink-950 text-stone-300">
      <div className="flex items-center justify-between px-5 pt-6 pb-8"><Logo light /></div>
      <nav className="flex-1 space-y-1 px-3">
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => clsx("group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
              isActive ? "bg-white/10 text-white" : "hover:bg-white/5 hover:text-white")}>
            {({ isActive }) => (<>
              <Icon className={clsx("size-[18px]", isActive ? "text-brand-400" : "text-stone-500 group-hover:text-stone-300")} />
              {label}
              {isActive && <span className="ml-auto size-1.5 rounded-full bg-brand-500" />}
            </>)}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-2xl bg-white/5 p-4">
        <p className="truncate text-sm font-semibold text-white">{me?.tenant_name}</p>
        <p className="truncate text-xs text-stone-400">{me?.email}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {me?.roles.map((r) => <span key={r} className="rounded-md bg-brand-500/15 px-1.5 py-0.5 text-[11px] font-medium text-brand-300">{ROLE_PL[r] ?? r}</span>)}
        </div>
        <div className="mt-3 flex gap-2">
          <button onClick={toggle} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-white/5 py-2 text-xs hover:bg-white/10" title="Zmień motyw">
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}{dark ? "Jasny" : "Ciemny"}
          </button>
          <button onClick={logout} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-white/5 py-2 text-xs hover:bg-white/10">
            <LogOut className="size-4" />Wyloguj
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 animate-in">{sidebar}
            <button onClick={() => setOpen(false)} className="absolute top-6 right-4 text-stone-400" aria-label="Zamknij menu"><X /></button>
          </aside>
        </div>
      )}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-stone-200 bg-white/80 px-4 backdrop-blur lg:hidden dark:border-ink-700 dark:bg-ink-950/80">
        <button onClick={() => setOpen(true)} aria-label="Menu"><Menu /></button>
        <Logo />
        <button onClick={toggle} aria-label="Motyw">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9"><Outlet /></main>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
