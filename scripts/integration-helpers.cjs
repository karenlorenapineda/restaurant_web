const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { once } = require("node:events");
const { createServer } = require("node:net");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createTestCertificate(temp) {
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
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ],
    { stdio: "ignore" },
  );
  fs.chmodSync(path.join(temp, "key.pem"), 0o600);
  return fs.readFileSync(path.join(temp, "cert.pem"));
}

async function portFree(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  await new Promise((resolve) => server.close(resolve));
}

function createBackend(port, options = () => ({})) {
  let backend;
  return {
    async startBackend() {
      const { args = ["apps/backend/dist/main.js"], env = {} } = options();
      backend = spawn(process.execPath, args, {
        env: { ...process.env, PORT: String(port), ...env },
        stdio: ["ignore", "ignore", "pipe"],
      });
      let errors = "";
      backend.stderr.on("data", (chunk) => (errors += chunk));
      for (let i = 0; i < 80; i++) {
        try {
          if (
            (
              await fetch(`http://127.0.0.1:${port}/api/health`, {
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
    },
    async stopBackend() {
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
    },
  };
}

function requestApi(
  base,
  agent,
  route,
  { method = "GET", body, cookie, headers = {}, localAddress } = {},
  { allowText = false, contentLength = false } = {},
) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const request = https.request(
      base + route,
      {
        method,
        agent,
        localAddress,
        headers: {
          ...(data ? { "Content-Type": "application/json" } : {}),
          ...(data && contentLength
            ? { "Content-Length": Buffer.byteLength(data) }
            : {}),
          ...(cookie ? { Cookie: cookie } : {}),
          Origin: base,
          ...headers,
        },
      },
      (response) => {
        let text = "";
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () => {
          let parsed = null;
          try {
            if (text) parsed = JSON.parse(text);
          } catch (error) {
            if (!allowText) return reject(error);
            parsed = text;
          }
          resolve({
            status: response.statusCode,
            body: parsed,
            headers: response.headers,
          });
        });
      },
    );
    request.on("error", reject);
    request.setTimeout(10000, () =>
      request.destroy(new Error("Auth request timed out")),
    );
    request.end(data);
  });
}

function cookieOf(response) {
  const value = response.headers["set-cookie"]?.find((row) =>
    row.startsWith("picasso_session="),
  );
  assert.ok(value, "Session cookie missing");
  for (const pattern of [/HttpOnly/i, /Secure/i, /SameSite=Lax/i, /Path=\//i])
    assert.match(value, pattern);
  assert.doesNotMatch(value, /Domain=/i);
  return value.split(";")[0];
}

module.exports = {
  createBackend,
  requestApi,
  portFree,
  cookieOf,
  createTestCertificate,
};
