const assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const { createHash, randomBytes } = require("node:crypto");
module.exports = async function ({
  prisma,
  api,
  expectStatus,
  admin,
  foreign,
  customer,
  waiter,
  kitchen,
  base,
  ca,
}) {
  const {
    ChatCryptoService,
  } = require("../apps/backend/dist/chat/chat-crypto.service");
  const crypto = new ChatCryptoService();
  await prisma.chatMessage.create({
    data: {
      senderId: foreign.id,
      receiverId: foreign.id,
      message: crypto.encrypt("Foreign activity fixture"),
    },
  });
  await prisma.chatMessage.create({
    data: {
      senderId: foreign.id,
      receiverId: admin.id,
      message: crypto.encrypt("Cross restaurant fixture"),
    },
  });
  const restaurantId = admin.employee.restaurantId;
  const routes = [
    "summary",
    "signups-over-time",
    "chat-activity-over-time",
    "users-by-role",
    "top-active-users",
    "insights",
    "export/csv?report=summary",
    "export/pdf?report=summary",
  ];
  // JSON-only helper is used for JSON endpoints; exports tested via native HTTPS below.
  for (const route of routes.slice(0, 6)) {
    for (const [cookie, status] of [
      [undefined, 401],
      [customer.cookie, 403],
      [waiter.cookie, 403],
      [kitchen.cookie, 403],
    ])
      await expectStatus("user-activity/" + route, cookie, status);
    await expectStatus(
      "user-activity/" +
        route +
        "?restaurantId=" +
        foreign.employee.restaurantId,
      admin.cookie,
      403,
    );
  }
  async function download(route, cookie) {
    const https = require("node:https");
    return new Promise((resolve, reject) => {
      https
        .get(
          base + "/api/" + route,
          {
            ca,
            rejectUnauthorized: true,
            headers: { ...(cookie ? { Cookie: cookie } : {}), Origin: base },
          },
          (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () =>
              resolve({
                status: res.statusCode,
                headers: res.headers,
                body: Buffer.concat(chunks),
              }),
            );
          },
        )
        .on("error", reject);
    });
  }
  for (const format of ["csv", "pdf"]) {
    const route = "user-activity/export/" + format + "?report=summary";
    assert.equal((await download(route)).status, 401);
    assert.equal((await download(route, waiter.cookie)).status, 403);
    assert.equal(
      (
        await download(
          route + "&restaurantId=" + foreign.employee.restaurantId,
          admin.cookie,
        )
      ).status,
      403,
    );
    const result = await download(route, admin.cookie);
    assert.equal(result.status, 200);
    assert.ok(
      result.headers["content-type"].includes(
        format === "csv" ? "text/csv" : "application/pdf",
      ),
    );
    if (format === "pdf")
      assert.equal(result.body.subarray(0, 4).toString(), "%PDF");
  }
  const summary = (
    await expectStatus("user-activity/summary", admin.cookie, 200)
  ).body;
  const from = new Date(summary.range.from),
    end = new Date(new Date(summary.range.to).getTime() + 1);
  const users = await prisma.user.count({
    where: { createdAt: { lt: end }, employee: { is: { restaurantId } } },
  });
  assert.equal(summary.totalUsers, users);
  const chats = await prisma.chatMessage.count({
    where: {
      sentAt: { gte: from, lt: end },
      sender: { employee: { is: { restaurantId } } },
      receiver: { employee: { is: { restaurantId } } },
    },
  });
  assert.equal(summary.chatMessages, chats);
  const roles = (
    await expectStatus("user-activity/users-by-role", admin.cookie, 200)
  ).body;
  assert.equal(
    roles.reduce((sum, row) => sum + row.users, 0),
    users,
  );
  const top = (
    await expectStatus("user-activity/top-active-users", admin.cookie, 200)
  ).body;
  for (const row of top)
    assert.ok(
      await prisma.employee.findFirst({
        where: { userId: row.userId, restaurantId },
      }),
    );
  for (const suffix of ["", "?metric=orders"])
    await expectStatus(
      "user-activity/top-active-users" + suffix,
      admin.cookie,
      200,
    );
  await expectStatus("managed-users/" + admin.id, admin.cookie, 400, {
    method: "PATCH",
    body: { firstName: "X", lastName: "Y", positionId: null },
  });
  await expectStatus("employee-social/accounts/enroll", admin.cookie, 400, {
    method: "POST",
    body: {
      email: "test@example.com",
      firstName: "X",
      lastName: "Y",
      positionId: 2147483648,
      role: "staff",
    },
  });
  const token = randomBytes(32).toString("hex");
  await prisma.authSession.create({
    data: {
      userId: admin.id,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const cookie = "picasso_session=" + token;
  const sockets = [];
  const wait = (socket, event) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Socket event timeout: " + event)),
        10000,
      );
      socket.once(event, (...args) => {
        clearTimeout(timer);
        resolve(args);
      });
    });
  async function connect(cookie, origin = base, rejected = false) {
    const socket = io(base + "/analytics", {
      autoConnect: false,
      reconnection: false,
      transports: ["websocket"],
      ca,
      rejectUnauthorized: true,
      extraHeaders: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
    });
    sockets.push(socket);
    const pending = wait(socket, rejected ? "connect_error" : "connect");
    socket.connect();
    await pending;
    if (rejected) socket.disconnect();
    return socket;
  }
  const ack = (socket, event, body) =>
    new Promise((resolve, reject) =>
      socket
        .timeout(5000)
        .emit(event, body, (error, result) =>
          error ? reject(error) : resolve(result),
        ),
    );
  try {
    await connect(undefined, base, true);
    await connect(customer.cookie, base, true);
    await connect(waiter.cookie, base, true);
    await connect(cookie, "https://foreign.example", true);
    const socket = await connect(cookie);
    const denied = await ack(socket, "subscribe", {
      restaurantId: foreign.employee.restaurantId,
    });
    assert.equal(denied.status, "error");
    const allowed = await ack(socket, "subscribe", {});
    assert.equal(allowed.status, "subscribed");
    const orders = await prisma.order.count({
      where: {
        restaurantId,
        status: { not: "cancelled" },
        orderDate: {
          gte: new Date(allowed.snapshot.summary.range.from),
          lte: new Date(allowed.snapshot.summary.range.to),
        },
      },
    });
    assert.equal(allowed.snapshot.summary.totalOrders, orders);
    await expectStatus("auth/logout", cookie, 204, { method: "POST" });
    const disconnected = wait(socket, "disconnect");
    await ack(socket, "refresh", {}).catch(() => {});
    await disconnected;
    // Live push must also revoke an idle socket without waiting for another client action.
    const secondToken = randomBytes(32).toString("hex");
    await prisma.authSession.create({
      data: {
        userId: admin.id,
        tokenHash: createHash("sha256").update(secondToken).digest("hex"),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    const secondCookie = "picasso_session=" + secondToken;
    const idle = await connect(secondCookie);
    assert.equal((await ack(idle, "subscribe", {})).status, "subscribed");
    let leaked = 0;
    idle.on("analytics:update", () => leaked++);
    await expectStatus("auth/logout", secondCookie, 204, { method: "POST" });
    const idleDisconnected = wait(idle, "disconnect");
    // Changing the aggregate triggers a push to the revoked recipient.
    const order = await prisma.order.findFirst({
      where: { restaurantId, status: { not: "cancelled" } },
    });
    const old = order.total;
    await prisma.order.update({
      where: { id: order.id },
      data: { total: Number(old) + 1 },
    });
    await idleDisconnected;
    assert.equal(leaked, 0);
    await prisma.order.update({
      where: { id: order.id },
      data: { total: old },
    });
  } finally {
    for (const socket of sockets) socket.disconnect();
  }
  console.log(
    "PASS: scoped activity reports, strict account validation and authenticated analytics sockets, including passive logout revocation",
  );
};
