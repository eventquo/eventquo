import { describe, expect, it } from "vitest";
import { blogPostUrl, MARKETING_SITE } from "@/lib/routes";

describe("blogPostUrl", () => {
  it("points blog posts at the marketing site, not the app subdomain", () => {
    expect(blogPostUrl("hello-world")).toBe("https://eventquo.com/blog/hello-world");
    expect(blogPostUrl("hello-world")).not.toContain("app.eventquo.com");
    expect(MARKETING_SITE).toBe("https://eventquo.com");
  });
});
