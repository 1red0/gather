/** Too many wrong passwords from one network. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, cookieJar } from "../support/api";
import { TEST_USER, signIn } from "../support/accounts";

beforeEach(signIn);

describe("login throttling per network", () => {
  it("refuses logins from a network after many failures, even for other accounts", async () => {
    cookieJar.clear();
    const headers = { "x-forwarded-for": "203.0.113.9" };
    for (let attempt = 0; attempt < 20; attempt++) {
      const result = await call("login", "POST", {
        body: { username: `nobody${attempt}`, password: "wrong" },
        headers,
      });
      expect(result.status).toBe(401);
    }
    expect((await call("login", "POST", { body: TEST_USER, headers })).status).toBe(429);
    expect(
      (await call("login", "POST", { body: TEST_USER, headers: { "x-forwarded-for": "198.51.100.2" } })).status,
    ).toBe(200);
  });
});
