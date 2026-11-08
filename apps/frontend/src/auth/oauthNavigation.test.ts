import { expect, it } from "vitest";
import { googleAuthorizationUrl } from "./oauthNavigation";
it("accepts only a Google HTTPS authorization destination", () =>
  expect(
    googleAuthorizationUrl(
      "https://accounts.google.com/o/oauth2/v2/auth?state=test",
    ),
  ).toContain("https://accounts.google.com/"));
it.each([
  "https://evil.test/",
  "http://accounts.google.com/",
  "https://accounts.google.com.evil.test/",
  "javascript:alert(1)",
  "https://user@accounts.google.com/",
  "https://accounts.google.com:8443/",
])("rejects an external navigation to %s", (url) =>
  expect(() => googleAuthorizationUrl(url)).toThrow(),
);
