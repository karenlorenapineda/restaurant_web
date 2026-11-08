import { ConflictException } from "@nestjs/common";
import { GoogleOAuthController } from "./google-oauth.controller";
import { GoogleOAuthService } from "./google-oauth.service";
import { OAUTH_COOKIE } from "./oauth-transaction.service";
jest.mock("openid-client", () => ({}));
const state = "s".repeat(43),
  browser = "b".repeat(43),
  transaction = { state, nonce: "n", codeVerifier: "v" };
describe("Google OAuth HTTP flow", () => {
  const transactions = { create: jest.fn(), consume: jest.fn() },
    auth = { authenticateWithOAuth: jest.fn() },
    sessions = { createForUser: jest.fn() };
  let controller: GoogleOAuthController, response: any;
  const config = {
    settings: {
      clientId: "id",
      clientSecret: "secret",
      redirectUri: "https://localhost:18451/api/auth/google/callback",
    },
  };
  const request = (query: string) =>
    ({
      get: () => "localhost:18451",
      originalUrl: "/api/auth/google/callback?" + query,
      cookies: { [OAUTH_COOKIE]: browser },
    }) as any;
  let create: jest.SpyInstance, exchange: jest.SpyInstance;
  beforeEach(() => {
    jest.resetAllMocks();
    create = jest
      .spyOn(GoogleOAuthService.prototype, "createAuthorizationRequest")
      .mockResolvedValue({
        url: "https://accounts.google.com/auth",
        transaction,
      });
    exchange = jest
      .spyOn(GoogleOAuthService.prototype, "exchangeCallback")
      .mockResolvedValue({ subject: "google-42", email: "g@example.test" });
    controller = new GoogleOAuthController(
      config as any,
      transactions as any,
      auth as any,
      sessions as any,
    );
    response = {
      setHeader: jest.fn(),
      cookie: jest.fn(),
      clearCookie: jest.fn(),
      redirect: jest.fn(),
    };
    transactions.consume.mockResolvedValue(transaction);
    auth.authenticateWithOAuth.mockResolvedValue({
      id: "42",
      email: "g@example.test",
    });
    sessions.createForUser.mockResolvedValue({
      token: "session",
      expiresAt: new Date(),
    });
  });
  afterEach(() => jest.restoreAllMocks());
  it("reports disabled without exposing configuration", () =>
    expect(
      new GoogleOAuthController(
        { settings: null } as any,
        transactions as any,
        auth as any,
        sessions as any,
      ).providers(),
    ).toEqual({ google: false }));
  it("starts with a protected browser cookie, keeps the verifier on the server", async () => {
    expect(await controller.start(request(""), response)).toEqual({
      url: "https://accounts.google.com/auth",
    });
    expect(transactions.create).toHaveBeenCalledWith(
      transaction,
      expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
    );
    expect(response.cookie).toHaveBeenCalledWith(
      OAUTH_COOKIE,
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        maxAge: 600000,
      }),
    );
  });
  it("rejects a start from a different public host", async () => {
    await expect(
      controller.start({ get: () => "evil.test" } as any, response),
    ).rejects.toThrow("unavailable");
    expect(create).not.toHaveBeenCalled();
  });
  it("creates only a normal session after verified identity and redirects to the fixed account page", async () => {
    await controller.callback(
      request("state=" + state + "&code=code&next=https://evil.test"),
      response,
    );
    expect(auth.authenticateWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      subject: "google-42",
      email: "g@example.test",
    });
    expect(response.cookie).toHaveBeenCalledWith(
      "picasso_session",
      "session",
      expect.objectContaining({ httpOnly: true, secure: true }),
    );
    expect(response.redirect).toHaveBeenCalledWith(303, "/cuenta");
    expect(response.clearCookie).toHaveBeenCalledWith(
      OAUTH_COOKIE,
      expect.any(Object),
    );
  });
  it("does not exchange a missing, expired, wrong-browser or reused transaction", async () => {
    transactions.consume.mockResolvedValue(null);
    await controller.callback(
      request("state=" + state + "&code=code"),
      response,
    );
    expect(exchange).not.toHaveBeenCalled();
    expect(sessions.createForUser).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      303,
      "/entrar?oauth=expired",
    );
  });
  it.each([
    "state=" + state + "&code=a&code=b",
    "state=a&state=b&code=c",
    "state=" + state + "&error=a&error=b",
  ])("rejects duplicate callback parameters %s", async (query) => {
    await controller.callback(request(query), response);
    expect(transactions.consume).not.toHaveBeenCalled();
    expect(exchange).not.toHaveBeenCalled();
  });
  it("consumes cancellation without logging in", async () => {
    await controller.callback(
      request("state=" + state + "&error=access_denied"),
      response,
    );
    expect(exchange).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      303,
      "/entrar?oauth=cancelled",
    );
  });
  it("never links a password account by matching email", async () => {
    auth.authenticateWithOAuth.mockRejectedValue(new ConflictException());
    await controller.callback(
      request("state=" + state + "&code=code"),
      response,
    );
    expect(sessions.createForUser).not.toHaveBeenCalled();
    expect(response.redirect).toHaveBeenCalledWith(
      303,
      "/entrar?oauth=existing",
    );
  });
  it("does not expose provider or database errors in URLs", async () => {
    exchange.mockRejectedValue(new Error("SECRET CODE AND TOKENS"));
    await controller.callback(
      request("state=" + state + "&code=code"),
      response,
    );
    expect(response.redirect).toHaveBeenCalledWith(303, "/entrar?oauth=failed");
    expect(sessions.createForUser).not.toHaveBeenCalled();
  });
});
