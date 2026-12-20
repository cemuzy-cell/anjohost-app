import { describe, expect, test } from "vitest";
import { contractMissing, coursesRequired, fillContract, type ContractData } from "../training";
import { inspectCountersigned, inspectSignedPdf } from "../pdf-signature";

const base: ContractData = { full_name: "Maria da Silva", cpf: "12345678909", tax_type: "cpf", mei_cnpj: "", address: "Rua A, 1, Copacabana", phone: "(21) 99999-9999", email: "m@x.com" };

test("cadastro direto dispensa cursos; cadastro público continua exigindo", () => {
  expect(coursesRequired(true)).toBe(false);
  expect(coursesRequired(false)).toBe(true);
});

describe("contrato da diarista", () => {
  test("CPF: documento sai como pessoa física com o CPF formatado", () => {
    expect(fillContract("{{nome}}, {{documento}}", base)).toBe("Maria da Silva, pessoa física, inscrita no CPF nº 123.456.789-09");
  });
  test("MEI: documento traz o CNPJ do MEI e o CPF", () => {
    const out = fillContract("{{documento}}", { ...base, tax_type: "mei", mei_cnpj: "12345678000190" });
    expect(out).toBe("Microempreendedora Individual (MEI), inscrita no CNPJ nº 12.345.678/0001-90, CPF nº 123.456.789-09");
  });
  test("MEI sem CNPJ não pode gerar contrato", () => {
    expect(contractMissing({ ...base, tax_type: "mei" })).toContain("CNPJ do MEI com 14 números");
  });
  test("dados completos não têm pendências", () => {
    expect(contractMissing(base)).toEqual([]);
  });
});

describe("contrato assinado", () => {
  test("PDF sem assinatura digital é recusado", () => {
    expect(inspectSignedPdf("%PDF-1.7\n1 0 obj <<>> endobj").signed).toBe(false);
  });
  test("PDF assinado pelo gov.br é reconhecido", () => {
    const hex = Buffer.from("AC Final do Governo Federal do Brasil v1").toString("hex");
    const r = inspectSignedPdf(`%PDF-1.7\n<< /Type /Sig /ByteRange [0 10 20 30] /Contents <${hex}> >>`);
    expect(r).toEqual({ isPdf: true, signed: true, govbr: true });
  });
});

describe("assinatura da Anjo Host", () => {
  const hex = Buffer.from("AC Final do Governo Federal do Brasil v1").toString("hex");
  const sig = `\n<< /Type /Sig /ByteRange [0 10 20 30] /Contents <${hex}> >>\n`;
  const daDiarista = `%PDF-1.7\ncontrato${sig}%%EOF`;
  test("mesmo arquivo com uma assinatura a mais é aceito como as duas assinaturas", () => {
    expect(inspectCountersigned(daDiarista, daDiarista + sig + "%%EOF")).toEqual({ isPdf: true, sameDocument: true, newSignature: true, govbr: true });
  });
  test("outro arquivo não conta como o contrato da diarista", () => {
    expect(inspectCountersigned(daDiarista, `%PDF-1.7\noutro contrato${sig}${sig}`).sameDocument).toBe(false);
  });
  test("arquivo sem assinatura nova é recusado", () => {
    expect(inspectCountersigned(daDiarista, daDiarista + "\n% sem assinatura").newSignature).toBe(false);
  });
});
