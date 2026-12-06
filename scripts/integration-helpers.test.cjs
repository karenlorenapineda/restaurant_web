const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const https = require("node:https");
const net = require("node:net");
const {
  createBackend,
  requestApi,
  portFree,
  cookieOf,
  createTestCertificate,
} = require("./integration-helpers.cjs");

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server.address().port;
}

test("backend lifecycle supports restarts, changing environment and startup failures", async () => {
  const server = net.createServer();
  const port = await listen(server);
  await assert.rejects(portFree(port), { code: "EADDRINUSE" });
  await new Promise((resolve) => server.close(resolve));
  await portFree(port);
  let marker = "first";
  const backend = createBackend(port, () => ({
    args: [
      "-e",
      'require("node:http").createServer((req,res)=>res.end(process.env.MARKER)).listen(Number(process.env.PORT),"127.0.0.1")',
    ],
    env: { MARKER: marker },
  }));
  try {
    await backend.stopBackend();
    for (marker of ["first", "second"]) {
      await backend.startBackend();
      assert.equal(
        await (await fetch(`http://127.0.0.1:${port}/api/health`)).text(),
        marker,
      );
      await backend.stopBackend();
    }
  } finally {
    await backend.stopBackend();
  }
  const failed = createBackend(port, () => ({
    args: ["-e", 'console.error("startup fixture"); process.exit(1)'],
  }));
  await assert.rejects(
    failed.startBackend(),
    /Backend did not start: startup fixture/,
  );
  await failed.stopBackend();
});

test("HTTPS helper preserves request options, certificate verification and response modes", async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "picasso-helper-test-"));
  let server, agent;
  try {
    const cert = createTestCertificate(temp);
    agent = new https.Agent({ ca: cert });
    server = https.createServer(
      { cert, key: fs.readFileSync(path.join(temp, "key.pem")) },
      (req, res) => {
        let body = "";
        req.on("data", (chunk) => (body += chunk));
        req.on("end", () => {
          res.setHeader("X-Fixture", "preserved");
          if (req.url === "/empty") {
            res.writeHead(204);
            return res.end();
          }
          if (req.url === "/text") return res.end("redirect response");
          res.end(
            JSON.stringify({
              method: req.method,
              headers: req.headers,
              body,
              address: req.socket.remoteAddress,
            }),
          );
        });
      },
    );
    const base = `https://127.0.0.1:${await listen(server)}`;
    const body = { message: "Olá" };
    const result = await requestApi(
      base,
      agent,
      "/api/auth/login",
      {
        method: "POST",
        body,
        cookie: "picasso_session=fixture",
        headers: { "X-Fixture": "custom" },
        localAddress: "127.0.0.2",
      },
      { contentLength: true },
    );
    assert.equal(result.status, 200);
    assert.equal(result.headers["x-fixture"], "preserved");
    assert.equal(result.body.method, "POST");
    assert.equal(result.body.body, JSON.stringify(body));
    assert.equal(result.body.headers.origin, base);
    assert.equal(result.body.headers.cookie, "picasso_session=fixture");
    assert.equal(
      result.body.headers["content-length"],
      String(Buffer.byteLength(JSON.stringify(body))),
    );
    assert.equal(result.body.headers["x-fixture"], "custom");
    assert.equal(result.body.address, "127.0.0.2");
    assert.equal((await requestApi(base, agent, "/empty")).body, null);
    await assert.rejects(requestApi(base, agent, "/text"), SyntaxError);
    assert.equal(
      (await requestApi(base, agent, "/text", {}, { allowText: true })).body,
      "redirect response",
    );
    await assert.rejects(requestApi(base, false, "/"), {
      code: "DEPTH_ZERO_SELF_SIGNED_CERT",
    });
  } finally {
    agent?.destroy();
    if (server) await new Promise((resolve) => server.close(resolve));
    assert.equal(path.dirname(temp), os.tmpdir());
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("cookie helper retains every session security assertion", () => {
  const attributes = ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"];
  const response = (attrs) => ({
    headers: {
      "set-cookie": [
        "other=value",
        "picasso_session=token; " + attrs.join("; "),
      ],
    },
  });
  assert.equal(cookieOf(response(attributes)), "picasso_session=token");
  for (const omitted of attributes)
    assert.throws(() =>
      cookieOf(response(attributes.filter((attr) => attr !== omitted))),
    );
  assert.throws(() => cookieOf(response([...attributes, "Domain=localhost"])));
  assert.throws(() => cookieOf({ headers: {} }));
});
