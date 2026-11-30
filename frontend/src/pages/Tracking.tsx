import clsx from "clsx";
import { ArrowLeft, Check, PackageSearch, Search } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Logo, PageHeader } from "../components/Layout";
import { Button, Card } from "../components/ui";
import { api, type HistoryItem, type Status } from "../lib/api";
import { dateTime, FLOW, STATUS } from "../lib/format";

// TrackingViewModel
function useTracking(number?: string) {
  const [data, setData] = useState<{ tracking_number: string; status: Status; history: HistoryItem[] } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!number) { setData(null); setError(""); return; }
    setLoading(true); setError("");
    api.track(number).then(setData).catch((e) => { setData(null); setError(e.status === 404 ? "Nie znaleziono przesyłki o tym numerze." : e.message); })
      .finally(() => setLoading(false));
  }, [number]);
  return { data, error, loading };
}

export default function Tracking({ standalone }: { standalone?: boolean }) {
  const { numer } = useParams();
  const nav = useNavigate();
  const [input, setInput] = useState(numer ?? "");
  const t = useTracking(numer);
  useEffect(() => setInput(numer ?? ""), [numer]);
  const submit = (e: FormEvent) => { e.preventDefault(); if (input.trim()) nav(`/sledzenie/${encodeURIComponent(input.trim().toUpperCase())}`); };

  const failed = t.data && (t.data.status === "FAILED" || t.data.status === "RETURNED");
  const reachedIdx = t.data ? Math.max(...t.data.history.map((h) => FLOW.indexOf(h.status))) : -1;

  const body = (
    <div className="mx-auto max-w-2xl">
      <form onSubmit={submit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-stone-400" />
          <input className="input h-12 pl-11 font-mono text-base uppercase" placeholder="OP-2026-000001-ABCD" value={input} onChange={(e) => setInput(e.target.value)} aria-label="Numer przesyłki" />
        </div>
        <Button className="h-12 px-6" loading={t.loading}>Sprawdź</Button>
      </form>
      {t.error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">{t.error}</p>}
      {!t.data && !t.error && (
        <div className="mt-14 text-center text-stone-500">
          <PackageSearch className="mx-auto mb-3 size-10 text-brand-500" />
          <p>Wpisz numer z etykiety lub SMS-a, aby zobaczyć, gdzie jest Twoja przesyłka.</p>
        </div>
      )}
      {t.data && (
        <Card className="mt-6 overflow-hidden animate-in">
          <div className="bg-ink-950 p-6 text-white">
            <p className="text-xs tracking-wider text-stone-400 uppercase">Przesyłka</p>
            <p className="font-mono text-lg font-semibold">{t.data.tracking_number}</p>
            <p className={clsx("mt-3 text-3xl font-bold tracking-tight", failed ? "text-rose-400" : "text-brand-400")}>{STATUS[t.data.status].label}</p>
          </div>
          <div className="p-6">
            <div className="mb-8 grid grid-cols-4 gap-2">
              {FLOW.map((s, i) => (
                <div key={s}>
                  <div className={clsx("mb-2 grid size-8 place-items-center rounded-full text-xs font-bold",
                    i <= reachedIdx ? "bg-brand-500 text-white" : "bg-stone-100 text-stone-400 dark:bg-ink-700")}>{i <= reachedIdx ? <Check className="size-4" /> : i + 1}</div>
                  <div className={clsx("mb-2 h-1 rounded-full", i <= reachedIdx ? "bg-brand-500" : "bg-stone-200 dark:bg-ink-700")} />
                  <p className={clsx("text-xs font-medium", i <= reachedIdx ? "" : "text-stone-400")}>{STATUS[s].label}</p>
                </div>
              ))}
            </div>
            <ol className="space-y-4">
              {[...t.data.history].reverse().map((h, i) => (
                <li key={i} className="flex gap-4">
                  <span className={clsx("mt-1.5 size-2.5 shrink-0 rounded-full", i === 0 ? "bg-brand-500 ring-4 ring-brand-500/20" : "bg-stone-300")} />
                  <div><p className="text-sm font-semibold">{STATUS[h.status].label}</p><p className="text-xs text-stone-500">{dateTime(h.changed_at)}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      )}
    </div>
  );

  if (!standalone) return <div className="animate-in"><PageHeader title="Śledzenie przesyłki" subtitle="Widok taki, jaki widzi odbiorca – bez danych osobowych" />{body}</div>;
  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white dark:border-ink-700 dark:bg-ink-900">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Logo />
          <Link to="/logowanie" className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-ink-900 dark:text-stone-300"><ArrowLeft className="size-4" />Panel firmy</Link>
        </div>
      </header>
      <div className="mx-auto max-w-5xl px-6 py-14">
        <h1 className="mb-2 text-center text-4xl font-bold tracking-tight">Gdzie jest moja paczka?</h1>
        <p className="mb-10 text-center text-stone-500">Śledzenie przesyłek lokalnych firm kurierskich</p>
        {body}
      </div>
    </div>
  );
}
