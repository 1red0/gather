/** The browser's calls to the API. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorText } from "@/shared/client/error-text";
import { api, listAll } from "@/shared/client/api";
import { askToSignInWith, signingOut } from "@/shared/client/session-end";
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
    respond(500, "<html>Bad gateway</html>", false);
    const failure = await api("/x").catch((error: unknown) => error);
    expect(errorText(failure)).toBe("Cererea nu a putut fi finalizată.");
  });

  it("sends a signed-out user to the login page and back", async () => {
    respond(401, { detail: "Authentication required" });
    await expect(api("/x")).rejects.toThrow("Authentication required");
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fguests%3Fq%3Dana");
  });

  it("sends the request again once a page has had the person sign in", async () => {
    const answers = [new Response("{}", { status: 401 }), Response.json({ id: 1 })];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answers.shift()),
    );
    const stop = askToSignInWith(async () => true);
    await expect(api("/x", { method: "POST", body: {} })).resolves.toEqual({ id: 1 });
    stop();
    expect(assign).not.toHaveBeenCalled();
  });

  it("asks nothing about requests that were on their way when they signed out", async () => {
    respond(401, { detail: "Authentication required" });
    const ask = vi.fn(async () => true);
    const stillSignedIn = signingOut();
    const stop = askToSignInWith(ask);
    await expect(api("/x")).rejects.toThrow("Authentication required");
    stop();
    expect(ask).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    // Signing out failed, so a session that ends later is a surprise again.
    stillSignedIn();
    await expect(api("/x")).rejects.toThrow("Authentication required");
    expect(assign).toHaveBeenCalled();
  });

  it("refuses what waited when they don't sign in", async () => {
    respond(401, { detail: "Authentication required" });
    const stop = askToSignInWith(async () => false);
    await expect(api("/x")).rejects.toThrow("Authentication required");
    stop();
    expect(assign).not.toHaveBeenCalled();
  });

  it("stays on the page for a 401 when asked to", async () => {
    respond(401, { detail: "Incorrect username or password" });
    await expect(api("/api/auth/login", { method: "POST", body: {}, redirectOn401: false })).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });
});
