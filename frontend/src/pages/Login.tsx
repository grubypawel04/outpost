import { ArrowRight, BarChart3, PackageCheck, Route, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { Logo } from "../components/Layout";
import { Button, Field } from "../components/ui";
import { useSession } from "../lib/session";

const DEMO = [
  { email: "wlasciciel@szybkikurier.pl", who: "Właściciel", desc: "pełny dostęp, planowanie" },
  { email: "dyspozytor@szybkikurier.pl", who: "Dyspozytor", desc: "zamówienia i plan dnia" },
  { email: "kurier@szybkikurier.pl", who: "Kurier", desc: "statusy przesyłek" },
  { email: "wlasciciel@expressnowa.pl", who: "Inna firma", desc: "osobne dane (izolacja)" },
];
const DEMO_PASSWORD = "Outpost2026!";

export default function Login() {
  const { me, login } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (me) return <Navigate to={me.roles.includes("courier") && me.roles.length === 1 ? "/zamowienia" : "/"} replace />;

  async function submit(e: FormEvent, em = email, pw = password) {
    e.preventDefault();
    setBusy(true); setError("");
    try { await login(em, pw); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-40 -right-40 size-[520px] rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute -bottom-48 -left-24 size-[420px] rounded-full bg-sun-500/10 blur-3xl" />
        <Logo light size="lg" />
        <div className="relative mt-auto max-w-lg">
          <p className="mb-4 inline-flex rounded-full border border-white/15 px-3 py-1 text-xs text-stone-300">Platforma SaaS dla lokalnych firm kurierskich</p>
          <h1 className="text-5xl leading-[1.05] font-bold tracking-tight">
            Mniej telefonów.<br /><span className="bg-gradient-to-r from-brand-400 to-sun-400 bg-clip-text text-transparent">Więcej doręczeń.</span>
          </h1>
          <p className="mt-5 text-lg text-stone-400">Zamówienia, śledzenie i planowanie obsady w jednym miejscu. Outpost prognozuje napływ przesyłek i podpowiada, ilu kurierów i aut potrzebujesz jutro.</p>
          <div className="mt-10 grid grid-cols-2 gap-3">
            {[[PackageCheck, "Zamówienia w 30 s"], [BarChart3, "Prognoza na 14 dni"], [Route, "Obsada min. i optymalna"], [ShieldCheck, "Dane firm odizolowane"]].map(([Icon, t]: any) => (
              <div key={t} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
                <Icon className="size-5 text-brand-400" />{t}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm animate-in">
          <div className="mb-10 lg:hidden"><Logo /></div>
          <h2 className="text-3xl font-bold tracking-tight">Zaloguj się</h2>
          <p className="mt-2 text-sm text-stone-500">Panel firmy kurierskiej</p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            <Field label="E-mail"><input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label="Hasło"><input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
            {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}
            <Button type="submit" loading={busy} className="w-full">Zaloguj <ArrowRight className="size-4" /></Button>
          </form>

          <div className="mt-10">
            <p className="mb-3 text-xs font-semibold tracking-wider text-stone-400 uppercase">Konta demonstracyjne – kliknij, aby wejść</p>
            <div className="grid gap-2">
              {DEMO.map((d) => (
                <button key={d.email} disabled={busy} onClick={(e) => { setEmail(d.email); setPassword(DEMO_PASSWORD); submit(e as any, d.email, DEMO_PASSWORD); }}
                  className="group flex items-center justify-between rounded-xl border border-stone-200 px-4 py-3 text-left transition hover:border-brand-400 hover:bg-brand-50/50 dark:border-ink-700 dark:hover:bg-brand-500/5">
                  <span>
                    <span className="block text-sm font-semibold">{d.who}</span>
                    <span className="block text-xs text-stone-500">{d.desc}</span>
                  </span>
                  <ArrowRight className="size-4 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                </button>
              ))}
            </div>
          </div>
          <p className="mt-8 text-center text-sm text-stone-500">
            Odbiorca przesyłki? <Link to="/sledzenie" className="font-semibold text-brand-600 hover:underline">Sprawdź status bez logowania</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
