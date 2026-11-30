// Client: klient web (SPA bez frameworka) we wzorcu MVVM.
// ApiClient – komunikacja z serwerem; *ViewModel – stan i logika ekranu; render* – widoki.

const STATUS_PL = {
  ACCEPTED: "przyjęta", IN_WAREHOUSE: "w magazynie", OUT_FOR_DELIVERY: "w doręczeniu",
  DELIVERED: "doręczona", FAILED: "nieudane doręczenie", RETURNED: "zwrot do nadawcy",
};
const NEXT = {
  ACCEPTED: ["IN_WAREHOUSE"], IN_WAREHOUSE: ["OUT_FOR_DELIVERY"], OUT_FOR_DELIVERY: ["DELIVERED", "FAILED"],
  FAILED: ["OUT_FOR_DELIVERY", "RETURNED"], DELIVERED: [], RETURNED: [],
};
const zl = (grosze) => (grosze / 100).toFixed(2).replace(".", ",") + " zł";

// Liczba wpisana po polsku („45,50”) lub z kropką. Błędny zapis zgłasza wyjątek
// zamiast cicho zamieniać się na 0 (BUG-01).
function parseDecimal(text, label, decimals) {
  const t = String(text).trim().replace(/\s/g, "").replace(",", ".");
  const re = new RegExp(`^[0-9]+([.][0-9]{1,${decimals}})?$`);
  if (t === "" || !re.test(t)) throw new Error(`${label}: podaj liczbę, np. ${decimals === 2 ? "45,50" : "2,5"}`);
  return Number(t);
}

class ApiClient {
  constructor() { this.token = sessionStorage.getItem("token"); }
  async call(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = res.status === 204 ? null : await res.json();
    if (!res.ok) {
      const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join("; ") : data.detail;
      throw new Error(data.field ? `${data.field}: ${detail}` : detail);
    }
    return data;
  }
  setToken(t) { this.token = t; t ? sessionStorage.setItem("token", t) : sessionStorage.removeItem("token"); }
}

class SessionViewModel {
  constructor(api) { this.api = api; this.me = null; }
  async login(email, password) {
    const r = await this.api.call("POST", "/api/auth/login", { email, password });
    this.api.setToken(r.access_token);
    return this.load();
  }
  async load() { this.me = this.api.token ? await this.api.call("GET", "/api/me") : null; return this.me; }
  logout() { this.api.setToken(null); this.me = null; }
}

class OrdersViewModel {
  constructor(api) { this.api = api; this.orders = []; this.error = ""; }
  static toRequest(form) {
    return {
      receiver: form.receiver.value, phone: form.phone.value.trim(), zip: form.zip.value.trim(),
      size: form.size.value, weight_kg: parseDecimal(form.weight_kg.value, "Waga", 1),
      cod_grosze: Math.round(parseDecimal(form.cod.value || "0", "Pobranie", 2) * 100),
    };
  }
  async refresh() {
    this.orders = [];  // przy błędzie nie pokazujemy starych danych (BUG-06)
    this.orders = await this.api.call("GET", "/api/orders");
  }
  clear() { this.orders = []; }
  quote(req) { return this.api.call("POST", "/api/orders/quote", req); }
  async create(req) { const o = await this.api.call("POST", "/api/orders", req); await this.refresh(); return o; }
  async changeStatus(id, status) { await this.api.call("POST", `/api/orders/${id}/status`, { status }); await this.refresh(); }
}

class PlanningViewModel {
  constructor(api) { this.api = api; this.days = []; this.factor = 1; this.mape = null; }
  async refresh(factor = this.factor) {
    this.factor = factor;
    this.days = []; this.mape = null;  // przy błędzie (np. 403) tabela ma być pusta (BUG-06)
    const r = await this.api.call("GET", `/api/planning/plan?horizon=14&volume_factor=${factor}`);
    this.days = r.days;
    try { this.mape = (await this.api.call("GET", "/api/planning/accuracy?weeks=4")).mape_percent; } catch { this.mape = null; }
  }
  importCsv(text) { return this.api.call("POST", "/api/planning/history", { csv: text }); }
  clear() { this.days = []; this.mape = null; this.factor = 1; }
}

class TrackingViewModel {
  constructor(api) { this.api = api; }
  find(number) { return this.api.call("GET", `/api/tracking/${encodeURIComponent(number.trim())}`); }
}

// ---------------------------------------------------------------- widoki
const $ = (id) => document.getElementById(id);
const api = new ApiClient();
const session = new SessionViewModel(api);
const ordersVm = new OrdersViewModel(api);
const planVm = new PlanningViewModel(api);
const trackVm = new TrackingViewModel(api);

function show(view) {
  for (const v of ["login", "orders", "planning", "tracking"]) $(`view-${v}`).hidden = v !== view;
  if (view === "orders") ordersVm.refresh().then(renderOrders)
    .catch((e) => { renderOrders(); $("order-error").textContent = e.message; });
  if (view === "planning") planVm.refresh().then(renderPlan)
    .catch((e) => { renderPlan(); $("plan-error").textContent = e.message; });
}

function renderHeader() {
  $("nav").hidden = !session.me;
  // przyciski widoczne tylko dla ról, które mają dostęp do danego ekranu
  document.querySelectorAll("[data-roles]").forEach((b) => {
    b.hidden = !session.me || !b.dataset.roles.split(",").some((r) => session.me.roles.includes(r));
  });
  $("who").textContent = session.me ? `${session.me.tenant_name} · ${session.me.email} (${session.me.roles.join(", ")})` : "";
}

function renderOrders() {
  $("orders-body").innerHTML = "";
  for (const o of ordersVm.orders) {
    const tr = document.createElement("tr");
    for (const v of [o.tracking_number, o.receiver, o.zip, o.size, zl(o.price_grosze), STATUS_PL[o.status]]) {
      const td = document.createElement("td"); td.textContent = v; tr.appendChild(td);
    }
    const td = document.createElement("td");
    for (const next of NEXT[o.status]) {
      const b = document.createElement("button");
      b.textContent = STATUS_PL[next];
      b.onclick = () => ordersVm.changeStatus(o.id, next).then(renderOrders).catch((e) => alert(e.message));
      td.appendChild(b);
    }
    tr.appendChild(td);
    $("orders-body").appendChild(tr);
  }
}

function renderPlan() {
  $("plan-error").textContent = "";
  $("accuracy").textContent = planVm.mape === null ? "" : `Trafność prognozy (MAPE, 4 tyg.): ${planVm.mape.toFixed(1).replace(".", ",")}%`;
  $("plan-body").innerHTML = "";
  for (const d of planVm.days) {
    const tr = document.createElement("tr");
    if (d.warnings.length) tr.className = "warn";
    for (const v of [d.day, Math.round(d.forecast), `${d.couriers_min} / ${d.couriers_opt}`, `${d.vans_min} / ${d.vans_opt}`,
      `${Math.round(d.area_min)} / ${Math.round(d.area_opt)}`, d.warnings.join("; ")]) {
      const td = document.createElement("td"); td.textContent = v; tr.appendChild(td);
    }
    $("plan-body").appendChild(tr);
  }
}

$("login-form").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await session.login(e.target.email.value, e.target.password.value);
    renderHeader(); show("orders");
  } catch (err) { $("login-error").textContent = err.message; }
};
$("logout").onclick = () => {
  // wylogowanie czyści stan wszystkich ekranów, żeby kolejna osoba nie zobaczyła cudzych danych (BUG-06)
  session.logout(); ordersVm.clear(); planVm.clear();
  renderOrders(); renderPlan(); $("track-history").innerHTML = ""; $("quote-result").textContent = "";
  for (const f of ["login-form", "order-form", "plan-form", "track-form"]) $(f).reset();  // BUG-07
  for (const e of ["login-error", "order-error", "plan-error", "track-error", "import-result"]) $(e).textContent = "";
  $("csv").value = "";
  renderHeader(); show("login");
};
$("go-tracking").onclick = (e) => { e.preventDefault(); show("tracking"); };
document.querySelectorAll("#nav [data-view]").forEach((b) => (b.onclick = () => show(b.dataset.view)));

$("quote-btn").onclick = async () => {
  $("order-error").textContent = "";
  try { $("quote-result").textContent = zl((await ordersVm.quote(OrdersViewModel.toRequest($("order-form")))).price_grosze); }
  catch (err) { $("order-error").textContent = err.message; }
};
$("order-form").onsubmit = async (e) => {
  e.preventDefault();
  $("order-error").textContent = "";
  try {
    const o = await ordersVm.create(OrdersViewModel.toRequest(e.target));
    $("quote-result").textContent = `Utworzono ${o.tracking_number}`;
    e.target.reset(); renderOrders();
  } catch (err) { $("order-error").textContent = err.message; }
};
$("plan-form").onsubmit = (e) => {
  e.preventDefault();
  planVm.refresh(Number(e.target.factor.value)).then(renderPlan).catch((err) => ($("plan-error").textContent = err.message));
};
$("import-btn").onclick = async () => {
  try {
    const r = await planVm.importCsv($("csv").value);
    $("import-result").textContent = `zapisano ${r.saved}, nadpisano ${r.overwritten}, odrzucone wiersze: ${r.rejected_rows.join(", ") || "brak"}`;
    await planVm.refresh(); renderPlan();
  } catch (err) { $("import-result").textContent = err.message; }
};
$("track-form").onsubmit = async (e) => {
  e.preventDefault();
  $("track-error").textContent = ""; $("track-history").innerHTML = "";
  try {
    const t = await trackVm.find(e.target.number.value);
    for (const h of t.history) {
      const li = document.createElement("li");
      li.textContent = `${new Date(h.changed_at).toLocaleString("pl-PL")} – ${STATUS_PL[h.status]}`;
      $("track-history").appendChild(li);
    }
  } catch (err) { $("track-error").textContent = err.message; }
};

session.load().then(() => { renderHeader(); show(session.me ? "orders" : "login"); })
  .catch(() => { session.logout(); renderHeader(); show("login"); });
