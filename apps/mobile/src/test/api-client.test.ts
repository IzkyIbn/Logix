import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ApiError, apiFetch, errorMessage, resolveMediaUrl } from "@/lib/api/client";

jest.mock("@/lib/auth-client", () => ({
  authClient: { getToken: jest.fn(async () => "jwt-token-abc") },
  clearSession: jest.fn(async () => undefined),
}));
jest.mock("expo-linking", () => ({ createURL: () => "logix://" }));

const fetchMock = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
global.fetch = fetchMock as unknown as typeof fetch;

function reply(status: number, body?: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body ?? "")),
  } as Response;
}

beforeEach(() => {
  fetchMock.mockReset();
});

describe("apiFetch", () => {
  it("sends the stored JWT bearer token and Logix app origin", async () => {
    fetchMock.mockResolvedValue(reply(200, { data: [] }));
    await apiFetch("/api/spareparts", { query: { limit: 20, offset: undefined } });

    const [url, init = {}] = fetchMock.mock.calls[0];
    expect(url).toBe("http://api.test/api/spareparts?limit=20");
    expect(init.credentials).toBe("omit");
    expect(init.headers).toMatchObject({
      authorization: "Bearer jwt-token-abc",
      "expo-origin": "logix://",
    });
    expect(init.headers).not.toHaveProperty("content-type");
  });

  it("sends JSON bodies", async () => {
    fetchMock.mockResolvedValue(reply(201, { data: { id: "1" } }));
    await apiFetch("/api/customers", { method: "POST", body: { name: "Budi" } });

    const [, init = {}] = fetchMock.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "content-type": "application/json" });
    expect(init.body).toBe('{"name":"Budi"}');
  });

  it("supports plain text CSV responses", async () => {
    fetchMock.mockResolvedValue(reply(200, "sku,name\nSKU-001,LCD"));
    const csv = await apiFetch<string>("/api/reports/export", {
      query: { type: "spareparts" },
      responseType: "text",
    });
    expect(csv).toContain("SKU-001");
  });

  it("turns the API error envelope into an ApiError", async () => {
    fetchMock.mockResolvedValue(
      reply(422, {
        error: {
          code: "INVALID_INPUT",
          message: "Periksa kembali data yang dikirim.",
          details: [{ field: "sku", message: "Wajib diisi" }],
        },
      }),
    );
    const error = await apiFetch("/api/spareparts").catch((caught) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 422, code: "INVALID_INPUT" });
    expect(errorMessage(error)).toBe("sku: Wajib diisi");
  });

  it("reports an unreachable server as a network error", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network request failed"));
    const error = await apiFetch("/api/spareparts").catch((caught) => caught);
    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("resolves signed API file URLs against API_URL", () => {
    expect(resolveMediaUrl("/api/files/profile_1.jpg?exp=123&sig=abc")).toBe(
      "http://api.test/api/files/profile_1.jpg?exp=123&sig=abc",
    );
    expect(resolveMediaUrl(null)).toBeNull();
  });
});
