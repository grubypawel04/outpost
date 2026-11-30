import clsx from "clsx";
import { ChevronLeft, ChevronRight, Package, Plus, Printer, RefreshCw, Search, Tag } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../components/Layout";
import { Button, Card, Drawer, Empty, Field, Skeleton, StatusBadge, useToast } from "../components/ui";
import { api, ApiError, type HistoryItem, type Order, type OrderInput, type Status } from "../lib/api";
import { code128Svg } from "../lib/code128";
import { dateTime, FLOW, NEXT, num, parseDecimal, relative, STATUS, zl } from "../lib/format";
import { ROLES, useSession } from "../lib/session";
import { useAsync, useDebounced } from "../viewmodels/useAsync";

const PAGE = 15;
const FILTERS: (Status | "")[] = ["", "ACCEPTED", "IN_WAREHOUSE", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED", "RETURNED"];

// ---------------------------------------------------------------- OrdersViewModel
function useOrdersViewModel() {
  const [status, setStatus] = useState<Status | "">("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const q = useDebounced(query, 250);
  useEffect(() => setPage(0), [status, q]);
  const list = useAsync(() => api.orders({ status: status || undefined, q: q || undefined, limit: PAGE, offset: page * PAGE }), [status, q, page]);
  const counts = useAsync(async () => {
    const all = await Promise.all(FILTERS.map((s) => api.orders({ status: s || undefined, limit: 1, offset: 0 }).then((r) => r.total)));
    return Object.fromEntries(FILTERS.map((s, i) => [s, all[i]])) as Record<string, number>;
  }, []);
  const refresh = () => { list.reload(); counts.reload(); };
  return { status, setStatus, query, setQuery, page, setPage, list, counts, refresh };
}

export default function Orders() {
  const vm = useOrdersViewModel();
  const { can } = useSession();
  const [params, setParams] = useSearchParams();
  const openId = Number(params.get("id")) || null;
  const creating = params.get("nowe") === "1";
  const searchRef = useRef<HTMLInputElement>(null);
  const total = vm.list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input, textarea, select");
      if (e.key === "/" && !typing) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key.toLowerCase() === "n" && !typing && can(...ROLES.createOrder)) setParams({ nowe: "1" });
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [can, setParams]);

  return (
    <div className="animate-in">
      <PageHeader title="Zamówienia" subtitle={<>Przesyłki firmy · skróty: <kbd className="rounded border px-1 text-xs">/</kbd> szukaj, <kbd className="rounded border px-1 text-xs">N</kbd> nowe</>}
        actions={<>
          <Button variant="secondary" onClick={vm.refresh}><RefreshCw className="size-4" />Odśwież</Button>
          {can(...ROLES.createOrder) && <Button onClick={() => setParams({ nowe: "1" })}><Plus className="size-4" />Nowe zamówienie</Button>}
        </>} />

      <Card>
        <div className="flex flex-col gap-3 border-b border-stone-100 p-4 dark:border-ink-700">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-400" />
            <input ref={searchRef} className="input pl-9" placeholder="Numer, odbiorca lub kod pocztowy…" value={vm.query} onChange={(e) => vm.setQuery(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((s) => (
              <button key={s || "all"} onClick={() => vm.setStatus(s)}
                className={clsx("flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                  vm.status === s ? "border-ink-900 bg-ink-900 text-white dark:border-white dark:bg-white dark:text-ink-900"
                    : "border-stone-200 hover:border-stone-300 dark:border-ink-600")}>
                {s ? STATUS[s].label : "Wszystkie"}
                <span className={clsx("tabular rounded-full px-1.5", vm.status === s ? "bg-white/20" : "bg-stone-100 dark:bg-ink-700")}>{vm.counts.data?.[s] ?? "·"}</span>
              </button>
            ))}
          </div>
        </div>

        <ul className="divide-y divide-stone-100 md:hidden dark:divide-ink-700">
          {vm.list.data?.items.map((o) => (
            <li key={o.id}>
              <button onClick={() => setParams({ id: String(o.id) })} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-stone-50 dark:active:bg-ink-800">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{o.receiver}</p>
                  <p className="truncate font-mono text-[11px] text-stone-500">{o.tracking_number}</p>
                  <div className="mt-1.5"><StatusBadge status={o.status} /></div>
                </div>
                <div className="text-right">
                  <p className="tabular font-semibold">{zl(o.price_grosze)}</p>
                  <p className="text-xs text-stone-500">{o.zip} · {o.size}</p>
                  <p className="text-[11px] text-stone-400">{relative(o.created_at)}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs tracking-wide text-stone-500 uppercase">
                {["Numer przesyłki", "Odbiorca", "Kod", "Gabaryt", "Pobranie", "Cena", "Status", "Utworzono"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-ink-700">
              {vm.list.loading && !vm.list.data ? Array.from({ length: 8 }).map((_, i) => (
                <tr key={i}><td colSpan={8} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>
              )) : vm.list.data?.items.map((o) => (
                <tr key={o.id} onClick={() => setParams({ id: String(o.id) })} className="cursor-pointer transition hover:bg-brand-50/50 dark:hover:bg-ink-800">
                  <td className="px-4 py-3 font-mono text-xs font-medium whitespace-nowrap">{o.tracking_number}</td>
                  <td className="px-4 py-3 font-medium">{o.receiver}</td>
                  <td className="tabular px-4 py-3 whitespace-nowrap text-stone-500">{o.zip}</td>
                  <td className="px-4 py-3 whitespace-nowrap"><span className="rounded-md bg-stone-100 px-2 py-0.5 text-xs font-semibold dark:bg-ink-700">{o.size}</span> <span className="text-xs text-stone-400">{num(o.weight_kg, 1)} kg</span></td>
                  <td className="tabular px-4 py-3 whitespace-nowrap">{o.cod_grosze ? zl(o.cod_grosze) : <span className="text-stone-300">—</span>}</td>
                  <td className="tabular px-4 py-3 font-semibold whitespace-nowrap">{zl(o.price_grosze)}</td>
                  <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-stone-500" title={dateTime(o.created_at)}>{relative(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {vm.list.data && vm.list.data.items.length === 0 && (
            <Empty icon={<Package />} title="Brak zamówień" text={vm.query || vm.status ? "Zmień filtr lub wyszukiwanie." : "Utwórz pierwsze zamówienie."} />
          )}
          {vm.list.error && <p className="p-4 text-sm text-rose-600">{vm.list.error}</p>}

        <div className="flex items-center justify-between border-t border-stone-100 px-4 py-3 text-sm dark:border-ink-700">
          <span className="text-stone-500">{total ? `${vm.page * PAGE + 1}–${Math.min(total, (vm.page + 1) * PAGE)} z ${total}` : "0 wyników"}</span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" className="h-8 px-2" disabled={vm.page === 0} onClick={() => vm.setPage(vm.page - 1)} aria-label="Poprzednia"><ChevronLeft className="size-4" /></Button>
            <span className="tabular px-2 text-stone-500">{vm.page + 1} / {pages}</span>
            <Button variant="ghost" className="h-8 px-2" disabled={vm.page + 1 >= pages} onClick={() => vm.setPage(vm.page + 1)} aria-label="Następna"><ChevronRight className="size-4" /></Button>
          </div>
        </div>
      </Card>

      <NewOrderDrawer open={creating} onClose={() => setParams({})} onCreated={(o) => { vm.refresh(); setParams({ id: String(o.id) }); }} />
      <OrderDrawer id={openId} onClose={() => setParams({})} onChanged={vm.refresh} />
    </div>
  );
}

// ---------------------------------------------------------------- nowe zamówienie
const EMPTY = { receiver: "", phone: "", zip: "", size: "M", weight: "1,0", cod: "" };

function NewOrderDrawer({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (o: Order) => void }) {
  const toast = useToast();
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [quote, setQuote] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF(EMPTY); setErrors({}); setQuote(null); } }, [open]);

  const toInput = (): OrderInput => ({
    receiver: f.receiver, phone: f.phone, zip: f.zip.trim(), size: f.size,
    weight_kg: parseDecimal(f.weight, "Waga", 1), cod_grosze: f.cod.trim() ? Math.round(parseDecimal(f.cod, "Pobranie", 2) * 100) : 0,
  });
  const debounced = useDebounced(f, 350);
  useEffect(() => {
    if (!open) return;
    let input: OrderInput;
    try { input = toInput(); } catch { setQuote(null); return; }
    if (!/^\d{2}-\d{3}$/.test(input.zip) || !input.receiver.trim() || input.phone.replace(/\D/g, "").length < 9) { setQuote(null); return; }
    api.quote(input).then(setQuote).catch(() => setQuote(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced, open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    let input: OrderInput;
    try { input = toInput(); } catch (err) {
      const msg = (err as Error).message;
      setErrors({ [msg.startsWith("Waga") ? "weight" : "cod"]: msg.split(": ")[1] });
      return;
    }
    setBusy(true);
    try {
      const o = await api.createOrder(input);
      toast(`Utworzono przesyłkę ${o.tracking_number}`);
      onCreated(o);
    } catch (err) {
      const e2 = err as ApiError;
      const map: Record<string, string> = { weight_kg: "weight", cod_grosze: "cod" };
      if (e2.field) setErrors({ [map[e2.field] ?? e2.field]: e2.message }); else toast(e2.message, "err");
    } finally { setBusy(false); }
  }

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Drawer open={open} onClose={onClose} title="Nowe zamówienie" subtitle="Cena liczona na bieżąco z cennika firmy"
      footer={<div className="flex items-center justify-between">
        <div><p className="text-xs text-stone-500">Cena przesyłki</p><p className="tabular text-2xl font-bold">{quote === null ? "—" : zl(quote)}</p></div>
        <div className="flex gap-2"><Button variant="secondary" onClick={onClose}>Anuluj</Button><Button form="new-order" type="submit" loading={busy}>Utwórz zamówienie</Button></div>
      </div>}>
      <form id="new-order" onSubmit={submit} className="space-y-4">
        <Field label="Odbiorca" error={errors.receiver}><input className="input" value={f.receiver} onChange={set("receiver")} placeholder="Imię i nazwisko lub nazwa firmy" autoFocus /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Telefon" error={errors.phone} hint="np. 600 100 200"><input className="input" inputMode="tel" value={f.phone} onChange={set("phone")} /></Field>
          <Field label="Kod pocztowy" error={errors.zip} hint="np. 30-001"><input className="input" value={f.zip} onChange={set("zip")} /></Field>
        </div>
        <Field label="Gabaryt" error={errors.size}>
          <div className="grid grid-cols-3 gap-2">
            {[["S", "do 8 × 38 × 64 cm"], ["M", "do 19 × 38 × 64 cm"], ["L", "do 41 × 38 × 64 cm"]].map(([s, d]) => (
              <button type="button" key={s} onClick={() => setF({ ...f, size: s })}
                className={clsx("rounded-xl border p-3 text-left transition", f.size === s ? "border-brand-500 bg-brand-50 ring-4 ring-brand-500/10 dark:bg-brand-500/10" : "border-stone-200 hover:border-stone-300 dark:border-ink-600")}>
                <span className="block text-lg font-bold">{s}</span><span className="block text-[11px] text-stone-500">{d}</span>
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Waga [kg]" error={errors.weight} hint="0,1–30 kg"><input className="input" inputMode="decimal" value={f.weight} onChange={set("weight")} /></Field>
          <Field label="Pobranie [zł]" error={errors.cod} hint="puste = bez pobrania"><input className="input" inputMode="decimal" value={f.cod} onChange={set("cod")} placeholder="np. 45,50" /></Field>
        </div>
      </form>
    </Drawer>
  );
}

// ---------------------------------------------------------------- szczegóły zamówienia
function OrderDrawer({ id, onClose, onChanged }: { id: number | null; onClose: () => void; onChanged: () => void }) {
  const { can } = useSession();
  const toast = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [busy, setBusy] = useState<Status | null>(null);
  const [label, setLabel] = useState(false);
  const load = async (oid: number) => {
    const [o, h] = await Promise.all([api.order(oid), api.history(oid)]);
    setOrder(o); setHistory(h);
  };
  useEffect(() => { setOrder(null); setLabel(false); if (id) load(id).catch((e) => toast(e.message, "err")); }, [id]); // eslint-disable-line

  async function change(s: Status) {
    if (!order) return;
    setBusy(s);
    try { await api.setStatus(order.id, s); await load(order.id); onChanged(); toast(`Status: ${STATUS[s].label}`); }
    catch (e) { toast((e as Error).message, "err"); } finally { setBusy(null); }
  }
  const reached = useMemo(() => new Set(history.map((h) => h.status)), [history]);

  return (
    <Drawer open={!!id} onClose={onClose} wide title={order ? order.receiver : "Zamówienie"}
      subtitle={order && <span className="font-mono">{order.tracking_number}</span>}
      footer={order && <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" onClick={() => setLabel(true)}><Tag className="size-4" />Etykieta</Button>
        <div className="flex flex-wrap gap-2">
          {can(...ROLES.changeStatus) && NEXT[order.status].map((s) => (
            <Button key={s} variant={s === "FAILED" ? "secondary" : "primary"} loading={busy === s} onClick={() => change(s)}>{STATUS[s].label}</Button>
          ))}
        </div>
      </div>}>
      {!order ? <Skeleton className="h-64" /> : (<div className="space-y-6">
        <div className="flex items-center justify-between"><StatusBadge status={order.status} className="text-sm" /><span className="tabular text-2xl font-bold">{zl(order.price_grosze)}</span></div>
        <div className="flex gap-1">
          {FLOW.map((s) => <div key={s} className={clsx("h-1.5 flex-1 rounded-full", reached.has(s) ? "bg-brand-500" : "bg-stone-200 dark:bg-ink-700")} />)}
        </div>
        <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-stone-50 p-4 text-sm sm:grid-cols-4 dark:bg-ink-800">
          {[["Kod pocztowy", order.zip], ["Gabaryt", order.size], ["Waga", `${num(order.weight_kg, 1)} kg`], ["Pobranie", order.cod_grosze ? zl(order.cod_grosze) : "—"]].map(([k, v]) => (
            <div key={k}><dt className="text-xs text-stone-500">{k}</dt><dd className="mt-0.5 font-semibold">{v}</dd></div>
          ))}
        </dl>
        <div>
          <h4 className="mb-3 text-sm font-semibold">Historia przesyłki</h4>
          <ol className="relative space-y-4 border-l-2 border-stone-200 pl-6 dark:border-ink-700">
            {[...history].reverse().map((h, i) => (
              <li key={i} className="relative">
                <span className={clsx("absolute top-1 -left-[31px] size-3.5 rounded-full border-2 border-white dark:border-ink-900", i === 0 ? "bg-brand-500 ring-4 ring-brand-500/20" : STATUS[h.status].dot)} />
                <p className="text-sm font-semibold">{STATUS[h.status].label}</p>
                <p className="text-xs text-stone-500">{dateTime(h.changed_at)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>)}
      {label && order && <LabelPreview order={order} onClose={() => setLabel(false)} />}
    </Drawer>
  );
}

function LabelPreview({ order, onClose }: { order: Order; onClose: () => void }) {
  const { me } = useSession();
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-ink-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm animate-in" onClick={(e) => e.stopPropagation()}>
        <div className="print-area mx-auto aspect-[2/3] w-full rounded-xl bg-white p-6 text-ink-950 shadow-2xl">
          <div className="flex items-center justify-between border-b-2 border-ink-950 pb-3">
            <span className="text-xl font-black tracking-tight">OUTPOST</span>
            <span className="rounded bg-ink-950 px-2 py-1 text-2xl font-black text-white">{order.size}</span>
          </div>
          <p className="mt-4 text-[10px] font-semibold tracking-wider text-stone-500 uppercase">Nadawca</p>
          <p className="text-sm font-semibold">{me?.tenant_name}</p>
          <p className="mt-4 text-[10px] font-semibold tracking-wider text-stone-500 uppercase">Odbiorca</p>
          <p className="text-xl leading-tight font-bold">{order.receiver}</p>
          <p className="text-3xl font-black tracking-tight">{order.zip}</p>
          {order.cod_grosze > 0 && <p className="mt-3 inline-block rounded border-2 border-ink-950 px-2 py-1 text-sm font-bold">POBRANIE {zl(order.cod_grosze)}</p>}
          <div className="mt-5" dangerouslySetInnerHTML={{ __html: code128Svg(order.tracking_number, 64) }} />
          <p className="mt-1 text-center font-mono text-sm font-semibold tracking-widest">{order.tracking_number}</p>
          <p className="mt-2 text-center text-[10px] text-stone-500">{num(order.weight_kg, 1)} kg · {dateTime(order.created_at)}</p>
        </div>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="secondary" onClick={onClose}>Zamknij</Button>
          <Button variant="dark" onClick={() => window.print()}><Printer className="size-4" />Drukuj etykietę</Button>
        </div>
      </div>
    </div>
  );
}
