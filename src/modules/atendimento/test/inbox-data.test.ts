import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn() }));
vi.mock("@/modules/atendimento/integrations/supabase/client", () => ({ supabase: { auth: { getUser: mocks.getUser }, from: mocks.from } }));
import { conversationsQuery, channelCountsQuery, messagesQuery, meQuery } from "@/modules/atendimento/lib/inbox-data";

function builder(data: unknown[]) {
  const result = { data, error: null };
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: data[0], error: null }),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return query;
}

describe("Inbox reads", () => {
  beforeEach(() => vi.clearAllMocks());
  it("shares one identity read between simultaneous inbox queries", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "staff", email: "test@example.com" } } });
    mocks.from.mockImplementation((table) => builder(table === "profiles" ? [{ id: "staff", approved: true }] : table === "user_roles" ? [{ role: "admin" }] : []));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await Promise.all([client.fetchQuery(meQuery), client.fetchQuery(conversationsQuery("airbnb")), client.fetchQuery(channelCountsQuery)]);
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
    expect(mocks.from.mock.calls.filter(([table]) => table === "user_roles")).toHaveLength(1);
    client.clear();
  });
  it("selects newest messages before limiting, then displays them chronologically", async () => {
    const messages = builder([{ id: "new", created_at: "2026-11-09T12:00:00Z" }, { id: "old", created_at: "2026-11-09T11:00:00Z" }]);
    mocks.from.mockImplementation((table) => table === "messages" ? messages : builder([]));
    const client = new QueryClient();
    await client.fetchQuery({ queryKey: ["me"], staleTime: 60_000, queryFn: async () => ({ id: "staff", level: "operador", email: null, profile: null, isAdmin: false, isMaster: false }) });
    const result = await client.fetchQuery(messagesQuery("chat"));
    expect(messages.order).toHaveBeenNthCalledWith(1, "created_at", { ascending: false });
    expect(messages.limit).toHaveBeenCalledWith(500);
    expect(result.messages.map((m) => m.id)).toEqual(["old", "new"]);
    client.clear();
  });
  it("keeps Demo reads fictional without consulting provider tables", async () => {
    const client = new QueryClient();
    await client.fetchQuery({ queryKey: ["me"], staleTime: 60_000, queryFn: async () => ({ id: "demo", level: "demo", email: null, profile: null, isAdmin: false, isMaster: false }) });
    const rows = await client.fetchQuery(conversationsQuery("whatsapp_hospede"));
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.source === "demo")).toBe(true);
    expect(mocks.from).not.toHaveBeenCalled();
    client.clear();
  });
});