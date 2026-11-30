import clsx from "clsx";
import { Loader2, X } from "lucide-react";
import {
  createContext, useCallback, useContext, useEffect, useState, type ButtonHTMLAttributes, type ReactNode,
} from "react";
import type { Status } from "../lib/api";
import { STATUS } from "../lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";
export function Button({ variant = "primary", loading, className, children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  const styles: Record<Variant, string> = {
    primary: "bg-brand-500 text-white hover:bg-brand-600 shadow-sm shadow-brand-500/30",
    secondary: "border border-stone-300 bg-white text-ink-900 hover:bg-stone-50 dark:border-ink-600 dark:bg-ink-800 dark:text-stone-100 dark:hover:bg-ink-700",
    ghost: "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-ink-800",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    dark: "bg-ink-900 text-white hover:bg-ink-700 dark:bg-white dark:text-ink-900 dark:hover:bg-stone-200",
  };
  return (
    <button {...rest} disabled={rest.disabled || loading}
      className={clsx("inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50", styles[variant], className)}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx("card", className)}>{children}</div>;
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
      <div>
        <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
        {subtitle && <p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={clsx("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", s.tone, className)}>
      <span className={clsx("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-lg bg-stone-200/70 dark:bg-ink-700", className)} />;
}

export function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/10">{icon}</div>
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-stone-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span>
        : hint ? <span className="mt-1 block text-xs text-stone-500">{hint}</span> : null}
    </label>
  );
}

export function Drawer({ open, onClose, title, subtitle, children, footer, wide }:
  { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink-950/40 backdrop-blur-[2px] animate-in" onClick={onClose} />
      <aside className={clsx("relative flex h-full w-full flex-col bg-white shadow-2xl animate-slide dark:bg-ink-900", wide ? "max-w-2xl" : "max-w-lg")}>
        <header className="flex items-start justify-between gap-4 border-b border-stone-200 px-6 py-5 dark:border-ink-700">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
            {subtitle && <div className="mt-0.5 text-sm text-stone-500">{subtitle}</div>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-ink-800" aria-label="Zamknij"><X className="size-5" /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="border-t border-stone-200 px-6 py-4 dark:border-ink-700">{footer}</footer>}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- powiadomienia
type Toast = { id: number; text: string; tone: "ok" | "err" };
const ToastCtx = createContext<(text: string, tone?: "ok" | "err") => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed top-4 right-4 z-[80] flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={clsx("pointer-events-auto flex items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-lg animate-in",
            t.tone === "ok" ? "bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "bg-rose-600 text-white")}>
            <span className={clsx("mt-1 size-2 shrink-0 rounded-full", t.tone === "ok" ? "bg-brand-500" : "bg-white")} />
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function Progress({ value, max, tone = "brand" }: { value: number; max: number; tone?: "brand" | "danger" | "ok" }) {
  const pct = Math.min(100, max > 0 ? (value / max) * 100 : 0);
  const color = tone === "danger" ? "bg-rose-500" : tone === "ok" ? "bg-emerald-500" : "bg-brand-500";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-ink-700">
      <div className={clsx("h-full rounded-full transition-all duration-500", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}
