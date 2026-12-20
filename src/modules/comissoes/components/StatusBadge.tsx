const styles: Record<string, string> = {
  pendente: "bg-warning/15 text-warning",
  validada: "bg-success/15 text-success",
  recusada: "bg-destructive/15 text-destructive",
};
const labels: Record<string, string> = { pendente: "Pendente", validada: "Validada", recusada: "Recusada" };

export function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}>{labels[status]}</span>;
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`mt-2 text-2xl font-semibold ${tone ?? ""}`}>{value}</div>
    </div>
  );
}
