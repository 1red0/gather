import { describe, expect, it } from "vitest";

import { redactUrl } from "@/features/insights/model/analytics";

describe("redactUrl", () => {
  it("hides RSVP tokens and query strings from analytics", () => {
    expect(redactUrl("https://gather.example/rsvp/abc123secret")).toBe("https://gather.example/rsvp/[token]");
    expect(redactUrl("https://gather.example/rsvp/abc123secret?x=1#top")).toBe("https://gather.example/rsvp/[token]");
    expect(redactUrl("https://gather.example/invite/abc123secret")).toBe("https://gather.example/invite/[token]");
    expect(redactUrl("https://gather.example/login?next=%2Fguests")).toBe("https://gather.example/login");
    expect(redactUrl("https://gather.example/guests")).toBe("https://gather.example/guests");
  });
});
