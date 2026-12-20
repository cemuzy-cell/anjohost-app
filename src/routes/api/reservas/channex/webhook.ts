import { createFileRoute } from "@tanstack/react-router";

// A Channex avisa aqui quando chega reserva nova, alterada ou cancelada.
// O aviso so dispara a leitura do feed com a nossa chave; o corpo recebido nao e usado como dado.
let lastRun = 0;

async function handle() {
  if (Date.now() - lastRun < 2_000) return Response.json({ ok: true, throttled: true });
  lastRun = Date.now();
  try {
    const { pullBookings } = await import("@/modules/reservas/lib/channex.server");
    const r = await pullBookings();
    return Response.json({ ok: true, ...r });
  } catch (e) {
    console.error("[channex webhook]", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/reservas/channex/webhook")({
  server: {
    handlers: {
      POST: () => handle(),
      GET: () => Response.json({ ok: true, info: "Anjo Host · webhook Channex" }),
    },
  },
});
