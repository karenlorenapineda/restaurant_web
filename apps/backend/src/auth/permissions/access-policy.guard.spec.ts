import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AccessPolicyGuard } from "./access-policy.guard";
import { PUBLIC_ROUTE } from "./access-policy";
import { StaffAccessService } from "./staff-access.service";
import { AuthOriginGuard } from "../guard/auth-origin.guard";
import { restaurantScope } from "./restaurant-scope";
const staff = {
  userId: 30,
  employeeId: 20,
  restaurantId: 10,
  email: "staff@example.test",
  name: "Staff",
  roleLabel: "Admin",
  role: "admin" as const,
};
describe("Access policy", () => {
  let publicRoute: boolean,
    roles: string[] | undefined,
    request: any,
    response: any,
    context: any;
  const access = { fromToken: jest.fn() },
    origin = { canActivate: jest.fn() };
  let guard: AccessPolicyGuard;
  beforeEach(() => {
    jest.resetAllMocks();
    publicRoute = false;
    roles = ["admin"];
    request = {
      cookies: { picasso_session: "real-token" },
      staff: { ...staff, role: "admin" },
    };
    response = { setHeader: jest.fn() };
    context = {
      getType: () => "http",
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    };
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === PUBLIC_ROUTE ? publicRoute : roles,
    };
    guard = new AccessPolicyGuard(
      reflector as unknown as Reflector,
      access as unknown as StaffAccessService,
      origin as unknown as AuthOriginGuard,
    );
    access.fromToken.mockResolvedValue(staff);
    origin.canActivate.mockReturnValue(true);
  });
  it("allows explicit public routes without loading an account", async () => {
    publicRoute = true;
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(access.fromToken).not.toHaveBeenCalled();
  });
  it("rejects an anonymous request even if it supplies a forged principal", async () => {
    access.fromToken.mockRejectedValue(new UnauthorizedException());
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
  it("closes undeclared routes by default", async () => {
    roles = undefined;
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it.each(["empleado", "cocina"])(
    "denies %s an administrative action",
    async (role) => {
      access.fromToken.mockResolvedValue({ ...staff, role });
      await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );
  it.each(["admin", "empleado", "cocina"])(
    "allows %s on a declared staff route",
    async (role) => {
      roles = ["admin", "empleado", "cocina"];
      access.fromToken.mockResolvedValue({ ...staff, role });
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.staff).toEqual({ ...staff, role });
      expect(access.fromToken).toHaveBeenCalledWith("real-token");
      expect(response.setHeader).toHaveBeenCalledWith(
        "Cache-Control",
        "no-store",
      );
    },
  );
  it("checks origin on protected mutations too", async () => {
    origin.canActivate.mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
  it("forces the session restaurant when no filter is supplied", () =>
    expect(
      restaurantScope({ from: "2026-01-01", restaurantId: undefined }, staff),
    ).toEqual({ from: "2026-01-01", restaurantId: 10 }));
  it("rejects a filter for a different restaurant", () =>
    expect(() => restaurantScope({ restaurantId: 99 }, staff)).toThrow(
      ForbiddenException,
    ));
});
