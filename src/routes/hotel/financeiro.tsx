import { createFileRoute } from "@tanstack/react-router";
import { FinanceiroHotel } from "@/modules/hotel/components/FinanceiroHotel";

export const Route = createFileRoute("/hotel/financeiro")({
  head: () => ({ meta: [{ title: "Financeiro · Hotel · Anjo Host" }] }),
  component: FinanceiroHotel,
});
