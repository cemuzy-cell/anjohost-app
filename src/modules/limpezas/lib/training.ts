import { locale } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/modules/limpezas/integrations/supabase/client";

export type ContractData = {
  full_name: string;
  cpf: string;
  tax_type: "cpf" | "mei";
  mei_cnpj: string;
  address: string;
  phone: string;
  email: string;
};

export const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");
export const fmtCpf = (s: string) => digits(s).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
export const fmtCnpj = (s: string) => digits(s).replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");

export const TAX_LABEL = { cpf: "Pessoa física (CPF)", mei: "MEI (tem CNPJ)" } as const;

export const PLACEHOLDERS: { tag: string; desc: string }[] = [
  { tag: "{{nome}}", desc: "Nome completo" },
  { tag: "{{documento}}", desc: "\"pessoa física, inscrita no CPF nº …\" ou \"MEI, inscrita no CNPJ nº …, CPF nº …\"" },
  { tag: "{{cpf}}", desc: "CPF" },
  { tag: "{{cnpj_mei}}", desc: "CNPJ do MEI (vazio se for CPF)" },
  { tag: "{{tipo}}", desc: "\"pessoa física\" ou \"Microempreendedora Individual (MEI)\"" },
  { tag: "{{endereco}}", desc: "Endereço" },
  { tag: "{{telefone}}", desc: "Telefone" },
  { tag: "{{email}}", desc: "E-mail" },
  { tag: "{{data}}", desc: "Data de hoje por extenso" },
];

/** Problems that keep the contract from being generated (empty list = ready). */
export function contractMissing(d: ContractData) {
  const m: string[] = [];
  if (d.full_name.trim().length < 3) m.push("nome completo");
  if (digits(d.cpf).length !== 11) m.push("CPF com 11 números");
  if (d.tax_type === "mei" && digits(d.mei_cnpj).length !== 14) m.push("CNPJ do MEI com 14 números");
  if (d.address.trim().length < 5) m.push("endereço");
  if (digits(d.phone).length < 10) m.push("telefone com DDD");
  return m;
}

export function fillContract(body: string, d: ContractData, today = new Date()) {
  const blank = "__________________";
  const mei = d.tax_type === "mei";
  const cpf = digits(d.cpf) ? fmtCpf(d.cpf) : blank;
  const cnpj = digits(d.mei_cnpj) ? fmtCnpj(d.mei_cnpj) : mei ? blank : "";
  const map: Record<string, string> = {
    nome: d.full_name.trim() || blank,
    cpf,
    cnpj_mei: cnpj,
    tipo: mei ? "Microempreendedora Individual (MEI)" : "pessoa física",
    documento: mei
      ? `Microempreendedora Individual (MEI), inscrita no CNPJ nº ${cnpj}, CPF nº ${cpf}`
      : `pessoa física, inscrita no CPF nº ${cpf}`,
    endereco: d.address.trim() || blank,
    telefone: d.phone.trim() || blank,
    email: d.email.trim() || blank,
    data: today.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }),
  };
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (all, k: string) => map[k.toLowerCase()] ?? all);
}

export async function downloadContractPdf(text: string, filename: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const margin = 20;
  const width = 170;
  const lh = 5.6;
  let y = 22;
  doc.setFontSize(11);
  for (const para of text.split("\n")) {
    const t = para.trimEnd();
    const bold = t.length > 2 && t === t.toUpperCase() && /[A-ZÀ-Ú]/.test(t);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    const lines: string[] = t.trim() === "" ? [""] : doc.splitTextToSize(t, width);
    for (const line of lines) {
      if (y > 277) { doc.addPage(); y = 22; }
      doc.text(line, margin, y);
      y += lh;
    }
  }
  doc.save(filename);
}

export function useClearance(uid: string | undefined) {
  return useQuery({
    queryKey: ["clearance", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data } = await supabase.from("cleaner_clearance").select("*").eq("user_id", uid!).maybeSingle();
      return data;
    },
  });
}

export function coursesRequired(exempt: boolean) {
  return !exempt;
}

export function useCourseExemption(uid: string) {
  return useQuery({
    queryKey: ["course-exemption", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("cleaner_course_exemptions").select("user_id").eq("user_id", uid).maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
}

export function usePublishedCourses() {
  return useQuery({
    queryKey: ["courses"],
    queryFn: async () => {
      const { data, error } = await supabase.from("courses").select("*").order("position").order("created_at");
      if (error) throw error;
      return data;
    },
  });
}

export function useAttempts(uid?: string) {
  return useQuery({
    queryKey: ["course-attempts", uid ?? "all"],
    queryFn: async () => {
      let q = supabase.from("course_attempts").select("*").order("created_at", { ascending: false });
      if (uid) q = q.eq("user_id", uid);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
}

export async function cadastrosUrl(path: string | null | undefined) {
  if (!path) return null;
  const { data } = await supabase.storage.from("cadastros").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
