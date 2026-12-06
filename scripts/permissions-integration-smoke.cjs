// Only run on a NEW disposable database with no public tables. Never uses the normal .env URL.
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { once } = require("node:events");
const { createServer } = require("node:net");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const https = require("node:https");
const http = require("node:http");
const { createHash } = require("node:crypto");
const { io } = require("socket.io-client");
const net = require("node:net");
const { PrismaClient } = require("@prisma/client");
const url = new URL(process.env.DATABASE_URL || "http://invalid");
assert.equal(
  url.pathname,
  "/picasso_permissions_integration",
  "Use a fresh disposable auth test database",
);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname),
  "Test database must be local",
);
// Isolated disposable-database test key; never a server default.
process.env.CHAT_ENCRYPTION_KEY ??= "0123456789abcdef0123456789abcdef";
delete process.env.ONLINE_ORDER_RESTAURANT_ID;
const prisma = new PrismaClient();
const backendPort = 3003,
  httpsPort = 18447;
const base = `https://localhost:${httpsPort}`;
const temp = fs.mkdtempSync(
  path.join(os.tmpdir(), "picasso-permissions-smoke-"),
);
let backend, proxy, agent;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function portFree(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  await new Promise((resolve) => server.close(resolve));
}
async function stopBackend() {
  if (!backend || backend.exitCode !== null || backend.signalCode !== null)
    return;
  const exit = once(backend, "exit");
  backend.kill("SIGTERM");
  let timer;
  try {
    await Promise.race([
      exit,
      new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          backend.kill("SIGKILL");
          reject(new Error("Backend did not stop"));
        }, 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
async function startBackend() {
  backend = spawn(process.execPath, ["apps/backend/dist/main.js"], {
    env: { ...process.env, PORT: String(backendPort) },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let errors = "";
  backend.stderr.on("data", (chunk) => (errors += chunk));
  for (let i = 0; i < 80; i++) {
    try {
      if (
        (
          await fetch(`http://127.0.0.1:${backendPort}/api/health`, {
            signal: AbortSignal.timeout(1000),
          })
        ).ok
      )
        return;
    } catch {}
    if (backend.exitCode !== null) break;
    await sleep(100);
  }
  throw new Error(`Backend did not start: ${errors}`);
}
async function api(route, { method = "GET", body, cookie, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const request = https.request(
      base + "/api/" + route,
      {
        method,
        agent,
        headers: {
          ...(body
            ? {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(JSON.stringify(body)),
              }
            : {}),
          ...(cookie ? { Cookie: cookie } : {}),
          Origin: base,
          ...headers,
        },
      },
      (response) => {
        let text = "";
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode,
            body: text ? JSON.parse(text) : null,
            headers: response.headers,
          }),
        );
      },
    );
    request.on("error", reject);
    request.setTimeout(10000, () =>
      request.destroy(new Error("Auth request timed out")),
    );
    request.end(body ? JSON.stringify(body) : undefined);
  });
}
function cookieOf(response) {
  const value = response.headers["set-cookie"]?.find((row) =>
    row.startsWith("picasso_session="),
  );
  assert.ok(value, "Session cookie missing");
  assert.match(value, /HttpOnly/i);
  assert.match(value, /Secure/i);
  assert.match(value, /SameSite=Lax/i);
  assert.match(value, /Path=\//i);
  assert.doesNotMatch(value, /Domain=/i);
  return value.split(";")[0];
}
const localPassword = "A long test password 2026!";

const clients = new Set(),
  tunnels = new Set();
function event(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, receive);
      reject(new Error("Timed out: " + name));
    }, 5000);
    function receive(...args) {
      clearTimeout(timer);
      resolve(args);
    }
    socket.once(name, receive);
  });
}
async function connect(cookie, origin = base, rejected = false) {
  const socket = io(base, {
    autoConnect: false,
    reconnection: false,
    transports: ["websocket"],
    ca: fs.readFileSync(path.join(temp, "cert.pem")),
    rejectUnauthorized: true,
    extraHeaders: { ...(cookie ? { Cookie: cookie } : {}), Origin: origin },
  });
  clients.add(socket);
  const result = event(socket, rejected ? "connect_error" : "connect");
  socket.connect();
  await result;
  if (rejected) {
    assert.equal(socket.connected, false);
    socket.disconnect();
  }
  return socket;
}
function ack(socket, name, body) {
  return new Promise((resolve, reject) =>
    socket
      .timeout(5000)
      .emit(name, body, (error, result) =>
        error ? reject(error) : resolve(result),
      ),
  );
}
async function expectStatus(route, cookie, status, options = {}) {
  const result = await api(route, { cookie, ...options });
  assert.equal(
    result.status,
    status,
    (options.method ?? "GET") +
      " " +
      route +
      ": " +
      JSON.stringify(result.body),
  );
  return result;
}
async function main() {
  await portFree(backendPort);
  await portFree(httpsPort);
  const tables =
    await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  assert.equal(tables.length, 0, "Use a NEW empty disposable database");
  execFileSync(
    process.execPath,
    [
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--schema",
      "apps/backend/prisma/schema.prisma",
    ],
    { env: process.env, stdio: "pipe" },
  );
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-nodes",
      "-newkey",
      "rsa:2048",
      "-days",
      "1",
      "-keyout",
      path.join(temp, "key.pem"),
      "-out",
      path.join(temp, "cert.pem"),
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost",
    ],
    { stdio: "ignore" },
  );
  fs.chmodSync(path.join(temp, "key.pem"), 0o600);
  const cert = fs.readFileSync(path.join(temp, "cert.pem"));
  agent = new https.Agent({ ca: cert });
  proxy = https.createServer(
    { key: fs.readFileSync(path.join(temp, "key.pem")), cert },
    (req, res) => {
      const upstream = http.request(
        {
          hostname: "127.0.0.1",
          port: backendPort,
          path: req.url,
          method: req.method,
          headers: req.headers,
        },
        (answer) => {
          res.writeHead(answer.statusCode, answer.headers);
          answer.pipe(res);
        },
      );
      upstream.on("error", () => {
        res.writeHead(502);
        res.end();
      });
      req.pipe(upstream);
    },
  );
  // Transparent HTTP Upgrade tunnel: Socket.IO is tested over verified TLS too.
  proxy.on("upgrade", (req, client, head) => {
    const upstream = net.connect(backendPort, "127.0.0.1", () => {
      upstream.write(
        `GET ${req.url} HTTP/1.1\r\n` +
          Object.entries(req.headers)
            .map(([key, value]) => `${key}: ${value}`)
            .join("\r\n") +
          "\r\n\r\n",
      );
      if (head.length) upstream.write(head);
      client.pipe(upstream).pipe(client);
    });
    tunnels.add(upstream);
    tunnels.add(client);
    upstream.on("error", () => client.destroy());
    client.on("error", () => upstream.destroy());
    client.on("close", () => {
      upstream.destroy();
      tunnels.delete(client);
      tunnels.delete(upstream);
    });
  });
  await new Promise((resolve) => proxy.listen(httpsPort, "127.0.0.1", resolve));
  await startBackend();
  const password = localPassword;
  async function account(name, role, restaurant) {
    const result = await expectStatus("auth/register", undefined, 201, {
      method: "POST",
      body: { email: name + "@permissions.test", password },
    });
    const id = Number(result.body.id),
      cookie = cookieOf(result);
    if (role)
      await prisma.user.update({ where: { id }, data: { roleId: role.id } });
    let employee;
    if (restaurant)
      employee = await prisma.employee.create({
        data: {
          userId: id,
          restaurantId: restaurant.id,
          positionId: position.id,
          firstName: name,
          lastName: "Test",
          phone: "private-phone",
        },
      });
    return { id, cookie, employee };
  }
  const adminRole = await prisma.userRole.create({
    data: { name: "Administrador", systemKey: "admin" },
  });
  const waiterRole = await prisma.userRole.create({
    data: { name: "Sala", systemKey: "staff" },
  });
  const kitchenRole = await prisma.userRole.create({
    data: { name: "Cocinero", systemKey: "kitchen" },
  });
  const unknownRole = await prisma.userRole.create({
    data: { name: "Gerente" },
  });
  assert.notEqual(
    adminRole.id,
    1,
    "Administrator must not be inferred from numeric role ID",
  );
  const a = await prisma.restaurant.create({
      data: { name: "A", address: "A" },
    }),
    b = await prisma.restaurant.create({ data: { name: "B", address: "B" } });
  const position = await prisma.employeePosition.create({
    data: { name: "Test position" },
  });
  const admin = await account("admin-a", adminRole, a),
    waiter = await account("waiter-a", waiterRole, a),
    kitchen = await account("kitchen-a", kitchenRole, a),
    foreign = await account("admin-b", adminRole, b),
    unknown = await account("unknown-a", unknownRole, a),
    customer = await account("customer");
  const unit = await prisma.unitOfMeasure.create({
    data: { abbreviation: "ud", name: "Unidad", type: "count" },
  });
  const ingredient = await prisma.ingredient.create({
    data: { name: "Stock", unitId: unit.id, unitCost: 1, currentStock: 100 },
  });
  const category = await prisma.menuCategory.create({
    data: { name: "Public menu" },
  });
  const dish = await prisma.menuItem.create({
    data: {
      name: "Dish",
      price: 7,
      categoryId: category.id,
      internalRecipe: "PRIVATE RECIPE",
      recipes: {
        create: { ingredientId: ingredient.id, quantity: 1, unitId: unit.id },
      },
    },
  });
  const publicMenu = await expectStatus("menu", undefined, 200);
  assert.ok(!JSON.stringify(publicMenu.body).includes("PRIVATE RECIPE"));
  await expectStatus("menu/featured", undefined, 200);
  await expectStatus("categories", undefined, 200);
  await expectStatus("health", undefined, 200);
  const privateReads = [
    "menu/management",
    "inventory",
    "supplies",
    "units",
    "recipes",
    "employees",
    "employees/positions",
    "orders",
    "tables",
    "restaurant",
    "chat/conversation/" + waiter.id + "/" + kitchen.id,
    "analytics/summary",
    "employee-social/directory",
    "employee-social/friends",
    "employee-social/profiles/" + kitchen.id,
  ];
  for (const route of privateReads) {
    await expectStatus(route, undefined, 401);
    await expectStatus(route, customer.cookie, 403);
    await expectStatus(route, unknown.cookie, 403);
  }
  for (const route of privateReads.filter(
    (route) => !route.startsWith("analytics/"),
  )) {
    const response = await expectStatus(route, waiter.cookie, 200);
    assert.equal(response.headers["cache-control"], "no-store");
  }
  console.log(
    "PASS: public menu remains public; anonymous, customer and unknown roles cannot access internal data",
  );
  const writes = [
    ["POST", "menu"],
    ["PATCH", "menu/" + dish.id],
    ["DELETE", "menu/" + dish.id],
    ["POST", "supplies"],
    ["PATCH", "supplies/" + ingredient.id],
    ["DELETE", "supplies/" + ingredient.id],
    ["POST", "inventory"],
    ["PATCH", "inventory/1"],
    ["DELETE", "inventory/1"],
    ["POST", "recipes"],
    ["PATCH", "recipes"],
    ["DELETE", "recipes"],
    ["POST", "employees"],
    ["PATCH", "employees/" + admin.employee.id],
    ["PATCH", "employees/" + admin.employee.id + "/activate"],
    ["PATCH", "employees/" + admin.employee.id + "/deactivate"],
  ];
  for (const [method, route] of writes) {
    await expectStatus(route, waiter.cookie, 403, { method, body: {} });
    await expectStatus(route, kitchen.cookie, 403, { method, body: {} });
  }
  await expectStatus("menu/" + dish.id, admin.cookie, 200, {
    method: "PATCH",
    body: { name: "Updated dish" },
  });
  await expectStatus("menu/" + dish.id, admin.cookie, 403, {
    method: "PATCH",
    body: { name: "Forbidden" },
    headers: { Origin: "https://foreign.example" },
  });
  assert.equal(
    (await prisma.menuItem.findUniqueOrThrow({ where: { id: dish.id } })).name,
    "Updated dish",
  );
  console.log(
    "PASS: catalog and employee writes require admin; protected mutations reject foreign origins",
  );
  const directory = (await expectStatus("employees", waiter.cookie, 200)).body;
  assert.ok(directory.every((row) => row.restaurantId === a.id));
  assert.ok(!JSON.stringify(directory).includes("private-phone"));
  assert.ok(directory.every((row) => !("email" in row) && !("phone" in row)));
  const managed = (await expectStatus("employees", admin.cookie, 200)).body;
  assert.ok(managed.every((row) => row.restaurantId === a.id));
  assert.ok(managed.some((row) => row.phone === "private-phone"));
  assert.ok(!JSON.stringify(managed).includes("passwordHash"));
  assert.deepEqual(
    (await expectStatus("restaurant", admin.cookie, 200)).body.map(
      (row) => row.id,
    ),
    [a.id],
  );
  for (const suffix of ["", "/activate", "/deactivate"])
    await expectStatus(
      "employees/" + foreign.employee.id + suffix,
      admin.cookie,
      404,
      { method: "PATCH", body: suffix ? {} : { firstName: "STOLEN" } },
    );
  await expectStatus("employees", admin.cookie, 403, {
    method: "POST",
    body: {
      userId: customer.id,
      firstName: "Cross",
      lastName: "Test",
      restaurantId: b.id,
      positionId: position.id,
    },
  });
  assert.equal(
    (
      await prisma.employee.findUniqueOrThrow({
        where: { id: foreign.employee.id },
      })
    ).firstName,
    "admin-b",
  );
  console.log(
    "PASS: employee and restaurant scoping; directory excludes private contacts; foreign writes are atomic 404",
  );
  const orderBody = {
    type: "takeaway",
    customerName: "Own customer",
    items: [{ itemId: dish.id, quantity: 1 }],
  };
  const order = (
    await expectStatus("orders", waiter.cookie, 201, {
      method: "POST",
      body: orderBody,
    })
  ).body;
  assert.equal(order.employeeId, waiter.employee.id);
  assert.equal(order.restaurantId, a.id);
  await expectStatus("orders", waiter.cookie, 400, {
    method: "POST",
    body: { ...orderBody, employeeId: foreign.employee.id, restaurantId: b.id },
  });
  await expectStatus("orders", kitchen.cookie, 403, {
    method: "POST",
    body: orderBody,
  });
  const otherOrder = await prisma.order.create({
    data: {
      type: "takeaway",
      restaurantId: b.id,
      employeeId: foreign.employee.id,
      customerName: "FOREIGN CUSTOMER",
      total: 999,
    },
  });
  const ownOrders = (
    await expectStatus("orders?restaurantId=" + b.id, waiter.cookie, 200)
  ).body;
  assert.ok(ownOrders.some((row) => row.id === order.id));
  assert.ok(ownOrders.every((row) => row.id !== otherOrder.id));
  await expectStatus("orders/" + otherOrder.id, admin.cookie, 404);
  await expectStatus("orders/" + otherOrder.id + "/status", admin.cookie, 404, {
    method: "PATCH",
    body: { status: "preparing" },
  });
  assert.equal(
    await prisma.orderStatusHistory.count({
      where: { orderId: otherOrder.id },
    }),
    0,
  );
  assert.equal(
    Number(
      (
        await prisma.ingredient.findUniqueOrThrow({
          where: { id: ingredient.id },
        })
      ).currentStock,
    ),
    100,
  );
  await expectStatus("orders/" + order.id + "/status", kitchen.cookie, 200, {
    method: "PATCH",
    body: { status: "preparing" },
  });
  assert.equal(
    Number(
      (
        await prisma.ingredient.findUniqueOrThrow({
          where: { id: ingredient.id },
        })
      ).currentStock,
    ),
    99,
  );
  await expectStatus(
    "analytics/summary?restaurantId=" + b.id,
    admin.cookie,
    403,
  );
  await expectStatus("analytics/summary", waiter.cookie, 403);
  const totals = (
    await expectStatus(
      `analytics/orders-by-status?from=${order.orderDate.slice(0, 10)}&to=${order.orderDate.slice(0, 10)}`,
      admin.cookie,
      200,
    )
  ).body;
  assert.equal(
    totals.reduce((sum, row) => sum + row.orders, 0),
    1,
  );
  console.log(
    "PASS: orders use the real employee; reads, status updates and report filters cannot cross restaurants",
  );
  await require("./employee-social-checks.cjs")({
    api,
    expectStatus,
    prisma,
    waiter,
    kitchen,
    admin,
    foreign,
    customer,
    unknown,
  });
  await require("./pr-security-checks.cjs")({
    prisma,
    api,
    expectStatus,
    admin,
    foreign,
    customer,
    waiter,
    kitchen,
    base,
    ca: fs.readFileSync(path.join(temp, "cert.pem")),
  });
  await require("./managed-users-checks.cjs")({
    prisma,
    api,
    expectStatus,
    admin,
    customer,
    waiter,
    kitchen,
    foreign,
  });
  const onlineBody = {
    type: "delivery",
    customerName: "Online guest",
    customerPhone: "600123456",
    customerAddress: "Calle de prueba 22",
    items: [{ itemId: dish.id, quantity: 1 }],
  };
  await expectStatus("orders/online", undefined, 503, {
    method: "POST",
    body: onlineBody,
  });
  await stopBackend();
  process.env.ONLINE_ORDER_RESTAURANT_ID = String(a.id);
  await startBackend();
  assert.deepEqual(
    (
      await expectStatus("employee-social/friends", waiter.cookie, 200)
    ).body.friends.map((row) => row.userId),
    [kitchen.id],
  );
  const persistedInbox = (
    await expectStatus("notifications", kitchen.cookie, 200)
  ).body;
  assert.ok(
    persistedInbox.items.some(
      (item) => item.actionType === "friendship.received" && item.isRead,
    ),
  );
  console.log(
    "PASS: friendships and notification read state persist after restarting the backend",
  );
  await expectStatus("chat/send", waiter.cookie, 201, {
    method: "POST",
    body: { receiverId: kitchen.id, message: "HTTP own sender" },
  });
  await expectStatus("chat/send", waiter.cookie, 400, {
    method: "POST",
    body: { senderId: admin.id, receiverId: kitchen.id, message: "Spoof" },
  });
  await expectStatus("chat/send", waiter.cookie, 404, {
    method: "POST",
    body: { receiverId: foreign.id, message: "Cross restaurant" },
  });
  await expectStatus(
    "chat/conversation/" + admin.id + "/" + kitchen.id,
    waiter.cookie,
    403,
  );
  await expectStatus(
    "chat/conversation/" + waiter.id + "/" + foreign.id,
    waiter.cookie,
    404,
  );
  const history = (
    await expectStatus(
      "chat/conversation/" + kitchen.id + "/" + waiter.id,
      waiter.cookie,
      200,
    )
  ).body;
  assert.equal(history[0].senderId, waiter.id);
  await connect(undefined, base, true);
  await connect(customer.cookie, base, true);
  await connect(waiter.cookie, "https://foreign.example", true);
  const sender = await connect(waiter.cookie),
    receiver = await connect(kitchen.cookie);
  await ack(sender, "join", { userId: waiter.id });
  await ack(receiver, "join", { userId: kitchen.id });
  const badJoin = event(sender, "exception");
  sender.emit("join", { userId: foreign.id });
  await badJoin;
  const before = await prisma.chatMessage.count();
  const foreignPeer = event(sender, "exception");
  sender.emit("sendMessage", {
    receiverId: foreign.id,
    message: "Forbidden peer WS",
  });
  const [foreignError] = await foreignPeer;
  assert.equal(foreignError.message, "Conversation unavailable");

  const spoof = event(sender, "exception");
  sender.emit("sendMessage", {
    senderId: admin.id,
    receiverId: kitchen.id,
    message: "Spoof WS",
  });
  await spoof;
  const invalid = event(sender, "exception");
  sender.emit("sendMessage", { receiverId: kitchen.id, message: "" });
  await invalid;
  assert.equal(await prisma.chatMessage.count(), before);
  const delivered = event(receiver, "newMessage");
  const sent = await ack(sender, "sendMessage", {
    receiverId: kitchen.id,
    message: "TLS websocket",
  });
  const [received] = await delivered;
  assert.equal(received.id, sent.id);
  assert.equal(received.senderId, waiter.id);
  const saved = await prisma.chatMessage.findUniqueOrThrow({
    where: { id: received.id },
  });
  assert.notEqual(saved.message, received.message);
  console.log(
    "PASS: real TLS WebSocket handshake, own room, forged sender rejection, strict validation and private encrypted delivery",
  );
  let leaked = 0;
  receiver.on("newMessage", () => leaked++);
  await expectStatus("auth/logout", kitchen.cookie, 204, { method: "POST" });
  const disconnected = event(receiver, "disconnect");
  await ack(sender, "sendMessage", {
    receiverId: kitchen.id,
    message: "After receiver logout",
  });
  await disconnected;
  assert.equal(leaked, 0);
  // Chat sends and restaurant writes produce notices without copying message content.
  const notices = await prisma.notification.findMany({
    where: { userId: kitchen.id, actionType: "message.created" },
  });
  assert.ok(notices.length >= 2);
  assert.ok(notices.every((row) => row.message === "message.created"));
  const employeePath = "employees/" + kitchen.employee.id;
  await expectStatus(employeePath, admin.cookie, 200, {
    method: "PATCH",
    body: { phone: "12345" },
  });
  await expectStatus(employeePath + "/deactivate", admin.cookie, 200, {
    method: "PATCH",
  });
  await expectStatus(employeePath + "/activate", admin.cookie, 200, {
    method: "PATCH",
  });
  const accountEvents = await prisma.notification.findMany({
    where: { userId: admin.id },
    select: { actionType: true },
  });
  for (const event of [
    "employee.created",
    "employee.updated",
    "employee.deleted",
  ])
    assert.ok(
      accountEvents.some((row) => row.actionType === event),
      event,
    );
  const validCheckout = { method: "POST", body: onlineBody };
  const lastNotice = await prisma.notification.findFirstOrThrow({
    orderBy: { id: "desc" },
  });
  const ordersBeforeOnline = await prisma.order.count();
  for (const body of [
    { ...onlineBody, restaurantId: b.id },
    { ...onlineBody, employeeId: admin.employee.id },
    { ...onlineBody, type: "dine_in" },
    { ...onlineBody, customerAddress: "   " },
    { ...onlineBody, customerPhone: "invalid" },
  ]) {
    await expectStatus("orders/online", undefined, 400, {
      method: "POST",
      body,
    });
  }
  await expectStatus("orders/online", undefined, 403, {
    ...validCheckout,
    headers: { Origin: "https://foreign.example" },
  });
  assert.equal(await prisma.order.count(), ordersBeforeOnline);
  assert.equal(
    await prisma.notification.count({ where: { id: { gt: lastNotice.id } } }),
    0,
  );

  const online = (
    await expectStatus("orders/online", undefined, 201, validCheckout)
  ).body;
  assert.deepEqual(Object.keys(online).sort(), [
    "id",
    "orderDate",
    "status",
    "total",
  ]);
  assert.equal(online.status, "queued");
  assert.equal(Number(online.total), 7);
  const onlineOrder = await prisma.order.findUniqueOrThrow({
    where: { id: online.id },
  });
  assert.equal(onlineOrder.restaurantId, a.id);
  assert.equal(onlineOrder.employeeId, null);
  const staffOrder = (
    await expectStatus("orders/" + online.id, admin.cookie, 200)
  ).body;
  assert.equal(staffOrder.customerPhone, onlineBody.customerPhone);
  assert.ok(staffOrder.tableOrLocation.includes(onlineBody.customerAddress));
  await expectStatus("orders/" + online.id, foreign.cookie, 404);
  await expectStatus("orders/" + online.id, customer.cookie, 403);

  const deliveryNotices = (
    await expectStatus("notifications", admin.cookie, 200)
  ).body.items;
  assert.ok(
    deliveryNotices.some(
      (item) => item.id > lastNotice.id && item.actionType === "order.created",
    ),
  );
  const observed = await prisma.notification.findMany({
    where: { id: { gt: lastNotice.id }, actionType: "order.created" },
    select: { userId: true },
  });
  const enrolledEmployee = await prisma.user.findUniqueOrThrow({
    where: { email: "new-google-staff@example.test" },
    select: { id: true },
  });
  assert.deepEqual(
    observed.map(({ userId }) => userId).sort((a, b) => a - b),
    [admin.id, waiter.id, kitchen.id, enrolledEmployee.id].sort((a, b) => a - b),
  );
  await expectStatus("orders/online", customer.cookie, 201, {
    method: "POST",
    body: { ...onlineBody, type: "takeaway", customerAddress: undefined },
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    await expectStatus("orders/online", undefined, 400, {
      method: "POST",
      body: { ...onlineBody, items: [] },
    });
  }
  await expectStatus("orders/online", undefined, 429, validCheckout);
  assert.equal(await prisma.order.count(), ordersBeforeOnline + 2);
  console.log(
    "PASS: online pickup and delivery, minimal receipt, staff notices, tenant isolation and checkout rate limit",
  );

  const token = waiter.cookie.split("=")[1];
  await prisma.authSession.updateMany({
    where: { tokenHash: createHash("sha256").update(token).digest("hex") },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  const expired = event(sender, "disconnect");
  sender.emit("sendMessage", {
    receiverId: kitchen.id,
    message: "Expired sender",
  });
  await expired;
  await expectStatus("orders", waiter.cookie, 401);
  await prisma.user.update({
    where: { id: admin.id },
    data: { roleId: kitchenRole.id },
  });
  await expectStatus("menu/" + dish.id, admin.cookie, 403, {
    method: "PATCH",
    body: { name: "Stale admin role" },
  });
  await prisma.employee.update({
    where: { id: foreign.employee.id },
    data: { isActive: false },
  });
  await expectStatus("orders", foreign.cookie, 403);
  await prisma.restaurant.update({
    where: { id: a.id },
    data: { isActive: false },
  });
  await expectStatus("orders", admin.cookie, 403);
  console.log(
    "PASS: logout prevents passive socket deliveries; expiry, live role changes and inactive employees/restaurants revoke access",
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const client of clients) client.disconnect();
    for (const tunnel of tunnels) tunnel.destroy();
    await stopBackend();
    agent?.destroy();
    if (proxy) await new Promise((resolve) => proxy.close(resolve));
    await prisma.$disconnect();
    fs.rmSync(temp, { recursive: true, force: true });
  });
