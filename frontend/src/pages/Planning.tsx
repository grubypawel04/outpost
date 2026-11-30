import clsx from "clsx";
import { AlertTriangle, CalendarDays, CheckCircle2, FileUp, Sparkles, Target, TrendingUp, Upload, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ForecastChart } from "../components/ForecastChart";
import { PageHeader } from "../components/Layout";
import { Button, Card, CardHeader, Empty, Skeleton, useToast } from "../components/ui";
import { api, type DayPlan } from "../lib/api";
import { dayLabel, num } from "../lib/format";
import { useAsync, useDebounced } from "../viewmodels/useAsync";

const PRESETS = [
  { label: "Spokojny tydzień", value: 0.8 },
  { label: "Normalnie", value: 1 },
  { label: "Nowy sklep (+20%)", value: 1.2 },
  { label: "Black Friday (+60%)", value: 1.6 },
];

// ---------------------------------------------------------------- PlanningViewModel
function usePlanningViewModel() {
  const [factor, setFactor] = useState(1);
  const f = useDebounced(factor, 200);
  const plan = useAsync(() => api.plan(f), [f]);
  const forecast = useAsync(() => api.forecast(f), [f]);
  const settings = useAsync(() => api.settings(), []);
  const accuracy = useAsync(() => api.accuracy().catch(() => null), []);
  const [selected, setSelected] = useState<DayPlan | null>(null);
  useEffect(() => { if (plan.data) setSelected((s) => plan.data!.find((d) => d.day === s?.day) ?? plan.data![0]); }, [plan.data]);
  const curve = useAsync(async () => (selected && forecast.data ? api.costCurve(Math.max(1, selected.forecast), forecast.data.sigma) : null),
    [selected?.day, selected?.forecast, forecast.data?.sigma]);
  const reloadAll = () => { plan.reload(); forecast.reload(); accuracy.reload(); };
  return { factor, setFactor, plan, forecast, settings, accuracy, selected, setSelected, curve, reloadAll };
}

function Stat({ icon, label, value, tone }: { icon: ReactNode; label: string; value: ReactNode; tone?: "warn" | "ok" }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <span className={clsx("grid size-11 place-items-center rounded-xl", tone === "warn" ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10" : tone === "ok" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10" : "bg-brand-50 text-brand-600 dark:bg-brand-500/10")}>{icon}</span>
      <div><p className="text-xs text-stone-500">{label}</p><p className="tabular text-xl font-bold tracking-tight">{value}</p></div>
    </Card>
  );
}

export default function Planning() {
  const vm = usePlanningViewModel();
  const days = vm.plan.data ?? [];
  const s = vm.settings.data;
  const sum = days.reduce((a, d) => a + d.forecast, 0);
  const warnDays = days.filter((d) => d.warnings.length).length;
  const maxCouriers = days.reduce((m, d) => Math.max(m, d.couriers_opt), 0);

  return (
    <div className="animate-in">
      <PageHeader title="Planowanie zasobów" subtitle="Prognoza napływu przesyłek oraz minimalna i optymalna liczba kurierów, aut i powierzchni magazynu" />

      <Card className="mb-6 p-5">
        <div className="grid gap-5 xl:grid-cols-[260px_1fr_auto] xl:items-center">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-ink-950 text-brand-400 dark:bg-white dark:text-brand-600"><Sparkles className="size-5" /></span>
            <div><p className="font-semibold">Symulacja „co jeśli”</p><p className="text-xs text-stone-500">Zmień wolumen i zobacz, ile zasobów potrzeba</p></div>
          </div>
          <div className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm">
              <span className="whitespace-nowrap text-stone-500">Wolumen przesyłek</span>
              <span className={clsx("tabular rounded-lg px-2 py-0.5 font-bold whitespace-nowrap", vm.factor === 1 ? "bg-stone-100 dark:bg-ink-700" : "bg-brand-500 text-white")}>
                {vm.factor === 1 ? "prognoza bazowa" : `${vm.factor > 1 ? "+" : ""}${Math.round((vm.factor - 1) * 100)}%`}
              </span>
            </div>
            <input type="range" min={0.5} max={2} step={0.05} value={vm.factor} onChange={(e) => vm.setFactor(Number(e.target.value))} className="w-full accent-brand-500" aria-label="Wolumen" />
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.value} onClick={() => vm.setFactor(p.value)}
                className={clsx("rounded-full border px-3 py-1.5 text-xs font-medium transition", vm.factor === p.value ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300" : "border-stone-200 hover:border-stone-300 dark:border-ink-600")}>{p.label}</button>
            ))}
          </div>
        </div>
      </Card>

      {vm.plan.error ? (
        <Card className="mb-6"><Empty icon={<CalendarDays />} title="Nie można policzyć planu" text={vm.plan.error} /></Card>
      ) : (<>
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={<TrendingUp className="size-5" />} label="Przesyłki w 14 dni (prognoza)" value={days.length ? num(sum) : "…"} />
          <Stat icon={<Users className="size-5" />} label="Najwięcej kurierów w jednym dniu" value={days.length ? `${maxCouriers} / ${s?.couriers_available ?? "…"}` : "…"} tone={s && maxCouriers > s.couriers_available ? "warn" : "ok"} />
          <Stat icon={<AlertTriangle className="size-5" />} label="Dni z brakiem zasobów" value={days.length ? warnDays : "…"} tone={warnDays ? "warn" : "ok"} />
          <Stat icon={<Target className="size-5" />} label="Trafność prognozy (MAPE)" value={vm.accuracy.data != null ? `${num(vm.accuracy.data, 1)}%` : "—"} />
        </div>

        <Card className="mb-6">
          <CardHeader title="Napływ przesyłek" subtitle="Czarna linia – historia, pomarańczowa – prognoza z przedziałem 80%" />
          <div className="px-3 pb-4">{vm.forecast.data ? <ForecastChart data={vm.forecast.data} height={320} /> : <Skeleton className="m-2 h-[320px]" />}</div>
        </Card>

        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <Card>
            <CardHeader title="Plan na 14 dni" subtitle="Kliknij dzień, aby zobaczyć, skąd wynika optymalna obsada" />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs tracking-wide text-stone-500 uppercase">
                  {["Dzień", "Prognoza", "Kurierzy min / opt", "Auta min / opt", "Magazyn m²", "Uwagi"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-stone-100 dark:divide-ink-700">
                  {days.map((d) => {
                    const short = (n: number, have?: number) => have !== undefined && n > have;
                    return (
                      <tr key={d.day} onClick={() => vm.setSelected(d)}
                        className={clsx("cursor-pointer transition", vm.selected?.day === d.day ? "bg-brand-50 dark:bg-brand-500/10" : "hover:bg-stone-50 dark:hover:bg-ink-800")}>
                        <td className="px-4 py-3 font-medium whitespace-nowrap capitalize">{dayLabel(d.day)}</td>
                        <td className="tabular px-4 py-3">{num(d.forecast)}</td>
                        <td className="tabular px-4 py-3"><span className="text-stone-400">{d.couriers_min} /</span> <b className={clsx(short(d.couriers_opt, s?.couriers_available) && "text-rose-600")}>{d.couriers_opt}</b></td>
                        <td className="tabular px-4 py-3"><span className="text-stone-400">{d.vans_min} /</span> <b className={clsx(short(d.vans_opt, s?.vans_available) && "text-rose-600")}>{d.vans_opt}</b></td>
                        <td className="tabular px-4 py-3"><span className={clsx(short(d.area_opt, s?.warehouse_m2) && "font-bold text-rose-600")}>{num(d.area_min)}–{num(d.area_opt)}</span></td>
                        <td className="px-4 py-3">{d.warnings.length
                          ? <span className="inline-flex items-center gap-1 rounded-full whitespace-nowrap bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" title={d.warnings.join("\n")}><AlertTriangle className="size-3" />{d.warnings.length === 1 ? "1 brak" : `${d.warnings.length} braki`}</span>
                          : <CheckCircle2 className="size-4 text-emerald-500" />}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {vm.plan.loading && !days.length && <div className="p-4"><Skeleton className="h-64" /></div>}
            </div>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Koszt dnia a liczba kurierów" subtitle={vm.selected ? `${dayLabel(vm.selected.day)} · ${num(vm.selected.forecast)} przesyłek` : "wybierz dzień"} />
              <div className="px-3 pb-2">
                {vm.curve.data ? (() => {
                  const best = vm.curve.data.reduce((a, b) => (b.expected_cost < a.expected_cost ? b : a));
                  return (<>
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={vm.curve.data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                        <XAxis dataKey="couriers" tick={{ fontSize: 11, fill: "#888" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#888" }} axisLine={false} tickLine={false} domain={["dataMin - 200", "auto"]} width={52} />
                        <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} formatter={(v: any) => [`${num(v)} zł`, "Oczekiwany koszt dnia"]} labelFormatter={(n) => `${n} kurierów`} />
                        <Bar dataKey="expected_cost" radius={[6, 6, 0, 0]}>
                          {vm.curve.data.map((p) => <Cell key={p.couriers} fill={p.couriers === best.couriers ? "#F28C00" : "#d6d3d1"} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                    <p className="px-2 pb-3 text-xs text-stone-500">Najtańsza obsada: <b className="text-brand-600">{best.couriers} kurierów</b> ({num(best.expected_cost)} zł). Mniej kurierów – droższy podwykonawca, więcej – opłacani kurierzy bez pracy.</p>
                  </>);
                })() : <Skeleton className="m-2 h-[200px]" />}
              </div>
            </Card>
            <ImportCard onImported={vm.reloadAll} />
          </div>
        </div>
      </>)}
      {vm.plan.error && <div className="mt-6 max-w-md"><ImportCard onImported={vm.reloadAll} /></div>}
    </div>
  );
}

function ImportCard({ onImported }: { onImported: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const lines = useMemo(() => text.split(/\r?\n/).filter((l) => l.trim()).length, [text]);
  const readFile = (f: File) => f.text().then(setText);
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) readFile(f); };

  async function submit() {
    setBusy(true);
    try {
      const r = await api.importHistory(text);
      toast(`Zapisano ${r.saved} dni${r.overwritten ? `, nadpisano ${r.overwritten}` : ""}${r.rejected_rows.length ? `, odrzucone wiersze: ${r.rejected_rows.join(", ")}` : ""}`, r.rejected_rows.length ? "err" : "ok");
      setText(""); onImported();
    } catch (e) { toast((e as Error).message, "err"); } finally { setBusy(false); }
  }
  return (
    <Card>
      <CardHeader title="Import historii przesyłek" subtitle="Plik CSV: data;liczba (np. 2026-11-01;1180)" />
      <div className="space-y-3 px-5 pb-5">
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop} onClick={() => fileRef.current?.click()}
          className={clsx("flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center text-sm transition",
            drag ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-stone-200 hover:border-stone-300 dark:border-ink-600")}>
          <FileUp className="mb-2 size-6 text-brand-500" />
          <span className="font-medium">Upuść plik CSV lub kliknij</span>
          <span className="text-xs text-stone-500">{lines ? `${lines} wierszy gotowych do importu` : "albo wklej dane poniżej"}</span>
          <input ref={fileRef} type="file" accept=".csv,.txt" hidden onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="2026-11-01;1180"
          className="input h-auto py-2 font-mono text-xs" />
        <Button className="w-full" disabled={!lines} loading={busy} onClick={submit}><Upload className="size-4" />Importuj</Button>
      </div>
    </Card>
  );
}
