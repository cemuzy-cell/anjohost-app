import { createFileRoute } from "@tanstack/react-router";

// A Channex avisa aqui quando chega mensagem nova do Airbnb ou da Booking.
// O aviso so dispara a leitura das conversas com a nossa chave; o corpo recebido nao e usado como dado.
let lastRun = 0;

async function handle() {
  if (Date.now() - lastRun < 2_000) return Response.json({ ok: true, throttled: true });
  lastRun = Date.now();
  try {
    const { syncChannexMensagens } = await import("@/modules/atendimento/lib/channex-mensagens.server");
    const r = await syncChannexMensagens();
    return Response.json({ ok: true, ...r });
  } catch (e) {
    console.error("[channex mensagens]", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}

export const Route = createFileRoute("/api/atendimento/channex")({
  server: {
    handlers: {
      POST: () => handle(),
      GET: () => Response.json({ ok: true, info: "Anjo Host · mensagens Channex" }),
    },
  },
});
