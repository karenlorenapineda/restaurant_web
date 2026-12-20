// Requires an empty, disposable local database; never reads the normal .env.
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { initializeAdmin, settingsFromEnv } = require("./initialize-admin.cjs");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.pathname, "/picasso_admin_initialization_test");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
const db = new PrismaClient();
const settings = settingsFromEnv({ ADMIN_EMAIL: " ADMIN@example.com " });
async function main() {
  assert.equal(await db.user.count(), 0, "Use a fresh test database");
  const initialPositions = await db.employeePosition.count();
  assert.ok(
    await db.employeePosition.findFirst({ where: { name: "Administrador" } }),
    "Apply the reference-data migrations first",
  );
  assert.throws(() => settingsFromEnv({ ADMIN_EMAIL: "invalid" }));
  await assert.rejects(
    initializeAdmin(db, settings),
    /Create the configured account first/,
  );
  assert.equal(await db.restaurant.count(), 0);
  const role = await db.userRole.upsert({
    where: { systemKey: "public_customer" },
    create: { name: "Cliente", systemKey: "public_customer" },
    update: {},
  });
  const language = await db.language.create({
    data: { code: "es", name: "Español" },
  });
  const user = await db.user.create({
    data: { email: settings.email, roleId: role.id, languageId: language.id },
  });
  await assert.rejects(
    initializeAdmin(db, settings),
    /password or verified Google sign-in/,
  );
  assert.equal(await db.employee.count(), 0);
  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: "test-password-hash",
    },
  });
  const results = await Promise.all([
    initializeAdmin(db, settings),
    initializeAdmin(db, settings),
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.equal(await db.employee.count(), 1);
  assert.equal(await db.restaurant.count(), 1);
  assert.equal(await db.employeePosition.count(), initialPositions);
  const promoted = await db.user.findUnique({
    where: { id: user.id },
    include: { role: true, employee: true },
  });
  assert.equal(promoted.role.systemKey, "admin");
  assert.equal(promoted.employee.isActive, true);
  assert.equal(promoted.emailVerified, false);
  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: null,
      oauthProvider: "google",
      oauthId: "verified-test-id",
      emailVerified: true,
    },
  });
  await db.employee.update({
    where: { id: promoted.employee.id },
    data: { firstName: "Conservado" },
  });
  await initializeAdmin(db, settings);
  assert.equal(
    (await db.employee.findUnique({ where: { id: promoted.employee.id } }))
      .firstName,
    "Conservado",
  );
  await assert.rejects(
    initializeAdmin(db, { ...settings, restaurantId: 99999 }),
    /another restaurant/,
  );
  const other = await db.user.create({
    data: {
      email: "other@example.com",
      roleId: role.id,
      languageId: language.id,
      oauthProvider: "google",
      oauthId: "other-id",
      emailVerified: true,
    },
  });
  await assert.rejects(
    initializeAdmin(db, { ...settings, email: other.email }),
    /Another active administrator/,
  );
  assert.equal(await db.employee.count(), 1);
  await db.employee.update({
    where: { id: promoted.employee.id },
    data: { isActive: false },
  });
  await assert.rejects(initializeAdmin(db, settings), /cannot reactivate/);
  assert.equal(
    (await db.employee.findUnique({ where: { id: promoted.employee.id } }))
      .isActive,
    false,
  );
  await db.employee.update({
    where: { id: promoted.employee.id },
    data: { isActive: true },
  });
  await db.restaurant.update({
    where: { id: results[0].restaurantId },
    data: { isActive: false },
  });
  await assert.rejects(initializeAdmin(db, settings), /cannot reactivate/);
  console.log(
    "Admin initialization: password account, atomic concurrent provisioning, repeatability, preserved data and privilege guards passed.",
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
