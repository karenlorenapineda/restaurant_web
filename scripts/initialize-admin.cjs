// Explicit operator command. Never called by registration, OAuth or server startup.
const { isEmail } = require("class-validator");
class InitializationError extends Error {}
function settingsFromEnv(env) {
  const email = (env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (!email || email.length > 254 || !isEmail(email))
    throw new InitializationError(
      "Configura ADMIN_EMAIL con el correo de tu cuenta registrada.",
    );
  const text = (key, fallback, max = 255) => {
    const value = (env[key] ?? fallback).trim();
    if (!value || value.length > max)
      throw new InitializationError("Revisa " + key);
    return value;
  };
  const id = env.ADMIN_RESTAURANT_ID?.trim();
  if (id && (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647))
    throw new InitializationError("ADMIN_RESTAURANT_ID debe ser un ID válido.");
  return {
    email,
    firstName: text("ADMIN_FIRST_NAME", "Administrador"),
    lastName: text("ADMIN_LAST_NAME", "Inicial"),
    restaurantName: text("ADMIN_RESTAURANT_NAME", "Picasso"),
    address: (env.ADMIN_RESTAURANT_ADDRESS ?? "").trim(),
    restaurantId: id ? Number(id) : undefined,
  };
}
async function initializeAdmin(prisma, settings) {
  return prisma.$transaction(
    async (tx) => {
      // Serialize simultaneous operator invocations. All changes commit together.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(14242, 1)`;
      const user = await tx.user.findFirst({
        where: { email: { equals: settings.email, mode: "insensitive" } },
        include: { employee: { include: { restaurant: true } } },
      });
      if (!user)
        throw new InitializationError(
          "Primero inicia sesión con Google o regístrate con correo y contraseña en la web para crear la cuenta configurada.",
        );
      if (
        !user.isActive ||
        user.deletedAt ||
        !(
          user.passwordHash ||
          (user.emailVerified &&
            user.oauthProvider === "google" &&
            user.oauthId)
        )
      )
        throw new InitializationError(
          "Se necesita una cuenta activa con contraseña o verificada con Google.",
        );
      const roles = await tx.userRole.findMany({
        select: { id: true, name: true, systemKey: true },
      });
      const adminIds = roles
        .filter((role) =>
          ["admin", "administrator", "administrador"].includes(
            (role.systemKey ?? role.name).trim().toLowerCase(),
          ),
        )
        .map((role) => role.id);
      const other = await tx.user.findFirst({
        where: {
          id: { not: user.id },
          isActive: true,
          roleId: { in: adminIds },
          employee: { is: { isActive: true, restaurant: { isActive: true } } },
        },
        select: { id: true },
      });
      if (other)
        throw new InitializationError(
          "Ya existe otro administrador activo. Este comando es solo para el administrador inicial.",
        );
      let employee = user.employee,
        restaurant = employee?.restaurant;
      if (employee && (!employee.isActive || !restaurant.isActive))
        throw new InitializationError(
          "No se reactivan empleados ni restaurantes dados de baja.",
        );
      if (
        employee &&
        settings.restaurantId &&
        employee.restaurantId !== settings.restaurantId
      )
        throw new InitializationError(
          "La cuenta ya pertenece a otro restaurante. No se traslada automáticamente.",
        );
      if (!restaurant) {
        if (settings.restaurantId) {
          restaurant = await tx.restaurant.findUnique({
            where: { id: settings.restaurantId },
          });
          if (!restaurant?.isActive)
            throw new InitializationError(
              "El restaurante indicado no existe o está inactivo.",
            );
        } else {
          const matches = await tx.restaurant.findMany({
            where: { name: settings.restaurantName },
            take: 2,
          });
          if (matches.length > 1)
            throw new InitializationError(
              "Hay restaurantes con el mismo nombre. Configura ADMIN_RESTAURANT_ID.",
            );
          restaurant = matches[0];
          if (restaurant && !restaurant.isActive)
            throw new InitializationError("El restaurante está inactivo.");
          if (!restaurant)
            restaurant = await tx.restaurant.create({
              data: {
                name: settings.restaurantName,
                address: settings.address,
              },
            });
        }
      }
      if (!employee) {
        const positions = await tx.employeePosition.findMany({
          where: { name: "Administrador" },
          take: 2,
        });
        if (positions.length > 1)
          throw new InitializationError(
            "Hay puestos Administrador duplicados. Revísalos antes de continuar.",
          );
        const position =
          positions[0] ??
          (await tx.employeePosition.create({
            data: { name: "Administrador" },
          }));
        employee = await tx.employee.create({
          data: {
            userId: user.id,
            restaurantId: restaurant.id,
            positionId: position.id,
            firstName: settings.firstName,
            lastName: settings.lastName,
          },
        });
      }
      const role = await tx.userRole.upsert({
        where: { systemKey: "admin" },
        create: { systemKey: "admin", name: "Administrador" },
        update: {},
      });
      await tx.user.update({
        where: {
          id: user.id,
          isActive: true,
          deletedAt: null,
        },
        data: { roleId: role.id },
      });
      return {
        userId: user.id,
        employeeId: employee.id,
        restaurantId: restaurant.id,
      };
    },
    { maxWait: 10000, timeout: 15000 },
  );
}
module.exports = { initializeAdmin, settingsFromEnv, InitializationError };
if (require.main === module) {
  let prisma;
  Promise.resolve()
    .then(async () => {
      const settings = settingsFromEnv(process.env);
      const { PrismaClient } = require("@prisma/client");
      prisma = new PrismaClient();
      const result = await initializeAdmin(prisma, settings);
      console.log("Administrador inicial preparado:", JSON.stringify(result));
    })
    .catch((error) => {
      console.error(
        error instanceof InitializationError
          ? error.message
          : "No se pudo preparar el administrador. Comprueba la conexión y las migraciones.",
      );
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma?.$disconnect();
    });
}
