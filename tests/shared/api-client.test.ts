/** The browser's calls to the API. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, listAll } from "@/shared/client/api";
import { setCurrentLang } from "@/shared/i18n";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("API client", () => {
  const assign = vi.fn();

  function respond(status: number, body: unknown, json = true) {
    const fetchMock = vi.fn(async () =>
      json
        ? new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
        : new Response(String(body), { status }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  beforeEach(() => {
    assign.mockReset();
    vi.stubGlobal("window", { location: { pathname: "/guests", search: "?q=ana", assign } });
  });

  it("sends JSON and returns the answer", async () => {
    const fetchMock = respond(200, { id: 1 });
    await expect(api("/api/v1/guests", { method: "POST", body: { name: "Ana" } })).resolves.toEqual({ id: 1 });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/guests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Ana"}',
      cache: "no-store",
    });
  });

  it("reads without a body", async () => {
    const fetchMock = respond(200, []);
    await expect(listAll("tasks")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/tasks?offset=0&limit=1000", {
      method: "GET",
      headers: undefined,
      body: undefined,
      cache: "no-store",
    });
  });

  it("throws the server's message", async () => {
    respond(422, { detail: "Selected table does not exist" });
    await expect(api("/x")).rejects.toThrow("Selected table does not exist");
    respond(422, { detail: [{ msg: "name: Required" }, {}, { msg: "menu_type: Invalid" }] });
    await expect(api("/x")).rejects.toThrow("name: Required; menu_type: Invalid");
    respond(500, "<html>Bad gateway</html>", false);
    await expect(api("/x")).rejects.toThrow("The request could not be completed.");
  });

  it("sends a signed-out user to the login page and back", async () => {
    respond(401, { detail: "Authentication required" });
    await expect(api("/x")).rejects.toThrow("Authentication required");
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fguests%3Fq%3Dana");
  });

  it("stays on the page for a 401 when asked to", async () => {
    respond(401, { detail: "Incorrect username or password" });
    await expect(api("/api/auth/login", { method: "POST", body: {}, redirectOn401: false })).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });
});
