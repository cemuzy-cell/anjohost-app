import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Button } from "@/modules/rh/components/ui/button";

/** Returns a JPEG data URL when the user captures. */
export function CameraCapture({ onCapture, label = "Capturar", disabled }: { onCapture: (dataUrl: string) => void; label?: string; disabled?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 } })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setErr("Não foi possível acessar a câmera. Permita o acesso no navegador."));
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = Math.round((480 * v.videoHeight) / v.videoWidth);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    onCapture(c.toDataURL("image/jpeg", 0.8));
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-secondary">
        {err ? (
          <p className="flex h-full items-center justify-center p-6 text-center text-sm text-secondary-foreground">{err}</p>
        ) : (
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
        )}
        <div className="pointer-events-none absolute inset-[18%] rounded-[50%] border-2 border-dashed border-primary/70" />
      </div>
      <Button onClick={capture} disabled={!!err || disabled} className="w-full" size="lg">
        <Camera className="h-4 w-4" /> {label}
      </Button>
    </div>
  );
}
