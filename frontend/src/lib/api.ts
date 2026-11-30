// Model dostępu do serwera: jedno miejsce, które zna adresy API, token i format błędów.

export type Status = "ACCEPTED" | "IN_WAREHOUSE" | "OUT_FOR_DELIVERY" | "DELIVERED" | "FAILED" | "RETURNED";

export interface Order {
  id: number;
  tracking_number: string;
  receiver: string;
  zip: string;
  size: "S" | "M" | "L";
  weight_kg: number;
  cod_grosze: number;
  price_grosze: number;
  status: Status;
  created_at: string;
}
export interface OrderInput {
  receiver: string;
  phone: string;
  zip: string;
  size: string;
  weight_kg: number;
  cod_grosze: number;
}
export interface HistoryItem { status: Status; changed_at: string }
export interface Me { email: string; tenant: string; tenant_name: string; roles: string[] }
export interface DayPlan {
  day: string; forecast: number; couriers_min: number; couriers_opt: number; vans_min: number; vans_opt: number;
  area_min: number; area_opt: number; warnings: string[];
}
export interface ForecastData {
  history: { day: string; parcels: number }[];
  forecast: { day: string; value: number; low: number; high: number }[];
  sigma: number;
}
export interface Dashboard {
  tenant_name: string; orders_total: number; by_status: Partial<Record<Status, number>>; orders_30d: number;
  revenue_30d_grosze: number; cod_30d_grosze: number; delivery_success_rate: number | null;
  couriers_available: number; vans_available: number; warehouse_m2: number;
  tomorrow: { day: string; forecast: number; couriers_min: number; couriers_opt: number; vans_opt: number; area_opt: number; warnings: string[] } | null;
  days_with_warnings: number; mape_percent: number | null; recent: Order[];
}
export interface TenantSettings {
  name: string; price_s: number; price_m: number; price_l: number; local_prefixes: string; remote_surcharge: number;
  cod_surcharge: number; couriers_available: number; vans_available: number; warehouse_m2: number;
  courier_capacity: number; courier_day_cost: number; shortage_cost: number;
}

export class ApiError extends Error {
  constructor(message: string, public status: number, public field?: string) { super(message); }
}

const TOKEN_KEY = "outpost-token";
export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t: string | null) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY)),
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function call<T>(method: string, path: string, body?: unknown): Promise<{ data: T; headers: Headers }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError("Brak połączenia z serwerem. Sprawdź, czy aplikacja jest uruchomiona.", 0);
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text || res.statusText }; }
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const detail = Array.isArray(data?.detail)
      ? data.detail.map((d: any) => `${d.loc?.slice(-1)[0] ?? ""}: ${d.msg}`).join("; ")
      : data?.detail ?? `Błąd ${res.status}`;
    throw new ApiError(detail, res.status, data?.field);
  }
  return { data: data as T, headers: res.headers };
}

export const api = {
  login: (email: string, password: string) =>
    call<{ access_token: string; roles: string[]; tenant: string }>("POST", "/api/auth/login", { email, password }).then((r) => r.data),
  me: () => call<Me>("GET", "/api/me").then((r) => r.data),
  dashboard: () => call<Dashboard>("GET", "/api/dashboard").then((r) => r.data),
  orders: async (p: { status?: string; q?: string; limit: number; offset: number }) => {
    const qs = new URLSearchParams({ limit: String(p.limit), offset: String(p.offset) });
    if (p.status) qs.set("status", p.status);
    if (p.q) qs.set("q", p.q);
    const r = await call<Order[]>("GET", `/api/orders?${qs}`);
    return { items: r.data, total: Number(r.headers.get("X-Total-Count") ?? r.data.length) };
  },
  order: (id: number) => call<Order>("GET", `/api/orders/${id}`).then((r) => r.data),
  history: (id: number) => call<HistoryItem[]>("GET", `/api/orders/${id}/history`).then((r) => r.data),
  quote: (o: OrderInput) => call<{ price_grosze: number }>("POST", "/api/orders/quote", o).then((r) => r.data.price_grosze),
  createOrder: (o: OrderInput) => call<Order>("POST", "/api/orders", o).then((r) => r.data),
  setStatus: (id: number, status: Status) => call<Order>("POST", `/api/orders/${id}/status`, { status }).then((r) => r.data),
  track: (n: string) =>
    call<{ tracking_number: string; status: Status; history: HistoryItem[] }>("GET", `/api/tracking/${encodeURIComponent(n.trim())}`).then((r) => r.data),
  plan: (factor: number) => call<{ days: DayPlan[] }>("GET", `/api/planning/plan?horizon=14&volume_factor=${factor}`).then((r) => r.data.days),
  forecast: (factor: number) => call<ForecastData>("GET", `/api/planning/forecast?days_back=56&horizon=14&volume_factor=${factor}`).then((r) => r.data),
  accuracy: () => call<{ mape_percent: number }>("GET", "/api/planning/accuracy?weeks=4").then((r) => r.data.mape_percent),
  costCurve: (demand: number, sigma: number) =>
    call<{ couriers: number; expected_cost: number }[]>("GET", `/api/planning/cost-curve?demand=${demand}&sigma=${sigma}`).then((r) => r.data),
  importHistory: (csv: string) =>
    call<{ saved: number; overwritten: number; rejected_rows: number[] }>("POST", "/api/planning/history", { csv }).then((r) => r.data),
  settings: () => call<TenantSettings>("GET", "/api/tenant").then((r) => r.data),
  saveSettings: (s: TenantSettings) => call<TenantSettings>("PUT", "/api/tenant", s).then((r) => r.data),
};
