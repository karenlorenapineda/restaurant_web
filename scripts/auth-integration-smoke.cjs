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
const { createHash, scryptSync } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const url = new URL(process.env.DATABASE_URL || "http://invalid");
assert.equal(
  url.pathname,
  "/picasso_auth_integration",
  "Use a fresh disposable auth test database",
);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname),
  "Test database must be local",
);
// Isolated disposable-database test key; never a server default.
process.env.CHAT_ENCRYPTION_KEY ??= "0123456789abcdef0123456789abcdef";
const prisma = new PrismaClient();
const backendPort = 3002,
  httpsPort = 18445;
const base = `https://localhost:${httpsPort}`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "picasso-auth-smoke-"));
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
      base + "/api/auth/" + route,
      {
        method,
        agent,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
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
const hashOf = (cookie) =>
  createHash("sha256").update(cookie.split("=")[1]).digest("hex");
const localPassword = "A long test password 2026!";
async function main() {
  await portFree(backendPort);
  await portFree(httpsPort);
  const tables =
    await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  assert.equal(
    tables.length,
    0,
    "Use a fresh database, not a previous auth or application database",
  );
  // Apply the old migrations first, populate a known account, then verify an additive upgrade.
  const prismaDir = path.join(temp, "prisma");
  fs.mkdirSync(path.join(prismaDir, "migrations"), { recursive: true });
  fs.copyFileSync(
    "apps/backend/prisma/schema.prisma",
    path.join(prismaDir, "schema.prisma"),
  );
  for (const entry of fs.readdirSync("apps/backend/prisma/migrations", {
    withFileTypes: true,
  })) {
    if (
      entry.isDirectory() &&
      entry.name >= "20261105120000_add_persistent_auth_sessions"
    )
      continue;
    fs.cpSync(
      path.join("apps/backend/prisma/migrations", entry.name),
      path.join(prismaDir, "migrations", entry.name),
      { recursive: true },
    );
  }
  const migrate = (schema) =>
    execFileSync(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "migrate",
        "deploy",
        "--schema",
        schema,
      ],
      { env: process.env, stdio: ["ignore", "pipe", "pipe"] },
    );
  migrate(path.join(prismaDir, "schema.prisma"));
  const legacyHash = `scrypt$${Buffer.alloc(16, 1).toString("base64url")}$${scryptSync(localPassword, Buffer.alloc(16, 1), 64).toString("base64url")}`;
  const [role] =
    await prisma.$queryRaw`INSERT INTO user_roles (role_name) VALUES ('Administrador') RETURNING role_id`;
  const [language] =
    await prisma.$queryRaw`INSERT INTO languages (language_code,language_name) VALUES ('es','Español') RETURNING language_id`;
  const [legacy] =
    await prisma.$queryRaw`INSERT INTO users (email,password_hash,role_id,language_id) VALUES ('Existing@integration.local',${legacyHash},${role.role_id},${language.language_id}) RETURNING user_id`;
  migrate("apps/backend/prisma/schema.prisma");
  const survivor = await prisma.user.findUniqueOrThrow({
    where: { id: legacy.user_id },
  });
  assert.equal(survivor.passwordHash, legacyHash);
  assert.equal(survivor.email, "Existing@integration.local");
  assert.equal(survivor.roleId, role.role_id);
  console.log(
    "PASS: additive migration preserves the existing user, password hash and staff role",
  );
  // Real TLS terminator for this test; the application still uses its normal HTTP backend behind it.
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
  await new Promise((resolve) => proxy.listen(httpsPort, "127.0.0.1", resolve));
  await startBackend();
  assert.equal((await api("me")).status, 401);
  const invalid = await api("register", {
    method: "POST",
    body: { email: "bad", password: "short" },
  });
  assert.equal(invalid.status, 400);
  const injection = await api("register", {
    method: "POST",
    body: {
      email: "injected@integration.local",
      password: localPassword,
      roleId: role.role_id,
    },
  });
  assert.equal(injection.status, 400);
  assert.equal(
    await prisma.user.count({ where: { email: "injected@integration.local" } }),
    0,
  );
  const registered = await api("register", {
    method: "POST",
    body: { email: "  Public@integration.local ", password: localPassword },
  });
  assert.equal(registered.status, 201);
  assert.deepEqual(Object.keys(registered.body).sort(), ["email", "id"]);
  assert.equal(registered.body.email, "public@integration.local");
  assert.equal(typeof registered.body.id, "string");
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: Number(registered.body.id) },
    include: { role: true, language: true, employee: true },
  });
  assert.equal(user.role.systemKey, "public_customer");
  assert.equal(user.language.code, "es");
  assert.equal(user.employee, null);
  assert.notEqual(user.roleId, role.role_id);
  assert.notEqual(user.passwordHash, localPassword);
  assert.match(user.passwordHash, /^scrypt\$/);
  const cookie = cookieOf(registered);
  const stored = await prisma.authSession.findUniqueOrThrow({
    where: { tokenHash: hashOf(cookie) },
  });
  assert.notEqual(stored.tokenHash, cookie.split("=")[1]);
  assert.equal(stored.userId, user.id);
  assert.ok(stored.expiresAt.getTime() - Date.now() > 6.9 * 86400000);
  assert.equal((await api("me", { cookie })).body.id, String(user.id));
  const browserSession = await api("session", { cookie });
  assert.deepEqual(browserSession.body, {
    id: String(user.id),
    email: user.email,
    staff: null,
  });
  assert.equal(browserSession.headers["cache-control"], "no-store");

  const duplicate = await api("register", {
    method: "POST",
    body: { email: "PUBLIC@integration.local", password: localPassword },
  });
  assert.equal(duplicate.status, 409);
  const racing = await Promise.all(
    [1, 2].map(() =>
      api("register", {
        method: "POST",
        body: { email: "race@integration.local", password: localPassword },
      }),
    ),
  );
  assert.deepEqual(racing.map((r) => r.status).sort(), [201, 409]);
  assert.equal(
    await prisma.user.count({ where: { email: "race@integration.local" } }),
    1,
  );
  const raceUser = await prisma.user.findUniqueOrThrow({
    where: { email: "race@integration.local" },
  });
  assert.notEqual(raceUser.passwordHash, user.passwordHash);
  const wrong = await api("login", {
    method: "POST",
    body: { email: user.email, password: "Wrong test password 2026!" },
  });
  const unknown = await api("login", {
    method: "POST",
    body: { email: "unknown@integration.local", password: localPassword },
  });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
  assert.equal(wrong.headers["set-cookie"], undefined);
  const legacyLogin = await api("login", {
    method: "POST",
    body: { email: "existing@integration.local", password: localPassword },
  });
  assert.equal(legacyLogin.status, 200);
  const restaurant = await prisma.restaurant.create({
    data: { name: "Auth fixture", address: "Test" },
  });
  const position = await prisma.employeePosition.create({
    data: { name: "Auth fixture" },
  });
  const employee = await prisma.employee.create({
    data: {
      userId: legacy.user_id,
      firstName: "Ana",
      lastName: "Staff",
      restaurantId: restaurant.id,
      positionId: position.id,
    },
  });
  const legacyCookie = cookieOf(legacyLogin);
  const staffContext = await api("session", { cookie: legacyCookie });
  assert.deepEqual(staffContext.body.staff, {
    employeeId: employee.id,
    restaurantId: restaurant.id,
    role: "admin",
    roleLabel: "Administrador",
    name: "Ana Staff",
  });
  assert.equal(
    (await api(`session?userId=${legacy.user_id}`, { cookie })).body.id,
    String(user.id),
  );
  await prisma.employee.update({
    where: { id: employee.id },
    data: { isActive: false },
  });
  assert.equal(
    (await api("session", { cookie: legacyCookie })).body.staff,
    null,
  );
  await prisma.employee.update({
    where: { id: employee.id },
    data: { isActive: true },
  });

  const login = await api("login", {
    method: "POST",
    body: { email: user.email, password: localPassword },
  });
  assert.equal(login.status, 200);
  const loggedInCookie = cookieOf(login);
  assert.notEqual(cookie, loggedInCookie);
  assert.equal(
    (
      await api("login", {
        method: "POST",
        body: { email: user.email, password: localPassword },
        headers: { Origin: "https://evil.test" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await api("logout", {
        method: "POST",
        cookie,
        headers: { "Sec-Fetch-Site": "cross-site" },
      })
    ).status,
    403,
  );
  assert.equal((await api("me", { cookie })).status, 200);
  console.log(
    "PASS: HTTPS register/login/me; safe defaults; generic errors; concurrent duplicates; salted hashes; cookie flags; cross-site rejection",
  );
  await stopBackend();
  await startBackend();
  assert.equal((await api("me", { cookie: loggedInCookie })).status, 200);
  const logout = await api("logout", {
    method: "POST",
    cookie: loggedInCookie,
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers["set-cookie"][0], /Expires=Thu, 01 Jan 1970/);
  assert.equal(
    await prisma.authSession.count({
      where: { tokenHash: hashOf(loggedInCookie) },
    }),
    0,
  );
  assert.equal((await api("me", { cookie: loggedInCookie })).status, 401);
  assert.equal(
    (await api("logout", { method: "POST", cookie: loggedInCookie })).status,
    204,
  );
  assert.equal((await api("logout", { method: "POST" })).status, 204);
  await prisma.authSession.update({
    where: { tokenHash: hashOf(cookie) },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal((await api("me", { cookie })).status, 401);
  assert.equal(
    await prisma.authSession.count({ where: { tokenHash: hashOf(cookie) } }),
    0,
  );
  const disabledLogin = await api("login", {
    method: "POST",
    body: { email: user.email, password: localPassword },
  });
  const disabledCookie = cookieOf(disabledLogin);
  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: false },
  });
  assert.equal(
    (
      await api("login", {
        method: "POST",
        body: { email: user.email, password: localPassword },
      })
    ).status,
    401,
  );
  assert.equal((await api("me", { cookie: disabledCookie })).status, 401);
  assert.equal(
    await prisma.authSession.count({
      where: { tokenHash: hashOf(disabledCookie) },
    }),
    0,
  );
  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: true },
  });
  assert.equal((await api("me", { cookie: disabledCookie })).status, 401);
  console.log(
    "PASS: restart persistence, logout revocation, expiry cleanup and inactive-account rejection",
  );
  // Repository support for OAuth is tested without contacting Google or enabling its routes.
  const {
    PrismaAuthUserRepository,
  } = require("../apps/backend/dist/auth/users/prisma-auth-user.repository.js");
  const repository = new PrismaAuthUserRepository(prisma);
  const oauth = await repository.createOAuthUser({
    provider: "google",
    subject: "test-subject",
    email: "oauth@integration.local",
  });
  assert.equal(
    (await repository.findByOAuthIdentity("google", "test-subject")).id,
    oauth.id,
  );
  assert.equal(
    (
      await api("login", {
        method: "POST",
        body: { email: oauth.email, password: localPassword },
      })
    ).status,
    401,
  );
  await assert.rejects(
    () =>
      repository.createOAuthUser({
        provider: "google",
        subject: "test-subject",
        email: "other-oauth@integration.local",
      }),
    (error) => error.status === 409,
  );
  const lastLogin = await api("login", {
    method: "POST",
    body: { email: user.email, password: localPassword },
  });
  const lastCookie = cookieOf(lastLogin);
  await prisma.user.delete({ where: { id: user.id } });
  assert.equal(
    await prisma.authSession.count({ where: { userId: user.id } }),
    0,
  );
  assert.equal((await api("me", { cookie: lastCookie })).status, 401);
  console.log(
    "PASS: OAuth repository identity uniqueness, no password login for OAuth-only accounts, user deletion cascades sessions",
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopBackend();
    agent?.destroy();
    if (proxy) await new Promise((resolve) => proxy.close(resolve));
    await prisma.$disconnect();
    // Only remove this process's private temporary directory, not any project data.
    fs.rmSync(temp, { recursive: true, force: true });
  });
