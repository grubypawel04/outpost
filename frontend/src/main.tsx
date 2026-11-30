import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./index.css";
import { Layout } from "./components/Layout";
import { ToastProvider } from "./components/ui";
import { ROLES, SessionProvider, useSession } from "./lib/session";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import Orders from "./pages/Orders";
import Planning from "./pages/Planning";
import Settings from "./pages/Settings";
import Tracking from "./pages/Tracking";

function Guard({ roles, children }: { roles?: string[]; children: ReactNode }) {
  const { can } = useSession();
  if (roles && !can(...roles)) return <Navigate to="/zamowienia" replace />;
  return <>{children}</>;
}

function App() {
  const { me, loading } = useSession();
  if (loading) return <div className="grid min-h-screen place-items-center"><div className="size-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" /></div>;
  if (!me) {
    return (
      <Routes>
        <Route path="/sledzenie" element={<Tracking standalone />} />
        <Route path="/sledzenie/:numer" element={<Tracking standalone />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route path="/logowanie" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<Guard roles={ROLES.dashboard}><Dashboard /></Guard>} />
        <Route path="zamowienia" element={<Orders />} />
        <Route path="planowanie" element={<Guard roles={ROLES.planning}><Planning /></Guard>} />
        <Route path="sledzenie" element={<Tracking />} />
        <Route path="sledzenie/:numer" element={<Tracking />} />
        <Route path="ustawienia" element={<Guard roles={ROLES.dashboard}><Settings /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <ToastProvider><App /></ToastProvider>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
