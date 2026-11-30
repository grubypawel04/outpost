// SessionViewModel: stan zalogowanego użytkownika dla całej aplikacji.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore, type Me } from "./api";

interface Session {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  can: (...roles: string[]) => boolean;
}
const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setMe(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!tokenStore.get()) { setLoading(false); return; }
    api.me().then(setMe).catch(logout).finally(() => setLoading(false));
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api.login(email, password);
    tokenStore.set(r.access_token);
    setMe(await api.me());
  }, []);

  const value = useMemo<Session>(() => ({
    me, loading, login, logout,
    can: (...roles) => !!me && roles.some((r) => me.roles.includes(r)),
  }), [me, loading, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession poza SessionProvider");
  return s;
}

export const ROLES = {
  dashboard: ["owner", "dispatcher", "customer_service", "warehouse"],
  createOrder: ["owner", "dispatcher", "customer_service", "shop"],
  changeStatus: ["owner", "dispatcher", "warehouse", "courier"],
  planning: ["owner", "dispatcher"],
  settingsEdit: ["owner"],
};
