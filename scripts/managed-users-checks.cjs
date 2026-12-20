const assert = require("node:assert/strict");
const { randomBytes, createHash } = require("node:crypto");
module.exports = async function ({
  prisma,
  api,
  expectStatus,
  admin,
  customer,
  waiter,
  kitchen,
  foreign,
}) {
  const prefix = "managed-users";
  const template = await prisma.user.findUnique({ where: { id: admin.id } });
  const restaurant = await prisma.restaurant.create({
    data: { name: "Access management isolated fixture", address: "" },
  });
  const position = await prisma.employeePosition.findFirst();
  const roles = {};
  for (const [key, name] of [
    ["admin", "Administrador"],
    ["staff", "Sala"],
    ["kitchen", "Cocina"],
  ])
    roles[key] = await prisma.userRole.upsert({
      where: { systemKey: key },
      create: { systemKey: key, name },
      update: {},
    });
  async function account(name, role) {
    const user = await prisma.user.create({
      data: {
        email: name + "@managed-users.test",
        roleId: roles[role].id,
        languageId: template.languageId,
        emailVerified: true,
        oauthProvider: "google",
        oauthId: name,
      },
    });
    const employee = await prisma.employee.create({
      data: {
        userId: user.id,
        firstName: name,
        lastName: "Prueba",
        positionId: position.id,
        restaurantId: restaurant.id,
      },
    });
    return { ...user, employee };
  }
  async function cookie(id) {
    const token = randomBytes(32).toString("hex");
    await prisma.authSession.create({
      data: {
        userId: id,
        tokenHash: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    return "picasso_session=" + token;
  }
  const a = await account("admin-a", "admin"),
    b = await account("staff-b", "staff"),
    c = await account("kitchen-c", "kitchen");
  let ca = await cookie(a.id),
    cb = await cookie(b.id);
  const actor = (user) => ({
    userId: user.id,
    employeeId: user.employee.id,
    restaurantId: restaurant.id,
    role: "admin",
    roleLabel: "Administrador",
    name: "Fixture",
    email: user.email,
  });
  for (const [who, status] of [
    [undefined, 401],
    [customer.cookie, 403],
    [waiter.cookie, 403],
    [kitchen.cookie, 403],
  ]) {
    for (const [route, options] of [
      [prefix, {}],
      [prefix + "/" + b.id, {}],
      [
        prefix + "/" + b.id,
        { method: "PATCH", body: { firstName: "Changed", lastName: "Name" } },
      ],
      [
        prefix + "/" + b.id + "/role",
        { method: "PATCH", body: { role: "admin" } },
      ],
      [prefix + "/" + b.id, { method: "DELETE" }],
      [prefix + "/" + b.id + "/block", { method: "POST" }],
      [prefix + "/" + b.id + "/activate", { method: "POST" }],
      [prefix + "/" + b.id + "/restore", { method: "POST" }],
      [prefix + "/transfer", { method: "POST", body: { targetUserId: b.id } }],
    ])
      await expectStatus(route, who, status, options);
  }
  const otherPosition = await prisma.employeePosition.findFirst({
    where: { id: { not: position.id } },
  });
  await expectStatus(prefix + "/" + a.id, ca, 409, {
    method: "PATCH",
    body: {
      firstName: "Admin",
      lastName: "Fixture",
      phone: "",
      positionId: otherPosition.id,
    },
  });
  await expectStatus(prefix + "/" + b.id, ca, 400, {
    method: "PATCH",
    body: { firstName: "Staff", lastName: "Fixture", positionId: 2147483647 },
  });
  const listing = (await expectStatus(prefix, ca, 200)).body;
  assert.deepEqual(
    listing.map((u) => u.id).sort((x, y) => x - y),
    [a.id, b.id, c.id],
  );
  for (const row of listing) {
    assert.ok(!("passwordHash" in row));
    assert.ok(!("oauthId" in row));
    assert.ok(!("sessions" in row));
  }
  assert.equal(listing.find((u) => u.id === a.id).protectedAdmin, true);
  for (const target of [admin, foreign]) {
    for (const [suffix, method, body] of [
      ["", "GET"],
      ["", "PATCH", { firstName: "Cross", lastName: "Restaurant" }],
      ["/role", "PATCH", { role: "admin" }],
      ["", "DELETE"],
      ["/block", "POST"],
      ["/activate", "POST"],
      ["/restore", "POST"],
    ])
      await expectStatus(prefix + "/" + target.id + suffix, ca, 404, {
        method,
        body,
      });
    await expectStatus(prefix + "/transfer", ca, 404, {
      method: "POST",
      body: { targetUserId: target.id },
    });
  }
  await expectStatus(prefix + "/" + a.id + "/role", ca, 409, {
    method: "PATCH",
    body: { role: "staff" },
  });
  await expectStatus(prefix + "/" + a.id, ca, 409, { method: "DELETE" });
  await expectStatus(prefix + "/" + a.id + "/block", ca, 409, {
    method: "POST",
  });
  await expectStatus(prefix + "/" + b.id + "/role", ca, 400, {
    method: "PATCH",
    body: { role: "root" },
  });
  await expectStatus(prefix + "/" + b.id, ca, 400, {
    method: "PATCH",
    body: { firstName: "X", lastName: "Y", email: "changed@example.test" },
  });
  await expectStatus(prefix + "/" + b.id, ca, 200, {
    method: "PATCH",
    body: { firstName: "Nombre editado", lastName: "Prueba" },
  });
  assert.equal(
    (await expectStatus(prefix + "/" + b.id, ca, 200)).body.firstName,
    "Nombre editado",
  );
  await expectStatus(prefix + "/" + b.id + "/role", ca, 403, {
    method: "PATCH",
    body: { role: "admin" },
    headers: { Origin: "https://foreign.example" },
  });
  await expectStatus(prefix + "/" + b.id + "/role", ca, 200, {
    method: "PATCH",
    body: { role: "admin" },
  });
  await expectStatus(prefix, cb, 401);
  cb = await cookie(b.id);
  await expectStatus(prefix, cb, 200);
  // Atomic transfer promotes the receiver and demotes the sender to floor staff.
  await expectStatus(prefix + "/transfer", ca, 201, {
    method: "POST",
    body: { targetUserId: b.id },
  });
  await expectStatus(prefix, ca, 401);
  await expectStatus(prefix, cb, 401);
  ca = await cookie(a.id);
  cb = await cookie(b.id);
  await expectStatus(prefix, ca, 403);
  await expectStatus(prefix, cb, 200);
  assert.equal(
    (
      await prisma.user.findUnique({
        where: { id: a.id },
        include: { role: true },
      })
    ).role.systemKey,
    "staff",
  );
  await expectStatus(prefix + "/" + a.id + "/role", cb, 200, {
    method: "PATCH",
    body: { role: "admin" },
  });
  ca = await cookie(a.id);
  await expectStatus(prefix + "/" + b.id + "/role", ca, 200, {
    method: "PATCH",
    body: { role: "staff" },
  });
  cb = await cookie(b.id);
  await expectStatus(prefix + "/" + b.id + "/block", ca, 201, {
    method: "POST",
  });
  assert.equal(
    (await prisma.user.findUnique({ where: { id: b.id } })).isActive,
    false,
  );
  await expectStatus("auth/session", cb, 204);
  await expectStatus("auth/me", cb, 401);
  await expectStatus(prefix + "/" + b.id + "/activate", ca, 201, {
    method: "POST",
  });
  await expectStatus("auth/session", cb, 204);
  await expectStatus("auth/me", cb, 401);
  cb = await cookie(b.id);
  // History remains attached to the same IDs through deletion and restoration.
  const chat = await prisma.chatMessage.create({
    data: { senderId: a.id, receiverId: b.id, message: "history fixture" },
  });
  await expectStatus(prefix + "/" + b.id, ca, 200, { method: "DELETE" });
  let removed = await prisma.user.findUnique({
    where: { id: b.id },
    include: { employee: true },
  });
  assert.ok(removed.deletedAt);
  assert.equal(removed.isActive, false);
  assert.equal(removed.employee.isActive, false);
  assert.equal(
    (await prisma.chatMessage.findUnique({ where: { id: chat.id } }))
      .receiverId,
    b.id,
  );
  await expectStatus("auth/session", cb, 204);
  await expectStatus("auth/me", cb, 401);
  await expectStatus("employees/" + b.employee.id + "/activate", ca, 404, {
    method: "PATCH",
  });
  await expectStatus(prefix + "/" + b.id + "/activate", ca, 409, {
    method: "POST",
  });
  await expectStatus(prefix + "/" + b.id, ca, 409, {
    method: "PATCH",
    body: { firstName: "X", lastName: "Y" },
  });
  await expectStatus(prefix + "/" + b.id + "/restore", ca, 201, {
    method: "POST",
  });
  removed = await prisma.user.findUnique({
    where: { id: b.id },
    include: { employee: true, role: true },
  });
  assert.equal(removed.deletedAt, null);
  assert.equal(removed.isActive, true);
  assert.equal(removed.role.systemKey, "staff");
  assert.equal(removed.employee.isActive, false);
  cb = await cookie(b.id);
  await expectStatus("employees", cb, 403);
  await expectStatus("employees/" + b.employee.id + "/activate", ca, 200, {
    method: "PATCH",
  });
  await expectStatus("employees", cb, 200);
  // Stale actors cannot mutate after demotion; all relevant paths share the restaurant lock.
  const {
    UserManagementService,
  } = require("../apps/backend/dist/user-management/user-management.service");
  const {
    EmployeesService,
  } = require("../apps/backend/dist/employees/employees.service");
  const service = new UserManagementService(prisma),
    employeeService = new EmployeesService(prisma);
  await assert.rejects(
    service.state(actor(b), c.id, "block"),
    /Active administrator/,
  );
  await service.changeRole(actor(a), b.id, "admin");
  const concurrent = await Promise.allSettled([
    service.state(actor(a), a.id, "block"),
    employeeService.deactivateEmployee(b.employee.id, restaurant.id),
  ]);
  assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
  const remaining = await prisma.user.count({
    where: {
      isActive: true,
      deletedAt: null,
      roleId: roles.admin.id,
      employee: { is: { restaurantId: restaurant.id, isActive: true } },
    },
  });
  assert.equal(remaining, 1);
  console.log(
    "PASS: account CRUD, reversible deletion/history, session revocation, role changes, atomic transfer, last-admin concurrency and restaurant isolation",
  );
};
