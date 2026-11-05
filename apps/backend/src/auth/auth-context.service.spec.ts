import { UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { AuthContextService, panelRole } from "./auth-context.service";
describe("own authenticated session context", () => {
  const findUnique = jest.fn();
  const service = new AuthContextService({
    user: { findUnique },
  } as unknown as PrismaService);
  const user = {
    id: 7,
    email: "staff@example.test",
    isActive: true,
    passwordHash: "private",
    role: { name: "Administrador", systemKey: null },
    employee: {
      id: 31,
      firstName: "Ana",
      lastName: "García",
      isActive: true,
      restaurantId: 4,
      restaurant: { isActive: true },
    },
  };
  beforeEach(() => findUnique.mockReset());
  it("returns only the authenticated user's identity and view context", async () => {
    findUnique.mockResolvedValue(user);
    await expect(service.getSession("7")).resolves.toEqual({
      id: "7",
      email: user.email,
      staff: {
        employeeId: 31,
        restaurantId: 4,
        name: "Ana García",
        role: "admin",
        roleLabel: "Administrador",
      },
    });
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: 7 });
    expect(findUnique.mock.calls[0][0].select.passwordHash).toBeUndefined();
  });
  it.each([null, { ...user, isActive: false }])(
    "rejects missing or disabled users",
    async (row) => {
      findUnique.mockResolvedValue(row);
      await expect(service.getSession("7")).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    },
  );
  it("does not query a malformed ID", async () => {
    await expect(service.getSession("1 OR 1=1")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(findUnique).not.toHaveBeenCalled();
  });
  it.each([
    { ...user, employee: null },
    { ...user, role: { name: "Administrador", systemKey: "public_customer" } },
    { ...user, role: { name: "Unknown", systemKey: null } },
    { ...user, employee: { ...user.employee, isActive: false } },
    {
      ...user,
      employee: { ...user.employee, restaurant: { isActive: false } },
    },
  ])(
    "does not expose staff access without an active, recognized assignment",
    async (row) => {
      findUnique.mockResolvedValue(row);
      expect((await service.getSession("7")).staff).toBeNull();
    },
  );
  it.each([
    ["Administrador", "admin"],
    ["Cocinero", "cocina"],
    ["Camarero", "empleado"],
    ["Gerente", null],
  ])("maps an explicit database role %s to a view", (name, role) =>
    expect(panelRole(null, name)).toBe(role),
  );
});
