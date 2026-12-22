import { describe, expect, it } from "vitest";

import { themeChoice } from "@/lib/client/theme";

describe("the saved theme choice", () => {
  it("is the device's setting until someone picks one", () => {
    expect(themeChoice("")).toBe("system");
    expect(themeChoice("gather.lang=en")).toBe("system");
    expect(themeChoice("gather.theme=purple")).toBe("system");
  });

  it("is read among other cookies", () => {
    expect(themeChoice("gather.lang=en; gather.theme=dark")).toBe("dark");
    expect(themeChoice("gather.theme=light; gather.lang=en")).toBe("light");
  });
});
