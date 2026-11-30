import type { Status } from "./api";

const TZ = "Europe/Warsaw";
export const zl = (grosze: number) =>
  (grosze / 100).toLocaleString("pl-PL", { style: "currency", currency: "PLN", minimumFractionDigits: 2 });
export const num = (n: number, digits = 0) => n.toLocaleString("pl-PL", { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pl-PL", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const dayLabel = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("pl-PL", { weekday: "short", day: "2-digit", month: "2-digit" });
export const dayShort = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" });
export const relative = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "przed chwilą";
  if (min < 60) return `${min} min temu`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} godz. temu`;
  return `${Math.round(h / 24)} dni temu`;
};

export const STATUS: Record<Status, { label: string; tone: string; dot: string }> = {
  ACCEPTED: { label: "Przyjęta", tone: "bg-stone-100 text-stone-700 dark:bg-ink-700 dark:text-stone-200", dot: "bg-stone-400" },
  IN_WAREHOUSE: { label: "W magazynie", tone: "bg-sun-400/25 text-amber-800 dark:text-sun-400", dot: "bg-sun-500" },
  OUT_FOR_DELIVERY: { label: "W doręczeniu", tone: "bg-brand-100 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300", dot: "bg-brand-500" },
  DELIVERED: { label: "Doręczona", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", dot: "bg-emerald-500" },
  FAILED: { label: "Nieudane doręczenie", tone: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300", dot: "bg-rose-500" },
  RETURNED: { label: "Zwrot do nadawcy", tone: "bg-zinc-200 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300", dot: "bg-zinc-500" },
};
export const NEXT: Record<Status, Status[]> = {
  ACCEPTED: ["IN_WAREHOUSE"], IN_WAREHOUSE: ["OUT_FOR_DELIVERY"], OUT_FOR_DELIVERY: ["DELIVERED", "FAILED"],
  FAILED: ["OUT_FOR_DELIVERY", "RETURNED"], DELIVERED: [], RETURNED: [],
};
export const FLOW: Status[] = ["ACCEPTED", "IN_WAREHOUSE", "OUT_FOR_DELIVERY", "DELIVERED"];
export const ROLE_PL: Record<string, string> = {
  owner: "właściciel", dispatcher: "dyspozytor", courier: "kurier", warehouse: "magazynier",
  customer_service: "obsługa klienta", shop: "sklep", accountant: "księgowość",
};

/** Liczba wpisana po polsku („45,50”) lub z kropką; błędny zapis zgłasza wyjątek zamiast zamieniać się na 0. */
export function parseDecimal(text: string, label: string, decimals: number): number {
  const t = String(text).trim().replace(/\s/g, "").replace(",", ".");
  const re = new RegExp(`^[0-9]+([.][0-9]{1,${decimals}})?$`);
  if (t === "" || !re.test(t)) throw new Error(`${label}: podaj liczbę, np. ${decimals === 2 ? "45,50" : "2,5"}`);
  return Number(t);
}
