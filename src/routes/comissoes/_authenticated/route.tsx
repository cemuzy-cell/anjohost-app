import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/modules/comissoes/integrations/supabase/client";
import { Button } from "@/modules/comissoes/components/ui/button";
import { useMe, roleLabel } from "@/modules/comissoes/lib/me";
import logoSrc from "@/assets/anjohost-logo.svg";
const logo = { url: logoSrc };

export const Route = createFileRoute("/comissoes/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/comissoes/auth" });
  },
  component: Layout,
});

function Layout() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const isValidator = me?.role === "master" || me?.role === "supervisor";
  const isMaster = me?.role === "master";

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/comissoes/auth", replace: true });
  }

  const link = "rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground";
  const active = { className: "rounded-lg px-3 py-2 text-sm bg-accent text-primary" };

  return (
    <div className="min-h-screen" style={{ backgroundImage: "var(--gradient-glow)" }}>
      <header className="border-b bg-sidebar/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <Link to="/comissoes/painel" className="flex items-center gap-2">
            <img src={logo.url} alt="Anjo Host" className="object-contain h-9 w-9 rounded-md" />
            <span className="font-semibold">Anjo Host <span className="text-primary">Commission</span></span>
          </Link>
          <nav className="flex flex-wrap gap-1 md:ml-6">
            <Link to="/comissoes/painel" className={link} activeProps={active}>Minhas comissões</Link>
            {isValidator && <Link to="/comissoes/validar" className={link} activeProps={active}>Validar</Link>}
            <Link to="/comissoes/campanhas" className={link} activeProps={active}>Campanhas</Link>
            {isMaster && <Link to="/comissoes/regras" className={link} activeProps={active}>Regras</Link>}
            {isValidator && <Link to="/comissoes/equipe" className={link} activeProps={active}>Equipe</Link>}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {me && (
              <Link to="/comissoes/conta" className="rounded-lg px-2 py-1 text-right text-xs hover:bg-accent" title="Minha conta">
                <div className="font-medium">{me.name}</div>
                <div className="text-primary">{roleLabel[me.role]} · Minha conta</div>
              </Link>
            )}
            <Button variant="outline" size="sm" onClick={signOut}>Sair</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
