const assert = require("node:assert/strict");

// Called by permissions-integration-smoke.cjs against its NEW disposable database.
module.exports = async function checkEmployeeSocial({
  api,
  expectStatus,
  prisma,
  waiter,
  kitchen,
  admin,
  foreign,
  customer,
  unknown,
}) {
  const currentAdmin = await prisma.employee.findUnique({
    where: { id: admin.employee.id },
  });
  const differentPosition = await prisma.employeePosition.findFirst({
    where: { id: { not: currentAdmin.positionId } },
  });
  await expectStatus(
    "employees/" + admin.employee.id + "/deactivate",
    admin.cookie,
    409,
    { method: "PATCH" },
  );
  await expectStatus("employees/" + admin.employee.id, admin.cookie, 409, {
    method: "PATCH",
    body: { positionId: differentPosition.id },
  });
  const {
    EmployeesService,
  } = require("../apps/backend/dist/employees/employees.service");
  const service = new EmployeesService(prisma);
  const originalRole = (
    await prisma.user.findUnique({ where: { id: kitchen.id } })
  ).roleId;
  const adminRole = (await prisma.user.findUnique({ where: { id: admin.id } }))
    .roleId;
  await prisma.user.update({
    where: { id: kitchen.id },
    data: { roleId: adminRole },
  });
  const removals = await Promise.allSettled([
    service.deactivateEmployee(admin.employee.id, currentAdmin.restaurantId),
    service.deactivateEmployee(kitchen.employee.id, currentAdmin.restaurantId),
  ]);
  assert.equal(removals.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(removals.filter((r) => r.status === "rejected").length, 1);
  await prisma.employee.updateMany({
    where: { id: { in: [admin.employee.id, kitchen.employee.id] } },
    data: { isActive: true, terminationDate: null },
  });
  await prisma.user.update({
    where: { id: kitchen.id },
    data: { roleId: originalRole },
  });
  console.log(
    "PASS: last administrator cannot change position or deactivate; concurrent removals preserve an administrator",
  );
  for (const [who, status] of [
    [undefined, 401],
    [customer.cookie, 403],
    [unknown.cookie, 403],
  ])
    await expectStatus("employee-social/me", who, status);
  const own = (await expectStatus("employee-social/me", waiter.cookie, 200))
    .body;
  assert.equal(
    own.email,
    (await prisma.user.findUnique({ where: { id: waiter.id } })).email,
  );
  await expectStatus("employee-social/me", waiter.cookie, 400, {
    method: "PATCH",
    body: { firstName: "X", lastName: "Y", phone: "123", role: "admin" },
  });
  await expectStatus("employee-social/me", waiter.cookie, 400, {
    method: "PATCH",
    body: { firstName: "X", lastName: "Y", phone: "123", userId: kitchen.id },
  });
  await expectStatus("employee-social/me", waiter.cookie, 200, {
    method: "PATCH",
    body: {
      firstName: own.firstName,
      lastName: own.lastName,
      phone: "+34 123",
    },
  });
  assert.equal(
    (await expectStatus("employee-social/me", waiter.cookie, 200)).body.phone,
    "+34 123",
  );
  await expectStatus("employee-social/me", waiter.cookie, 200, {
    method: "PATCH",
    body: { firstName: own.firstName, lastName: own.lastName, phone: "" },
  });
  console.log(
    "PASS: own profile, private contacts, updates and rejection of identity/role spoofing",
  );
  const root = "employee-social/";
  const pair = root + "friends/";
  const profiles = (await expectStatus(root + "directory", waiter.cookie, 200))
    .body;
  assert.deepEqual(
    profiles.map((row) => row.userId).sort((a, b) => a - b),
    [admin.id, waiter.id, kitchen.id].sort((a, b) => a - b),
  );
  for (const row of profiles) {
    assert.deepEqual(
      Object.keys(row).sort(),
      [
        "userId",
        "employeeId",
        "name",
        "position",
        "role",
        "relationship",
      ].sort(),
    );
  }
  for (const peer of [foreign, unknown, customer]) {
    await expectStatus(root + "profiles/" + peer.id, waiter.cookie, 404);
    await expectStatus(pair + peer.id, waiter.cookie, 404, { method: "POST" });
  }
  await expectStatus(root + "profiles/not-an-id", waiter.cookie, 400);
  await expectStatus(root + "profiles/2147483648", waiter.cookie, 400);
  await expectStatus(pair + waiter.id, waiter.cookie, 400, { method: "POST" });
  for (const [method, suffix] of [
    ["POST", ""],
    ["PATCH", "/accept"],
    ["PATCH", "/reject"],
    ["DELETE", ""],
  ]) {
    for (const [cookie, code] of [
      [undefined, 401],
      [customer.cookie, 403],
      [unknown.cookie, 403],
    ])
      await expectStatus(pair + kitchen.id + suffix, cookie, code, { method });
  }
  await expectStatus(pair + kitchen.id, waiter.cookie, 403, {
    method: "POST",
    headers: { Origin: "https://foreign.example" },
  });
  await expectStatus(pair + kitchen.id, waiter.cookie, 201, { method: "POST" });
  await expectStatus(pair + kitchen.id, waiter.cookie, 409, { method: "POST" });
  await expectStatus(pair + waiter.id, kitchen.cookie, 409, { method: "POST" });
  await expectStatus(pair + kitchen.id + "/accept", waiter.cookie, 403, {
    method: "PATCH",
  });
  await expectStatus(pair + waiter.id + "/accept", admin.cookie, 403, {
    method: "PATCH",
  });
  let listing = (await expectStatus(root + "friends", kitchen.cookie, 200))
    .body;
  assert.equal(listing.incoming[0].userId, waiter.id);
  await expectStatus(pair + waiter.id + "/reject", kitchen.cookie, 200, {
    method: "PATCH",
  });
  await expectStatus(pair + kitchen.id, waiter.cookie, 201, { method: "POST" });
  await expectStatus(pair + waiter.id + "/accept", kitchen.cookie, 200, {
    method: "PATCH",
  });
  for (const [user, peer] of [
    [waiter, kitchen],
    [kitchen, waiter],
  ]) {
    listing = (await expectStatus(root + "friends", user.cookie, 200)).body;
    assert.deepEqual(
      listing.friends.map((row) => row.userId),
      [peer.id],
    );
  }
  // Removing someone from an unrelated account cannot delete their friendship.
  await expectStatus(pair + kitchen.id, admin.cookie, 204, {
    method: "DELETE",
  });
  assert.equal(
    await prisma.friendship.count({ where: { status: "approved" } }),
    1,
  );
  await expectStatus(pair + waiter.id, kitchen.cookie, 204, {
    method: "DELETE",
  });
  assert.equal(await prisma.friendship.count(), 0);

  // Exercise the PostgreSQL lock with genuinely simultaneous reverse requests.
  for (let round = 0; round < 3; round++) {
    const attempts = await Promise.all([
      api(pair + kitchen.id, { cookie: waiter.cookie, method: "POST" }),
      api(pair + waiter.id, { cookie: kitchen.cookie, method: "POST" }),
    ]);
    assert.deepEqual(attempts.map((row) => row.status).sort(), [201, 409]);
    assert.equal(await prisma.friendship.count(), 1);
    await expectStatus(pair + kitchen.id, waiter.cookie, 204, {
      method: "DELETE",
    });
  }

  await expectStatus(pair + kitchen.id, waiter.cookie, 201, { method: "POST" });
  await expectStatus(pair + waiter.id + "/accept", kitchen.cookie, 200, {
    method: "PATCH",
  });
  await prisma.employee.update({
    where: { id: kitchen.employee.id },
    data: { isActive: false },
  });
  assert.equal(
    (await expectStatus(root + "friends", waiter.cookie, 200)).body.friends
      .length,
    0,
  );
  await expectStatus(root + "profiles/" + kitchen.id, waiter.cookie, 404);
  await expectStatus(root + "directory", kitchen.cookie, 403);
  await prisma.employee.update({
    where: { id: kitchen.employee.id },
    data: { isActive: true },
  });
  const template = await prisma.user.findUnique({ where: { id: customer.id } });
  const candidate = await prisma.user.create({
    data: {
      email: "new-google-staff@example.test",
      roleId: template.roleId,
      languageId: template.languageId,
      oauthProvider: "google",
      oauthId: "enrollment-fixture",
      emailVerified: true,
    },
  });
  const lookup = { method: "POST", body: { email: candidate.email } };
  for (const actor of [waiter, kitchen, customer, unknown])
    await expectStatus(root + "accounts/find", actor.cookie, 403, lookup);
  await expectStatus(root + "accounts/find", admin.cookie, 201, lookup);
  await expectStatus(root + "accounts/find", admin.cookie, 400, {
    method: "POST",
    body: { email: "invalid" },
  });
  await prisma.user.update({
    where: { id: candidate.id },
    data: { emailVerified: false },
  });
  await expectStatus(root + "accounts/find", admin.cookie, 404, lookup);
  await prisma.user.update({
    where: { id: candidate.id },
    data: { emailVerified: true },
  });
  const position = await prisma.employeePosition.findFirst();
  const enrollment = {
    email: candidate.email,
    firstName: "Nueva",
    lastName: "Compañera",
    positionId: position.id,
    role: "staff",
  };
  for (const actor of [waiter, kitchen, customer, unknown])
    await expectStatus(root + "accounts/enroll", actor.cookie, 403, {
      method: "POST",
      body: enrollment,
    });
  await expectStatus(root + "accounts/enroll", admin.cookie, 400, {
    method: "POST",
    body: { ...enrollment, role: "admin" },
  });
  await expectStatus(root + "accounts/enroll", admin.cookie, 400, {
    method: "POST",
    body: { ...enrollment, restaurantId: foreign.employee.restaurantId },
  });
  await expectStatus(root + "accounts/enroll", admin.cookie, 400, {
    method: "POST",
    body: { ...enrollment, positionId: 2147483647 },
  });
  assert.equal(
    await prisma.employee.count({ where: { userId: candidate.id } }),
    0,
  );
  const attempts = await Promise.all([
    api(root + "accounts/enroll", {
      cookie: admin.cookie,
      method: "POST",
      body: enrollment,
    }),
    api(root + "accounts/enroll", {
      cookie: admin.cookie,
      method: "POST",
      body: enrollment,
    }),
  ]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 404]);
  const enrolled = await prisma.user.findUnique({
    where: { id: candidate.id },
    include: { role: true, employee: true },
  });
  assert.equal(enrolled.role.systemKey, "staff");
  assert.equal(enrolled.employee.restaurantId, admin.employee.restaurantId);
  assert.equal(
    await prisma.employee.count({ where: { userId: candidate.id } }),
    1,
  );
  await expectStatus(root + "accounts/find", admin.cookie, 404, lookup);
  console.log(
    "PASS: admin Google account lookup and atomic enrollment; role and restaurant escalation rejected",
  );
  // A new backend process reads the same friendship; the parent test checks chat too.
  console.log(
    "PASS: employee profiles, friendship lifecycle, role/origin/restaurant isolation and concurrent reverse requests",
  );
};
