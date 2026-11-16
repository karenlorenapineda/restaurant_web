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
const { PrismaClient } = require("@prisma/client");
const url = new URL(process.env.DATABASE_URL || "http://invalid");
assert.equal(
  url.pathname,
  "/picasso_auth_rate_limit_integration",
  "Use a fresh disposable auth test database",
);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname),
  "Test database must be local",
);
// Isolated disposable-database test key; never a server default.
process.env.CHAT_ENCRYPTION_KEY ??= "0123456789abcdef0123456789abcdef";
const prisma = new PrismaClient();
const backendPort = 3004,
  httpsPort = 18448;
const base = `https://localhost:${httpsPort}`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "picasso-auth-rate-smoke-"));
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
    env: {
      ...process.env,
      PORT: String(backendPort),
      AUTH_TRUST_PROXY_HOPS: proxyTrust,
    },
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
async function api(
  route,
  { method = "GET", body, cookie, headers = {}, localAddress } = {},
) {
  return new Promise((resolve, reject) => {
    const request = https.request(
      base + "/api/auth/" + route,
      {
        method,
        agent,
        localAddress,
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
const localPassword = "A long test password 2026!";

let proxyTrust = "0";
require("reflect-metadata");
const {
  AuthRateLimitService,
  AuthQuotaExceeded,
  authLimitKey,
} = require("../apps/backend/dist/auth/rate-limit/auth-rate-limit.service.js");
const prismaSecond = new PrismaClient();
const limits = new AuthRateLimitService(prisma),
  secondLimits = new AuthRateLimitService(prismaSecond);
async function expectStatus(route, status, options = {}) {
  const result = await api(route, options);
  assert.equal(
    result.status,
    status,
    route + ": " + JSON.stringify(result.body),
  );
  return result;
}
async function clearCounters() {
  await prisma.authRateLimit.deleteMany();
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
          headers: {
            ...req.headers,
            "x-forwarded-for": req.socket.remoteAddress,
          },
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
  const email = "rate-user@integration.test",
    password = localPassword;
  const registered = await expectStatus("register", 201, {
    method: "POST",
    body: { email, password },
  });
  let cookie = cookieOf(registered);
  const wrong = { email, password: "Incorrect password 2026!" };
  await clearCounters();
  for (let i = 0; i < 5; i++)
    await expectStatus("login", 401, {
      method: "POST",
      body: wrong,
      headers: {
        "X-Forwarded-For": `198.51.100.${i}`,
        "X-Real-IP": `203.0.113.${i}`,
      },
    });
  const sessionsBefore = await prisma.authSession.count();
  const blocked = await expectStatus("login", 429, {
    method: "POST",
    body: { email, password },
  });
  assert.equal(blocked.headers["cache-control"], "no-store");
  assert.ok(
    Number(blocked.headers["retry-after"]) >= 1 &&
      Number(blocked.headers["retry-after"]) <= 900,
  );
  assert.deepEqual(blocked.body, {
    statusCode: 429,
    message: "Too many authentication attempts",
    retryAfter: Number(blocked.headers["retry-after"]),
  });
  assert.equal(blocked.headers["set-cookie"], undefined);
  assert.equal(await prisma.authSession.count(), sessionsBefore);
  const blockedPair = await prisma.authRateLimit.findUniqueOrThrow({
    where: { key: authLimitKey("login-pair", "127.0.0.1", email) },
  });
  await expectStatus("login", 429, { method: "POST", body: wrong });
  assert.deepEqual(
    (
      await prisma.authRateLimit.findUniqueOrThrow({
        where: { key: blockedPair.key },
      })
    ).resetAt,
    blockedPair.resetAt,
    "Denied retries must not extend the window",
  );
  await stopBackend();
  await startBackend();
  await expectStatus("login", 429, { method: "POST", body: wrong });
  console.log(
    "PASS: real HTTPS login failures, generic 429/Retry-After, no session on rejection, forwarded-header spoof resistance and restart persistence",
  );
  // Advance only the isolated fixture counters; production has no bypass or adjustable test clock.
  await prisma.authRateLimit.updateMany({
    data: { resetAt: new Date(Date.now() - 1000) },
  });
  cookie = cookieOf(
    await expectStatus("login", 200, {
      method: "POST",
      body: { email, password },
    }),
  );
  for (let i = 0; i < 6; i++)
    await expectStatus("login", 200, {
      method: "POST",
      body: { email, password },
    });
  assert.equal(
    (
      await prisma.authRateLimit.findUniqueOrThrow({
        where: { key: authLimitKey("login-pair", "127.0.0.1", email) },
      })
    ).attempts,
    0,
  );
  await clearCounters();
  for (let i = 0; i < 4; i++)
    await expectStatus("login", 401, { method: "POST", body: wrong });
  await expectStatus("login", 200, {
    method: "POST",
    body: { email, password },
  });
  assert.equal(
    (
      await prisma.authRateLimit.findUniqueOrThrow({
        where: { key: authLimitKey("login-pair", "127.0.0.1", email) },
      })
    ).attempts,
    4,
    "Success releases only its own attempt",
  );
  await expectStatus("login", 401, { method: "POST", body: wrong });
  await expectStatus("login", 429, { method: "POST", body: wrong });
  await clearCounters();
  for (let i = 0; i < 5; i++)
    await expectStatus("login", 401, {
      method: "POST",
      body: { email: "missing@integration.test", password: wrong.password },
    });
  const unknown = await expectStatus("login", 429, {
    method: "POST",
    body: { email: "missing@integration.test", password: wrong.password },
  });
  assert.equal(unknown.body.statusCode, blocked.body.statusCode);
  assert.equal(unknown.body.message, blocked.body.message);
  console.log(
    "PASS: recovery after window expiry, successful logins release only their reservation, unknown and existing accounts share the same response",
  );
  await clearCounters();
  const simultaneous = await Promise.allSettled(
    Array.from({ length: 20 }, (_, i) =>
      (i % 2 ? limits : secondLimits).reserve(
        "login",
        "192.0.2.100",
        "parallel@integration.test",
      ),
    ),
  );
  assert.equal(
    simultaneous.filter((row) => row.status === "fulfilled").length,
    5,
  );
  assert.ok(
    simultaneous
      .filter((row) => row.status === "rejected")
      .every((row) => row.reason instanceof AuthQuotaExceeded),
  );
  assert.equal(
    (
      await prisma.authRateLimit.findUniqueOrThrow({
        where: { key: authLimitKey("source", "192.0.2.100") },
      })
    ).attempts,
    20,
  );
  await clearCounters();
  const distributed = await Promise.allSettled(
    Array.from({ length: 40 }, (_, i) =>
      (i % 2 ? limits : secondLimits).reserve(
        "login",
        `198.51.100.${i}`,
        "distributed@integration.test",
      ),
    ),
  );
  assert.equal(
    distributed.filter((row) => row.status === "fulfilled").length,
    30,
  );
  assert.ok(
    distributed
      .filter((row) => row.status === "rejected")
      .every((row) => row.reason instanceof AuthQuotaExceeded),
  );
  const deniedPair = await prisma.authRateLimit.findMany({
    where: { attempts: 0 },
  });
  assert.equal(deniedPair.length, 0);
  assert.equal(
    await prisma.authRateLimit.count(),
    71,
    "Rejected global quotas must roll back their pair reservation",
  );
  console.log(
    "PASS: atomic quotas across two database clients, five concurrent pair attempts and thirty account attempts across different origins",
  );
  await clearCounters();
  const stale = await limits.reserve(
    "login",
    "203.0.113.1",
    "late@integration.test",
  );
  await prisma.authRateLimit.updateMany({
    data: { resetAt: new Date(Date.now() - 1000) },
  });
  const fresh = await limits.reserve(
    "login",
    "203.0.113.1",
    "late@integration.test",
  );
  await limits.releaseSuccessfulLogin(stale);
  for (const reservation of fresh)
    assert.equal(
      (
        await prisma.authRateLimit.findUniqueOrThrow({
          where: { key: reservation.key },
        })
      ).attempts,
      1,
    );
  await limits.releaseSuccessfulLogin(fresh);
  for (const reservation of fresh)
    assert.equal(
      (
        await prisma.authRateLimit.findUniqueOrThrow({
          where: { key: reservation.key },
        })
      ).attempts,
      0,
    );
  await prisma.authRateLimit.create({
    data: {
      key: authLimitKey("expired-fixture"),
      attempts: 5,
      resetAt: new Date(Date.now() - 25 * 3600000),
    },
  });
  await limits.cleanupExpired();
  assert.equal(
    await prisma.authRateLimit.count({
      where: { key: authLimitKey("expired-fixture") },
    }),
    0,
  );
  assert.equal(
    await prisma.authRateLimit.count({
      where: { key: { in: fresh.map((row) => row.key) } },
    }),
    2,
  );
  console.log(
    "PASS: late completions cannot release a new window; bounded cleanup removes old counters and retains live windows",
  );
  await clearCounters();
  for (let i = 0; i < 10; i++)
    await expectStatus("register", 409, {
      method: "POST",
      body: { email, password },
    });
  await expectStatus("register", 429, {
    method: "POST",
    body: { email: "new-after-quota@integration.test", password },
  });
  assert.equal(await prisma.user.count(), 1);
  await clearCounters();
  for (let i = 0; i < 60; i++)
    await expectStatus("login", 400, {
      method: "POST",
      body: { email: "invalid", password: "" },
    });
  await expectStatus("login", 429, {
    method: "POST",
    body: { email: "invalid", password: "" },
  });
  await expectStatus("me", 200, { cookie });
  await expectStatus("logout", 204, { method: "POST", cookie });
  console.log(
    "PASS: registration quota and source-wide malformed-request quota; current-session reads and logout remain available during throttling",
  );
  await clearCounters();
  // Store outage simulation is isolated and restored before stopping the test.
  await prisma.$executeRawUnsafe(
    "ALTER TABLE auth_rate_limits RENAME TO temporarily_unavailable_auth_limits",
  );
  try {
    const unavailable = await expectStatus("login", 503, {
      method: "POST",
      body: { email, password },
    });
    assert.equal(unavailable.headers["set-cookie"], undefined);
    assert.equal(
      unavailable.body.message,
      "Authentication temporarily unavailable",
    );
  } finally {
    await prisma.$executeRawUnsafe(
      "ALTER TABLE temporarily_unavailable_auth_limits RENAME TO auth_rate_limits",
    );
  }
  console.log(
    "PASS: shared-store failures stop authentication before any session is created",
  );
  await stopBackend();
  proxyTrust = "1";
  await startBackend();
  await clearCounters();
  for (let i = 0; i < 5; i++)
    await expectStatus("login", 401, {
      method: "POST",
      body: wrong,
      localAddress: "127.0.0.2",
      headers: { "X-Forwarded-For": `198.51.100.${i}` },
    });
  await expectStatus("login", 429, {
    method: "POST",
    body: wrong,
    localAddress: "127.0.0.2",
    headers: { "X-Forwarded-For": "different" },
  });
  await expectStatus("login", 200, {
    method: "POST",
    body: { email, password },
    localAddress: "127.0.0.3",
    headers: { "X-Forwarded-For": "forged" },
  });
  console.log(
    "PASS: one trusted private proxy separates real client origins while overwriting forged forwarding headers",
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
    await prismaSecond.$disconnect();
    fs.rmSync(temp, { recursive: true, force: true });
  });
