import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { logixApi } from "@/features/logix/api";
import { ApiError, apiFetch, errorMessage, resolveMediaUrl, setNetworkObserver } from "@/lib/api/client";

jest.mock("@/lib/auth-client", () => ({
  authClient: { getToken: jest.fn(async () => "jwt-token-abc") },
  clearSession: jest.fn(async () => undefined),
}));
jest.mock("expo-linking", () => ({ createURL: () => "logix://" }));

const fetchMock = jest.fn<(url: string, init?: RequestInit) => Promise<Response>>();
global.fetch = fetchMock as unknown as typeof fetch;

function reply(status: number, body?: unknown) {
  const rawText = typeof body === "string" ? body : JSON.stringify(body ?? "");
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => rawText,
    arrayBuffer: async () => new TextEncoder().encode(rawText).buffer,
  } as Response;
}

beforeEach(() => {
  fetchMock.mockReset();
  setNetworkObserver(null);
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

  it("does not misclassify client-side FormData serialization errors as offline NETWORK_ERROR", async () => {
    const observer = jest.fn();
    setNetworkObserver(observer);
    fetchMock.mockRejectedValueOnce(new Error("Unsupported FormDataPart implementation"));

    const error = await apiFetch("/api/spareparts/import/preview", { method: "POST" }).catch((caught) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: "CLIENT_REQUEST_ERROR" });
    expect(observer).not.toHaveBeenCalled();
  });

  it("does not mark the device offline when a slow request hits timeout", async () => {
    jest.useFakeTimers();
    const observer = jest.fn();
    setNetworkObserver(observer);
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );

    try {
      const promise = apiFetch("/api/scans", { method: "POST", timeoutMs: 200 }).catch((caught) => caught);
      await jest.advanceTimersByTimeAsync(250);
      const error = await promise;
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
      expect(observer).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("uploads CSV import preview as JSON base64 after reading the local file URI (Expo SDK 58 fetch compatible)", async () => {
    const csvText = "SKU,Nama,Kategori,Stok,Modal,Jual\nSKU-01,LCD A57,LCD,2,100000,150000\n";
    fetchMock
      .mockResolvedValueOnce(reply(200, csvText))
      .mockResolvedValueOnce(
        reply(200, {
          data: {
            fileName: "stok.csv",
            totalRows: 1,
            newCount: 1,
            existingCount: 0,
            invalidCount: 0,
            missingPriceCount: 0,
            rows: [],
          },
        }),
      );

    const preview = await logixApi.previewImport({
      uri: "file:///data/user/0/com.logix.kyy/cache/DocumentPicker/abc.csv",
      name: "stok.csv",
      mimeType: "text/csv",
    });

    expect(preview.fileName).toBe("stok.csv");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe("file:///data/user/0/com.logix.kyy/cache/DocumentPicker/abc.csv");

    const [apiUrl, init = {}] = fetchMock.mock.calls[1];
    expect(apiUrl).toBe("http://api.test/api/spareparts/import/preview");
    expect(init.headers).toMatchObject({ "content-type": "application/json" });
    const parsedBody = JSON.parse(String(init.body)) as {
      fileName: string;
      mimeType: string;
      fileBase64: string;
    };
    expect(parsedBody.fileName).toBe("stok.csv");
    expect(parsedBody.mimeType).toBe("text/csv");
    expect(Buffer.from(parsedBody.fileBase64, "base64").toString("utf8")).toBe(csvText);
  });
});
