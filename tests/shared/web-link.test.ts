import { expect, it } from "vitest";

import { WEB_LINK_PATTERN, webLinkIn } from "@/shared/client/web-link";

/** As a browser checks an input's pattern. */
const accepted = (text: string) => new RegExp(`^(?:${WEB_LINK_PATTERN})$`, "v").test(text);

it.each([
  ["www.conac.example.ro", "https://www.conac.example.ro"],
  [" maps.app.goo.gl/abc123 ", "https://maps.app.goo.gl/abc123"],
  ["http://conac.example.ro/meniu", "http://conac.example.ro/meniu"],
  ["Biserica Sf. Model https://maps.app.goo.gl/abc123", "https://maps.app.goo.gl/abc123"],
])("takes %j as the link %s", (typed, link) => {
  expect(accepted(typed)).toBe(true);
  expect(webLinkIn(typed)).toBe(link);
});

it.each(["conac", "javascript:alert(1.2)", "langa conac.ro"])("refuses %j", (typed) => {
  expect(accepted(typed)).toBe(false);
  expect(webLinkIn(typed)).toBe(typed);
});
