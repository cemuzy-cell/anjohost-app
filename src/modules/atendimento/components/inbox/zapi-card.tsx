import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { QrCode, RefreshCw, Smartphone } from "lucide-react";
import { activateZapiWebhooks, getZapiQr, getZapiStatus } from "@/modules/atendimento/lib/zapi.functions";
import { Button } from "@/modules/atendimento/components/ui/button";
import { ZAPI_LINES, channelInfo, type WhatsAppChannel } from "@/modules/atendimento/lib/channels";

const QR_REFRESH_MS = 15_000;
const QR_MAX_TRIES = 3; // Z-API asks to stop after 3 unread codes and wait for a click

/** Connection boxes for every Z-API tab (Supervisão / Master), each with its own QR code. */
export function ZapiCard() {
  return (
    <section className="mt-8">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Conexões</h2>
      <div className="mt-3 space-y-3">
        {ZAPI_LINES.map((line) => (
          <ZapiLineCard key={line} line={line} />
        ))}
      </div>
    </section>
  );
}

function ZapiLineCard({ line }: { line: WhatsAppChannel }) {
  const LINE_LABEL = channelInfo(line).label;
  const qc = useQueryClient();
  const status = useServerFn(getZapiStatus);
  const activate = useServerFn(activateZapiWebhooks);
  const fetchQr = useServerFn(getZapiQr);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ["zapi-status", line],
    queryFn: () => status({ data: { line } }),
    staleTime: 30_000,
  });

  const stopQr = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const loadQr = useCallback(
    async (attempt: number) => {
      stopQr();
      setQrError(null);
      try {
        const r = await fetchQr({ data: { line } });
        if ("connected" in r) {
          setQr(null);
          setQrOpen(false);
          toast.success(`Celular conectado ao ${LINE_LABEL}.`);
          qc.invalidateQueries({ queryKey: ["zapi-status", line] });
          return;
        }
        if ("error" in r) {
          setQrError(r.error);
          return;
        }
        setQr(r.image);
        setTries(attempt);
        if (attempt < QR_MAX_TRIES) timer.current = setTimeout(() => void loadQr(attempt + 1), QR_REFRESH_MS);
        else timer.current = setTimeout(() => setQr(null), QR_REFRESH_MS);
      } catch (e) {
        setQrError(e instanceof Error ? e.message : "Não foi possível buscar o QR code");
      }
    },
    [fetchQr, qc, stopQr, line, LINE_LABEL],
  );

  useEffect(() => stopQr, [stopQr]);

  const openQr = () => {
    setQrOpen(true);
    void loadQr(1);
  };

  const onActivate = async () => {
    setBusy(true);
    try {
      const r = await activate({ data: { line } });
      if (r.ok) toast.success(`Pronto: as mensagens do ${LINE_LABEL} vão chegar no Atendimento.`);
      else toast.error(r.error);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ativar");
    } finally {
      setBusy(false);
    }
  };

  const label = isLoading
    ? "Verificando…"
    : !data?.configured
      ? "Ainda não configurado"
      : data.connected
        ? "Conectado"
        : "Celular desconectado";

  return (
      <div className="rounded-xl border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-full bg-secondary">
            <Smartphone className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{LINE_LABEL} (Z-API)</p>
            <p className={data?.connected ? "text-xs text-primary" : "text-xs text-muted-foreground"}>{label}</p>
          </div>
          <Button size="icon" variant="ghost" onClick={() => refetch()} aria-label="Verificar de novo" disabled={isFetching}>
            <RefreshCw className={isFetching ? "animate-spin" : ""} />
          </Button>
          {data?.configured && !data.connected && !qrOpen && (
            <Button size="sm" onClick={openQr}>
              <QrCode />
              Conectar celular
            </Button>
          )}
          {data?.configured && (
            <Button size="sm" variant="outline" onClick={onActivate} disabled={busy}>
              {busy ? "Ativando…" : "Ativar recebimento"}
            </Button>
          )}
        </div>

        {qrOpen && (
          <div className="mt-4 flex flex-col items-center gap-3 border-t pt-4 text-center sm:flex-row sm:items-start sm:text-left">
            <div className="flex size-56 shrink-0 items-center justify-center rounded-lg bg-background p-2">
              {qr ? (
                <img src={qr} alt={`QR code para conectar o ${LINE_LABEL}`} className="size-full rounded" />
              ) : (
                <QrCode className="size-10 text-muted-foreground" />
              )}
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-medium">Leia com o celular do número do {LINE_LABEL}</p>
              <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>Abra o WhatsApp no celular.</li>
                <li>Toque em ⋮ ou Configurações → Aparelhos conectados → Conectar um aparelho.</li>
                <li>Aponte a câmera para este código.</li>
              </ol>
              {qrError && <p className="text-destructive">{qrError}</p>}
              {!qr && !qrError && tries >= QR_MAX_TRIES && (
                <p className="text-muted-foreground">O código expirou.</p>
              )}
              <div className="flex gap-2 pt-1">
                {(!qr || qrError) && (
                  <Button size="sm" onClick={() => void loadQr(1)}>
                    Gerar novo QR code
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    stopQr();
                    setQrOpen(false);
                    setQr(null);
                    refetch();
                  }}
                >
                  Fechar
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
}
