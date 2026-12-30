/** Which addresses ask for an account, and which don't exist. */
import fs from "node:fs";

import { NextRequest } from "next/server";
import { expect, it } from "vitest";

import { proxy } from "@/proxy";

const visit = (address: string) => proxy(new NextRequest(`http://test.local${address}`));

it("asks for an account on every page of the planner", () => {
  const pages = fs.readdirSync("src/app/(planner)").filter((name) => !name.includes("."));
  expect(pages.length).toBeGreaterThan(15);
  for (const page of [...pages, "api-reference", "new-password", "guests/12"])
    expect(visit(`/${page}?a=b`).headers.get("location"), page).toBe(
      `http://test.local/login?next=${encodeURIComponent(`/${page}?a=b`)}`,
    );
});

it("lets an address nothing is at say so, but not one of the API's", () => {
  for (const address of ["/nu-exista", "/en/nothing", "/rsvp", "/invite"])
    expect(visit(address).headers.get("x-middleware-next"), address).toBe("1");
  expect(visit("/api/nothing").status).toBe(401);
});

it("opens the demo in English from /en/demo", () => {
  const answer = visit("/en/demo");
  expect(answer.headers.get("location")).toBe("http://test.local/demo/dashboard");
  expect(answer.cookies.get("gather.lang")?.value).toBe("en");
});
