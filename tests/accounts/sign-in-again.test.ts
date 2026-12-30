// @vitest-environment happy-dom
/** Signing in again on the page where the session ended. */
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useSignInAgain } from "@/features/accounts/hooks/useSignInAgain";
import { api } from "@/shared/client/api";

import { refusedWith } from "../support/api";

let root: Root;
let page: ReturnType<typeof useSignInAgain>;
let session: string | null;

function Page() {
  const now = useSignInAgain("ana");
  useEffect(() => {
    page = now;
  });
  return null;
}

/** A server that knows Ana and her password. */
async function server(address: string, init?: RequestInit): Promise<Response> {
  if (address === "/api/auth/login") {
    if (!(init?.body as string).includes("right")) return Response.json(refusedWith("wrongSignIn"), { status: 401 });
    session = "ana";
  }
  return session
    ? Response.json({ username: session, asked: address })
    : Response.json(refusedWith("signInFirst"), { status: 401 });
}

beforeEach(async () => {
  session = null;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", server);
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(createElement(Page)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

/** Two requests of a page whose session is over, once the page asks to sign in. */
async function askTwice() {
  const answers = Promise.allSettled([api("/first"), api("/second")]);
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(page.isAsking).toBe(true);
  });
  return { answers };
}

it("lets everything that waited go on with the right password", async () => {
  const { answers } = await askTwice();
  await act(async () => expect(page.signIn("wrong")).rejects.toMatchObject({ status: 401 }));
  expect(page.isAsking).toBe(true);
  await act(async () => page.signIn("right"));
  expect(await answers).toMatchObject([{ value: { asked: "/first" } }, { value: { asked: "/second" } }]);
  expect(page.isAsking).toBe(false);
});

it("goes on when they come back from signing in on another tab, not before", async () => {
  const { answers } = await askTwice();
  await act(async () => void window.dispatchEvent(new Event("focus")));
  expect(page.isAsking).toBe(true);
  session = "ana";
  await act(async () => void window.dispatchEvent(new Event("focus")));
  expect(await answers).toMatchObject([{ status: "fulfilled" }, { status: "fulfilled" }]);
});

it("refuses what waited when they'd rather not", async () => {
  const { answers } = await askTwice();
  await act(async () => page.stop());
  expect(await answers).toMatchObject([{ status: "rejected" }, { status: "rejected" }]);
  expect(page.isAsking).toBe(false);
});
