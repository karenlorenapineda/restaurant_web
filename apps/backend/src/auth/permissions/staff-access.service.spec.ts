import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { AuthContextService } from "../auth-context.service";
import { AuthSessionService } from "../session/auth-session.service";
import { StaffAccessService } from "./staff-access.service";
describe("Live staff access", () => {
  const sessions = { resolveUserId: jest.fn() },
    context = { getSession: jest.fn() };
  const access = new StaffAccessService(
    sessions as unknown as AuthSessionService,
    context as unknown as AuthContextService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    sessions.resolveUserId.mockResolvedValue("30");
  });
  it.each([undefined, null, "", 30])(
    "rejects an invalid token %s",
    async (token) => {
      await expect(access.fromToken(token)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(context.getSession).not.toHaveBeenCalled();
    },
  );
  it("rejects revoked or expired sessions", async () => {
    sessions.resolveUserId.mockResolvedValue(null);
    await expect(access.fromToken("expired")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
  it("rejects customers and inactive staff contexts", async () => {
    context.getSession.mockResolvedValue({
      id: "30",
      email: "x@example.test",
      staff: null,
    });
    await expect(access.fromToken("token")).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it("reads live role and restaurant each time instead of trusting a cached principal", async () => {
    const user = {
      id: "30",
      email: "x@example.test",
      staff: {
        employeeId: 20,
        restaurantId: 10,
        role: "admin",
        roleLabel: "Admin",
        name: "A",
      },
    };
    context.getSession.mockResolvedValueOnce(user).mockResolvedValueOnce({
      ...user,
      staff: { ...user.staff, role: "cocina", restaurantId: 11 },
    });
    expect((await access.fromToken("token")).role).toBe("admin");
    expect(await access.fromToken("token")).toMatchObject({
      userId: 30,
      restaurantId: 11,
      role: "cocina",
    });
    expect(context.getSession).toHaveBeenCalledTimes(2);
  });
});
