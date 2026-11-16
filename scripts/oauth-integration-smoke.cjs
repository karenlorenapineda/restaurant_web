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
const {
  createHash,
  generateKeyPairSync,
  sign,
  randomBytes,
} = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const url = new URL(process.env.DATABASE_URL || "http://invalid");
assert.equal(
  url.pathname,
  "/picasso_oauth_integration",
  "Use a fresh disposable auth test database",
);
assert.ok(
  ["localhost", "127.0.0.1"].includes(url.hostname),
  "Test database must be local",
);
// Isolated disposable-database test key; never a server default.
process.env.CHAT_ENCRYPTION_KEY ??= "0123456789abcdef0123456789abcdef";
const prisma = new PrismaClient();
const backendPort = 3005,
  httpsPort = 18452;
const base = `https://localhost:${httpsPort}`;
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "picasso-oauth-smoke-"));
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
  backend = spawn(
    process.execPath,
    [
      "-r",
      path.join(temp, "google-transport.cjs"),
      "apps/backend/dist/main.js",
    ],
    {
      env: {
        ...process.env,
        PORT: String(backendPort),
        NODE_EXTRA_CA_CERTS: path.join(temp, "cert.pem"),
        GOOGLE_OAUTH_CLIENT_ID: "test-google-client",
        GOOGLE_OAUTH_CLIENT_SECRET: "test-google-secret",
        GOOGLE_OAUTH_REDIRECT_URI: base + "/api/auth/google/callback",
      },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );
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
            body: text
              ? (() => {
                  try {
                    return JSON.parse(text);
                  } catch {
                    return text;
                  }
                })()
              : null,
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

const codes = new Map();
let tokenCalls = 0;
const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const otherKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = {
  ...keys.publicKey.export({ format: "jwk" }),
  kid: "test-key",
  alg: "RS256",
  use: "sig",
};
function jwt(claims, badSignature) {
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", kid: "test-key" }),
  ).toString("base64url");
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const input = header + "." + payload;
  return (
    input +
    "." +
    sign(
      "RSA-SHA256",
      Buffer.from(input),
      badSignature ? otherKeys.privateKey : keys.privateKey,
    ).toString("base64url")
  );
}
function issue(flow, claims = {}, badSignature = false) {
  const code = randomBytes(32).toString("base64url");
  codes.set(code, { flow, claims, badSignature });
  return code;
}
async function start() {
  // Each protocol scenario owns its isolated counters; a separate case below tests the start quota.
  await prisma.authRateLimit.deleteMany();
  const result = await api("google/start", { method: "POST", body: {} });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  const url = new URL(result.body.url),
    cookie = result.headers["set-cookie"].find((value) =>
      value.startsWith("__Host-picasso_oauth="),
    );
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\//);
  assert.doesNotMatch(cookie, /Domain=/);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  return {
    url,
    cookie: cookie.split(";")[0],
    state: url.searchParams.get("state"),
  };
}
async function callback(flow, code, cookie = flow.cookie) {
  return api("google/callback?state=" + flow.state + "&code=" + code, {
    cookie,
  });
}
function noSession(result, reason) {
  assert.equal(result.status, 303);
  assert.equal(result.headers.location, "/entrar?oauth=" + reason);
  assert.ok(
    !(result.headers["set-cookie"] ?? []).some((row) =>
      row.startsWith("picasso_session="),
    ),
  );
}
async function main() {
  await portFree(backendPort);
  await portFree(httpsPort);
  assert.equal(
    (
      await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    ).length,
    0,
    "Use a NEW empty disposable database",
  );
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
  // Test-only transport substitution. No alternate issuer or bypass exists in application configuration.
  fs.writeFileSync(
    path.join(temp, "google-transport.cjs"),
    `
 const original=globalThis.fetch;
 const routes={
 'https://accounts.google.com/.well-known/openid-configuration':'/mock/discovery',
 'https://oauth2.googleapis.com/token':'/mock/token',
 'https://www.googleapis.com/oauth2/v3/certs':'/mock/keys'
 };
 globalThis.fetch=(resource,options)=>{ const url=String(resource); if(routes[url]) return original('${base}'+routes[url],options); throw new Error('Unexpected outbound request in OAuth test'); };
 `,
  );
  proxy = https.createServer(
    { key: fs.readFileSync(path.join(temp, "key.pem")), cert },
    async (req, res) => {
      if (req.url.startsWith("/mock/")) {
        const send = (status, body) => {
          res.writeHead(status, { "Content-Type": "application/json" });
          res.end(JSON.stringify(body));
        };
        if (req.url === "/mock/discovery")
          return send(200, {
            issuer: "https://accounts.google.com",
            authorization_endpoint:
              "https://accounts.google.com/o/oauth2/v2/auth",
            token_endpoint: "https://oauth2.googleapis.com/token",
            jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
            response_types_supported: ["code"],
            subject_types_supported: ["public"],
            id_token_signing_alg_values_supported: ["RS256"],
            token_endpoint_auth_methods_supported: ["client_secret_post"],
            code_challenge_methods_supported: ["S256"],
          });
        if (req.url === "/mock/keys") return send(200, { keys: [jwk] });
        if (req.url === "/mock/token") {
          tokenCalls++;
          let raw = "";
          for await (const chunk of req) raw += chunk;
          const form = new URLSearchParams(raw),
            record = codes.get(form.get("code"));
          codes.delete(form.get("code"));
          if (
            !record ||
            form.get("client_id") !== "test-google-client" ||
            form.get("client_secret") !== "test-google-secret" ||
            form.get("redirect_uri") !== base + "/api/auth/google/callback" ||
            form.get("grant_type") !== "authorization_code" ||
            createHash("sha256")
              .update(form.get("code_verifier") ?? "")
              .digest("base64url") !==
              record.flow.url.searchParams.get("code_challenge")
          )
            return send(400, { error: "invalid_grant" });
          const now = Math.floor(Date.now() / 1000);
          return send(200, {
            access_token: "test-only-not-persisted",
            token_type: "Bearer",
            expires_in: 3600,
            id_token: jwt(
              {
                iss: "https://accounts.google.com",
                aud: "test-google-client",
                sub: "google-subject",
                email: "oauth@integration.test",
                email_verified: true,
                nonce: record.flow.url.searchParams.get("nonce"),
                iat: now,
                exp: now + 300,
                ...record.claims,
              },
              record.badSignature,
            ),
          });
        }
        return send(404, {});
      }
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
  assert.deepEqual((await api("providers")).body, { google: true });
  const first = await start(),
    code = issue(first);
  const row = await prisma.oAuthTransaction.findUniqueOrThrow({
    where: {
      stateHash: createHash("sha256").update(first.state).digest("hex"),
    },
  });
  assert.ok(!JSON.stringify(first).includes(row.codeVerifier));
  assert.notEqual(row.browserHash, first.cookie.split("=")[1]);
  const beforeWrongBrowser = tokenCalls;
  noSession(
    await callback(
      first,
      code,
      "__Host-picasso_oauth=" + randomBytes(32).toString("base64url"),
    ),
    "expired",
  );
  assert.equal(tokenCalls, beforeWrongBrowser);
  assert.equal(await prisma.oAuthTransaction.count(), 1);
  const accepted = await callback(first, code);
  assert.equal(accepted.status, 303, JSON.stringify(accepted));
  assert.equal(accepted.headers.location, "/cuenta");
  assert.equal(accepted.headers["referrer-policy"], "no-referrer");
  assert.equal(accepted.headers["cache-control"], "no-store");
  const cookie = cookieOf(accepted),
    session = (await api("session", { cookie })).body;
  assert.equal(session.email, "oauth@integration.test");
  assert.equal(session.staff, null);
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: Number(session.id) },
    include: { role: true },
  });
  assert.equal(user.passwordHash, null);
  assert.equal(user.oauthProvider, "google");
  assert.equal(user.role.systemKey, "public_customer");
  assert.equal(user.emailVerified, true);
  const beforeReplay = tokenCalls;
  noSession(await callback(first, code), "expired");
  assert.equal(tokenCalls, beforeReplay);
  console.log(
    "PASS: verified TLS OIDC discovery/token/JWKS, PKCE challenge, browser binding, signed identity, safe new account defaults, normal session and single-use callback",
  );
  const pending = await start();
  await stopBackend();
  await startBackend();
  const restarted = await callback(pending, issue(pending));
  assert.equal(restarted.headers.location, "/cuenta");
  assert.equal(
    (await api("me", { cookie: cookieOf(restarted) })).body.id,
    session.id,
  );
  assert.equal(await prisma.user.count(), 1);
  console.log(
    "PASS: OAuth transactions survive backend restart and reuse the existing provider identity",
  );
  const cancel = await start();
  noSession(
    await api(
      "google/callback?state=" + cancel.state + "&error=access_denied",
      { cookie: cancel.cookie },
    ),
    "cancelled",
  );
  assert.equal(await prisma.oAuthTransaction.count(), 0);
  const stale = await start();
  await prisma.oAuthTransaction.updateMany({
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  noSession(await callback(stale, issue(stale)), "expired");
  const duplicate = await start();
  noSession(
    await api(
      "google/callback?state=" +
        duplicate.state +
        "&state=" +
        duplicate.state +
        "&code=code",
      { cookie: duplicate.cookie },
    ),
    "failed",
  );
  const signatures = [
    ["nonce", { nonce: "wrong" }],
    ["audience", { aud: "another-client" }],
    ["issuer", { iss: "https://evil.test" }],
    ["expiry", { exp: 1 }],
    ["email verification", { email_verified: false }],
    ["invalid email", { email: "invalid" }],
    ["signature", {}, true],
  ];
  for (const [name, claims, badSignature] of signatures) {
    const attempt = await start();
    const before = await prisma.authSession.count();
    const result = await callback(
      attempt,
      issue(attempt, claims, badSignature),
    );
    noSession(result, "failed");
    assert.equal(
      await prisma.authSession.count(),
      before,
      name + " must not create a session",
    );
    assert.equal(await prisma.user.count(), 1);
  }
  console.log(
    "PASS: cancellation, expiry, duplicate query rejection and invalid nonce/audience/issuer/expiry/email/signature never authenticate",
  );
  await prisma.authRateLimit.deleteMany();
  const local = await api("register", {
    method: "POST",
    body: { email: "local@integration.test", password: localPassword },
  });
  assert.equal(local.status, 201);
  const collision = await start();
  noSession(
    await callback(
      collision,
      issue(collision, { sub: "collision", email: "local@integration.test" }),
    ),
    "existing",
  );
  const localRow = await prisma.user.findUniqueOrThrow({
    where: { email: "local@integration.test" },
  });
  assert.equal(localRow.oauthProvider, null);
  assert.ok(localRow.passwordHash);
  const a = await start(),
    b = await start();
  const parallel = await Promise.all([
    callback(
      a,
      issue(a, { sub: "parallel", email: "parallel@integration.test" }),
    ),
    callback(
      b,
      issue(b, { sub: "parallel", email: "parallel@integration.test" }),
    ),
  ]);
  assert.ok(
    parallel.every((result) => result.headers.location === "/cuenta"),
    JSON.stringify(parallel),
  );
  assert.equal(await prisma.user.count({ where: { oauthId: "parallel" } }), 1);
  await prisma.user.update({
    where: { id: user.id },
    data: { isActive: false },
  });
  const inactive = await start();
  noSession(await callback(inactive, issue(inactive)), "failed");
  console.log(
    "PASS: password accounts are not silently linked, concurrent first logins share one identity, inactive identities remain blocked",
  );
  await prisma.authRateLimit.deleteMany();
  for (let i = 0; i < 10; i++)
    assert.equal(
      (await api("google/start", { method: "POST", body: {} })).status,
      201,
    );
  const limited = await api("google/start", { method: "POST", body: {} });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers["retry-after"]) > 0);
  console.log("PASS: Google start requests use the persistent source quota");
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
    fs.rmSync(temp, { recursive: true, force: true });
  });
