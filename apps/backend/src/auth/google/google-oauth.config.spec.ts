import { googleSettings } from "./google-oauth.config";
const valid = {
  GOOGLE_OAUTH_CLIENT_ID: "id",
  GOOGLE_OAUTH_CLIENT_SECRET: "secret",
  GOOGLE_OAUTH_REDIRECT_URI: "https://localhost:18451/api/auth/google/callback",
};
describe("Google OAuth configuration", () => {
  it("keeps Google disabled with no application configured", () =>
    expect(googleSettings({})).toBeNull());
  it("accepts a complete HTTPS configuration with a public port", () =>
    expect(googleSettings(valid)).toEqual({
      clientId: "id",
      clientSecret: "secret",
      redirectUri: valid.GOOGLE_OAUTH_REDIRECT_URI,
    }));
  it.each([
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "GOOGLE_OAUTH_REDIRECT_URI",
  ])("rejects a partial configuration missing %s", (key) =>
    expect(() => googleSettings({ ...valid, [key]: "" })).toThrow("all three"),
  );
  it.each([
    "http://localhost/api/auth/google/callback",
    "https://host/other",
    "https://host/api/auth/google/callback?next=evil",
    "https://host/api/auth/google/callback#fragment",
    "https://user:pass@host/api/auth/google/callback",
    "invalid",
  ])("rejects an unsafe callback %s", (url) =>
    expect(() =>
      googleSettings({ ...valid, GOOGLE_OAUTH_REDIRECT_URI: url }),
    ).toThrow(),
  );
});
