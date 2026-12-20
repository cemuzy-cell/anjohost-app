import { SUHCASA } from "@/modules/crm/lib/contratos";

export function RodapeSuhcasa() {
  return (
    <footer className="mt-10 border-t bg-sidebar px-6 py-8 text-center text-xs leading-relaxed text-sidebar-foreground">
      <p className="font-semibold">{SUHCASA.razao}</p>
      <p className="opacity-80">CNPJ {SUHCASA.cnpj}</p>
      <p className="opacity-80">Sede: {SUHCASA.sede}</p>
      <p className="opacity-80">Loja Centro: Avenida Presidente Vargas, 590 — Sobreloja · Centro · Rio de Janeiro/RJ · CEP 20071-902</p>
      <p className="mt-2 opacity-60">© {new Date().getFullYear()} Suhcasa</p>
    </footer>
  );
}
