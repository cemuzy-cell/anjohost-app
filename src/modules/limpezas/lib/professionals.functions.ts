import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const professionalSchema = z.object({
  kind: z.enum(["maintenance", "cleaner"]),
  personType: z.enum(["pf", "pj"]),
  fullName: z.string().trim().min(3, "Informe o nome completo").max(120),
  companyName: z.string().trim().max(160).optional().default(""),
  documentNumber: z
    .string()
    .trim()
    .transform((s) => s.replace(/\D/g, ""))
    .refine((s) => s.length === 11 || s.length === 14, "CPF (11 números) ou CNPJ (14 números)"),
  phone: z
    .string()
    .trim()
    .refine((s) => s.replace(/\D/g, "").length >= 10, "Telefone com DDD")
    .pipe(z.string().max(30)),
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(255),
  password: z.string().min(6, "Senha com pelo menos 6 caracteres").max(72),
  regions: z.string().trim().min(2, "Informe os bairros onde atende").max(500),
  availability: z.string().trim().min(2, "Informe a disponibilidade").max(300),
  experience: z.string().trim().min(2, "Informe a experiência").max(1500),
  services: z.array(z.string().trim().min(1).max(60)).min(1, "Escolha pelo menos um serviço").max(20),
  taxType: z.enum(["cpf", "mei"]).optional(),
  meiCnpj: z.string().trim().max(30).optional().default("").transform((s) => s.replace(/\D/g, "")),
  address: z.string().trim().max(300).optional().default(""),
  website: z.string().max(0).optional().default(""), // honeypot
});

/** Public: a professional (maintenance or cleaner) creates an account that waits for supervision approval. */
export const registerProfessional = createServerFn({ method: "POST" })
  .inputValidator((d) => professionalSchema.parse(d))
  .handler(async ({ data }) => {
    if (data.kind === "cleaner" && data.personType === "pj") throw new Error("Diaristas se cadastram como pessoa física.");
    if (data.personType === "pj" && data.companyName.length < 2) throw new Error("Informe o nome da empresa.");
    if (data.kind === "cleaner") {
      if (!data.taxType) throw new Error("Diga se você trabalha como pessoa física (CPF) ou MEI.");
      if (data.documentNumber.length !== 11) throw new Error("Informe seu CPF (11 números).");
      if (data.taxType === "mei" && data.meiCnpj.length !== 14) throw new Error("Informe o CNPJ do MEI (14 números).");
      if (data.address.length < 5) throw new Error("Informe seu endereço completo.");
    }
    const { supabaseAdmin } = await import("@/modules/limpezas/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });
    if (error || !created.user) {
      if (error && /already|registered|exists/i.test(error.message)) throw new Error("Este e-mail já tem cadastro. Use \"Entrar\".");
      if (error && /weak|easy to guess|pwned/i.test(error.message)) throw new Error("Essa senha é muito comum e fácil de adivinhar. Escolha outra.");
      console.error("registerProfessional createUser", error?.message);
      throw new Error("Não foi possível criar o cadastro. Tente novamente.");
    }
    const id = created.user.id;
    await supabaseAdmin.from("profiles").update({ full_name: data.fullName, phone: data.phone }).eq("id", id);
    const { error: aErr } = await supabaseAdmin.from("professional_applications").insert({
      user_id: id,
      kind: data.kind,
      person_type: data.personType,
      full_name: data.fullName,
      company_name: data.personType === "pj" ? data.companyName : null,
      document_number: data.documentNumber,
      phone: data.phone,
      email: data.email,
      regions: data.regions,
      availability: data.availability,
      experience: data.experience,
      services: data.services,
      tax_type: data.kind === "cleaner" ? (data.taxType ?? null) : null,
      mei_cnpj: data.kind === "cleaner" && data.taxType === "mei" ? data.meiCnpj : null,
      address: data.address || null,
    });
    if (aErr) {
      await supabaseAdmin.auth.admin.deleteUser(id).catch(() => {});
      throw new Error("Não foi possível salvar o cadastro. Tente novamente.");
    }
    return { ok: true };
  });
