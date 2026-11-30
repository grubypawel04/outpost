import clsx from "clsx";
import { AlertTriangle, ArrowUpRight, Boxes, CheckCircle2, Package, Plus, Target, Truck, Users, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ForecastChart } from "../components/ForecastChart";
import { PageHeader } from "../components/Layout";
import { Button, Card, CardHeader, Empty, Progress, Skeleton, StatusBadge } from "../components/ui";
import { api, type Status } from "../lib/api";
import { dayLabel, num, relative, STATUS, zl } from "../lib/format";
import { ROLES, useSession } from "../lib/session";
import { useAsync } from "../viewmodels/useAsync";

const PIE_COLORS: Record<Status, string> = {
  ACCEPTED: "#a8a29e", IN_WAREHOUSE: "#FFC107", OUT_FOR_DELIVERY: "#F28C00", DELIVERED: "#10b981", FAILED: "#f43f5e", RETURNED: "#71717a",
};

function Kpi({ icon, label, value, hint, accent }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode; accent?: boolean }) {
  return (
    <Card className={clsx("relative overflow-hidden p-5", accent && "border-transparent bg-ink-950 text-white dark:bg-ink-800")}>
      {accent && <div className="absolute -top-10 -right-10 size-32 rounded-full bg-brand-500/25 blur-2xl" />}
      <div className="flex items-center justify-between">
        <span className={clsx("text-sm", accent ? "text-stone-300" : "text-stone-500 dark:text-stone-400")}>{label}</span>
        <span className={clsx("grid size-9 place-items-center rounded-xl", accent ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-600 dark:bg-brand-500/10")}>{icon}</span>
      </div>
      <div className="tabular mt-3 text-[28px] leading-none font-bold tracking-tight">{value}</div>
      {hint && <div className={clsx("mt-2 text-xs", accent ? "text-stone-400" : "text-stone-500")}>{hint}</div>}
    </Card>
  );
}

function Need({ icon, label, need, have, unit }: { icon: ReactNode; label: string; need: number; have: number; unit?: string }) {
  const short = need > have;
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-stone-600 dark:text-stone-300">{icon}{label}</span>
        <span className="tabular font-semibold">{num(need)}{unit} <span className="font-normal text-stone-400">/ {num(have)}{unit}</span></span>
      </div>
      <Progress value={need} max={Math.max(need, have)} tone={short ? "danger" : "brand"} />
    </div>
  );
}

export default function Dashboard() {
  const { can } = useSession();
  const nav = useNavigate();
  const dash = useAsync(() => api.dashboard());
  const fc = useAsync(() => (can(...ROLES.planning) ? api.forecast(1) : Promise.resolve(null)));
  const d = dash.data;

  return (
    <div className="animate-in">
      <PageHeader title={d ? `Dzień dobry, ${d.tenant_name}` : "Pulpit"} subtitle="Najważniejsze liczby firmy i plan na najbliższy dzień"
        actions={can(...ROLES.createOrder) && <Button onClick={() => nav("/zamowienia?nowe=1")}><Plus className="size-4" />Nowe zamówienie</Button>} />

      {dash.error && <Card className="mb-6 p-4 text-sm text-rose-600">{dash.error}</Card>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!d ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[122px] rounded-2xl" />) : (<>
          <Kpi accent icon={<Package className="size-[18px]" />} label="Zamówienia (30 dni)" value={num(d.orders_30d)} hint={`${num(d.orders_total)} wszystkich w systemie`} />
          <Kpi icon={<Wallet className="size-[18px]" />} label="Przychód (30 dni)" value={zl(d.revenue_30d_grosze)} hint={`pobrania: ${zl(d.cod_30d_grosze)}`} />
          <Kpi icon={<CheckCircle2 className="size-[18px]" />} label="Skuteczność doręczeń" value={d.delivery_success_rate === null ? "—" : `${num(d.delivery_success_rate, 1)}%`} hint="doręczone / zakończone" />
          <Kpi icon={<Target className="size-[18px]" />} label="Trafność prognozy" value={d.mape_percent === null ? "—" : `${num(d.mape_percent, 1)}%`} hint="MAPE, ostatnie 4 tygodnie (cel ≤ 15%)" />
        </>)}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Napływ przesyłek i prognoza" subtitle="Ostatnie 8 tygodni i 14 dni prognozy z przedziałem 80%"
            action={can(...ROLES.planning) && <Link to="/planowanie" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">Planowanie <ArrowUpRight className="size-4" /></Link>} />
          <div className="px-3 pb-4">
            {fc.data ? <ForecastChart data={fc.data} /> : fc.loading ? <Skeleton className="m-2 h-[300px]" />
              : <Empty icon={<Target />} title="Brak danych do prognozy" text={fc.error ?? "Prognoza jest dostępna dla właściciela i dyspozytora."} />}
          </div>
        </Card>

        <Card>
          <CardHeader title="Najbliższy dzień" subtitle={d?.tomorrow ? dayLabel(d.tomorrow.day) : "plan obsady"} />
          <div className="space-y-5 px-5 pb-5">
            {!d ? <Skeleton className="h-48" /> : !d.tomorrow ? (
              <Empty icon={<Target />} title="Brak historii przesyłek" text="Zaimportuj co najmniej 8 tygodni historii w zakładce Planowanie." />
            ) : (<>
              <div className="flex items-baseline gap-2">
                <span className="tabular text-4xl font-bold tracking-tight">{num(d.tomorrow.forecast)}</span>
                <span className="text-sm text-stone-500">przesyłek (prognoza)</span>
              </div>
              <Need icon={<Users className="size-4" />} label="Kurierzy (optymalnie)" need={d.tomorrow.couriers_opt} have={d.couriers_available} />
              <Need icon={<Truck className="size-4" />} label="Auta dostawcze" need={d.tomorrow.vans_opt} have={d.vans_available} />
              <Need icon={<Boxes className="size-4" />} label="Magazyn" need={Math.round(d.tomorrow.area_opt)} have={d.warehouse_m2} unit=" m²" />
              {d.tomorrow.warnings.length > 0 ? (
                <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                  {d.tomorrow.warnings.map((w) => <p key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{w}</p>)}
                </div>
              ) : <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"><CheckCircle2 className="size-4" />Zasoby firmy wystarczą.</p>}
              {d.days_with_warnings > 0 && <p className="text-xs text-stone-500">W najbliższych 14 dniach braki zasobów w {d.days_with_warnings} dniach.</p>}
            </>)}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Przesyłki według statusu" subtitle={d ? `${num(d.orders_total)} zamówień` : undefined} />
          {d && (
            <div className="flex items-center gap-4 px-5 pb-5">
              <div className="size-40 shrink-0">
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={Object.entries(d.by_status).map(([k, v]) => ({ name: STATUS[k as Status].label, value: v, key: k }))}
                      dataKey="value" innerRadius={48} outerRadius={72} paddingAngle={2} stroke="none">
                      {Object.keys(d.by_status).map((k) => <Cell key={k} fill={PIE_COLORS[k as Status]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="flex-1 space-y-2 text-sm">
                {(Object.keys(STATUS) as Status[]).filter((k) => d.by_status[k]).map((k) => (
                  <li key={k} className="flex items-center justify-between">
                    <span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: PIE_COLORS[k] }} />{STATUS[k].label}</span>
                    <span className="tabular font-semibold">{d.by_status[k]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Ostatnie zamówienia" action={<Link to="/zamowienia" className="inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">Wszystkie <ArrowUpRight className="size-4" /></Link>} />
          <ul className="divide-y divide-stone-100 px-2 pb-2 dark:divide-ink-700">
            {d?.recent.map((o) => (
              <li key={o.id}>
                <Link to={`/zamowienia?id=${o.id}`} className="flex items-center gap-4 rounded-xl px-3 py-3 hover:bg-stone-50 dark:hover:bg-ink-800">
                  <div className="grid size-10 place-items-center rounded-xl bg-stone-100 text-stone-600 dark:bg-ink-800"><Package className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{o.receiver}</p>
                    <p className="truncate font-mono text-xs text-stone-500">{o.tracking_number} · {o.zip}</p>
                  </div>
                  <StatusBadge status={o.status} />
                  <div className="hidden w-24 text-right sm:block">
                    <p className="tabular text-sm font-semibold">{zl(o.price_grosze)}</p>
                    <p className="text-xs text-stone-400">{relative(o.created_at)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
