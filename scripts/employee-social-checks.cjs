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
  // A new backend process reads the same friendship; the parent test checks chat too.
  console.log(
    "PASS: employee profiles, friendship lifecycle, role/origin/restaurant isolation and concurrent reverse requests",
  );
};
