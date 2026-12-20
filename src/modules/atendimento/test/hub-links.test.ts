import { describe, expect, it } from "vitest";
import { hubOwners, linkedPropertyIds } from "@/modules/atendimento/lib/owner-report-rules";

const props = [
  { id: "p1", name: "Lapa 20 - NSF 01", owners: ["Uelbio"], ownerIds: ["o1"] },
  { id: "p2", name: "Lapa 20 - NSF 02", owners: ["Uelbio"], ownerIds: ["o1"] },
  { id: "p3", name: "Copa 104", owners: ["Amália", "Rui"], ownerIds: ["o2", "o3"] },
  { id: "p4", name: "Ipanema 7", owners: ["Rui"], ownerIds: ["o3"] },
];

describe("vínculo da conversa com o Investor Hub", () => {
  it("vincular a um proprietário inclui todos os apartamentos dele", () => {
    expect(linkedPropertyIds([{ kind: "owner", hub_id: "o1" }], props)).toEqual(["p1", "p2"]);
  });

  it("vincular a um ou mais apartamentos inclui só esses", () => {
    expect(
      linkedPropertyIds(
        [
          { kind: "property", hub_id: "p2" },
          { kind: "property", hub_id: "p4" },
        ],
        props,
      ),
    ).toEqual(["p2", "p4"]);
  });

  it("proprietário + apartamento não repete apartamento", () => {
    expect(
      linkedPropertyIds(
        [
          { kind: "owner", hub_id: "o3" },
          { kind: "property", hub_id: "p3" },
        ],
        props,
      ),
    ).toEqual(["p3", "p4"]);
  });

  it("apartamento que saiu do Hub é ignorado", () => {
    expect(linkedPropertyIds([{ kind: "property", hub_id: "sumiu" }], props)).toEqual([]);
  });

  it("lista proprietários com quantos apartamentos têm", () => {
    expect(hubOwners(props)).toEqual([
      { id: "o2", name: "Amália", apartments: 1 },
      { id: "o3", name: "Rui", apartments: 2 },
      { id: "o1", name: "Uelbio", apartments: 2 },
    ]);
  });
});
