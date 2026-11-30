import { Banknote, Lock, Save, Truck } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PageHeader } from "../components/Layout";
import { Button, Card, CardHeader, Field, Skeleton, useToast } from "../components/ui";
import { api, type TenantSettings } from "../lib/api";
import { ROLES, useSession } from "../lib/session";
import { useAsync } from "../viewmodels/useAsync";

type Form = Record<keyof TenantSettings, string>;
const MONEY: (keyof TenantSettings)[] = ["price_s", "price_m", "price_l", "remote_surcharge", "cod_surcharge"];

const toForm = (s: TenantSettings): Form => Object.fromEntries(Object.entries(s).map(([k, v]) =>
  [k, MONEY.includes(k as keyof TenantSettings) ? (Number(v) / 100).toFixed(2).replace(".", ",") : String(v).replace(".", ",")])) as Form;

function Section({ icon, title, subtitle, children }: { icon: ReactNode; title: string; subtitle: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={<span className="flex items-center gap-2"><span className="text-brand-500">{icon}</span>{title}</span>} subtitle={subtitle} />
      <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </Card>
  );
}

export default function Settings() {
  const { can } = useSession();
  const editable = can(...ROLES.settingsEdit);
  const toast = useToast();
  const s = useAsync(() => api.settings());
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (s.data) setF(toForm(s.data)); }, [s.data]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    const n = (k: keyof TenantSettings) => Number(f[k].replace(",", ".").replace(/\s/g, ""));
    const body = {
      name: f.name, local_prefixes: f.local_prefixes,
      ...Object.fromEntries(MONEY.map((k) => [k, Math.round(n(k) * 100)])),
      couriers_available: n("couriers_available"), vans_available: n("vans_available"), warehouse_m2: n("warehouse_m2"),
      courier_capacity: n("courier_capacity"), courier_day_cost: n("courier_day_cost"), shortage_cost: n("shortage_cost"),
    } as TenantSettings;
    setBusy(true);
    try { s.setData(await api.saveSettings(body)); toast("Zapisano ustawienia firmy"); }
    catch (err) { toast((err as Error).message, "err"); } finally { setBusy(false); }
  }

  const input = (k: keyof TenantSettings, suffix?: string) => (
    <div className="relative">
      <input className="input pr-12" disabled={!editable} value={f?.[k] ?? ""} onChange={(e) => setF({ ...f!, [k]: e.target.value })} inputMode={k === "name" || k === "local_prefixes" ? "text" : "decimal"} />
      {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-stone-400">{suffix}</span>}
    </div>
  );
  return (
    <div className="animate-in">
      <PageHeader title="Ustawienia firmy" subtitle="Cennik, zasoby i parametry, z których korzysta wycena i planowanie"
        actions={editable ? <Button form="settings" type="submit" loading={busy}><Save className="size-4" />Zapisz zmiany</Button>
          : <span className="inline-flex items-center gap-2 rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-600 dark:bg-ink-800 dark:text-stone-300"><Lock className="size-4" />Tylko właściciel może zmieniać ustawienia</span>} />
      {!f ? <Skeleton className="h-96 rounded-2xl" /> : (
        <form id="settings" onSubmit={submit} className="space-y-6">
          <Section icon={<Banknote className="size-4" />} title="Cennik" subtitle="Ceny netto przesyłek w strefie lokalnej i dopłaty">
            <Field label="Nazwa firmy">{input("name")}</Field>
            <Field label="Strefa lokalna – prefiksy kodów" hint="np. 30,31,32">{input("local_prefixes")}</Field>
            <div />
            <Field label="Gabaryt S">{input("price_s", "zł")}</Field>
            <Field label="Gabaryt M">{input("price_m", "zł")}</Field>
            <Field label="Gabaryt L">{input("price_l", "zł")}</Field>
            <Field label="Dopłata poza strefą lokalną">{input("remote_surcharge", "zł")}</Field>
            <Field label="Dopłata za pobranie">{input("cod_surcharge", "zł")}</Field>
          </Section>
          <Section icon={<Truck className="size-4" />} title="Zasoby i parametry planowania" subtitle="Plan porównuje wymagane zasoby z tymi wartościami i ostrzega o brakach">
            <Field label="Kurierzy dostępni">{input("couriers_available", "os.")}</Field>
            <Field label="Auta we flocie">{input("vans_available", "szt.")}</Field>
            <Field label="Powierzchnia magazynu">{input("warehouse_m2", "m²")}</Field>
            <Field label="Wydajność kuriera" hint="przesyłek na zmianę">{input("courier_capacity", "szt.")}</Field>
            <Field label="Koszt dnia pracy kuriera">{input("courier_day_cost", "zł")}</Field>
            <Field label="Koszt przesyłki u podwykonawcy" hint="im wyższy, tym więcej kurierów w optimum">{input("shortage_cost", "zł")}</Field>
          </Section>
        </form>
      )}
    </div>
  );
}
