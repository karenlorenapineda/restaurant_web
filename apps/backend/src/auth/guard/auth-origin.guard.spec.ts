import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { AuthOriginGuard } from "./auth-origin.guard";
describe("auth mutation origin", () => {
  const guard = new AuthOriginGuard();
  function context(
    method: string,
    headers: Record<string, string>,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ method, get: (key: string) => headers[key] }),
      }),
    } as ExecutionContext;
  }
  it("permits a same-host HTTPS frontend through a reverse proxy", () =>
    expect(
      guard.canActivate(
        context("POST", {
          host: "localhost:18445",
          origin: "https://localhost:18445",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true));
  it.each([
    "https://evil.test",
    "null",
    "javascript:alert(1)",
    "https://localhost:9999",
    "https://localhost:18445/path",
    "https://user:pass@localhost:18445",
  ])("rejects foreign or invalid Origin %s", (origin) =>
    expect(() =>
      guard.canActivate(context("POST", { host: "localhost:18445", origin })),
    ).toThrow(ForbiddenException),
  );
  it("rejects browser cross-site submissions even without an Origin header", () =>
    expect(() =>
      guard.canActivate(
        context("POST", { host: "localhost", "sec-fetch-site": "cross-site" }),
      ),
    ).toThrow(ForbiddenException));
  it("permits non-browser clients without Origin", () =>
    expect(guard.canActivate(context("POST", { host: "localhost" }))).toBe(
      true,
    ));
});
