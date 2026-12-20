import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/modules/inventario/lib/use-auth";

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !session) navigate({ to: "/inventario/auth" });
  }, [loading, session, navigate]);
  if (loading || !session)
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando…</div>;
  return <>{children}</>;
}
