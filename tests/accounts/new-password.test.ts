import { describe, expect, it } from "vitest";

import { passwordProblem } from "@/features/settings/model/new-password";

const typed = (current_password: string, new_password: string, repeat_password = new_password) => ({
  current_password,
  new_password,
  repeat_password,
});

describe("choosing a new password", () => {
  it("names every empty field, and asks for the current one only of who has one", () => {
    expect(passwordProblem(typed("", ""), true)?.fields).toEqual([
      "current_password",
      "new_password",
      "repeat_password",
    ]);
    expect(passwordProblem(typed("", ""), false)?.fields).toEqual(["new_password", "repeat_password"]);
  });

  it("refuses a short one, and two that differ", () => {
    expect(passwordProblem(typed("old", "short"), true)?.fields).toEqual(["new_password"]);
    expect(passwordProblem(typed("old", "long enough", "long enougH"), true)?.fields).toEqual(["repeat_password"]);
  });

  it("has nothing to say about a good one", () => {
    expect(passwordProblem(typed("old", "long enough"), true)).toBeNull();
    expect(passwordProblem(typed("", "long enough"), false)).toBeNull();
  });
});
