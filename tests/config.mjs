import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { existsSync, unlinkSync, rmdirSync } from "node:fs";
import { io } from "socket.io-client";
const folder = "data/config-" + randomUUID(),
  file = folder + "/quest.sqlite",
  url = "http://127.0.0.1:43223",
  origin = "https://snake.test.invalid";
let server, socket;
async function request(path, body, site = origin) {
  return fetch(url + path, {
    method: "POST",
    headers: { Origin: site, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
try {
  for (const remote of ["0", "1"]) {
    server = spawn(process.execPath, ["server.ts"], {
      env: {
        ...process.env,
        PORT: "43223",
        SE_BIND: "127.0.0.1",
        SE_DB: file,
        SE_PIN: "sample-test-pin",
        SE_LEGACY_FLOW: "1",
        PUBLIC_ORIGIN: remote === "0" ? origin : "",
        RENDER_EXTERNAL_URL: remote === "1" ? origin : "",
        SE_REMOTE_HOST: remote,
        SE_TRUST_PROXY: remote === "0" ? "1" : "0",
        RENDER: remote === "1" ? "true" : "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("startup");
      }),
    ]);
    assert(existsSync(file));
    assert.deepEqual(await (await fetch(url + "/healthz")).json(), {
      status: "ok",
    });
    assert.equal(
      (
        await request(
          "/api/library",
          { op: "list", pin: "sample-test-pin" },
          "https://unlisted.invalid",
        )
      ).status,
      403,
    );
    const res = await request("/api/rooms", { pin: "sample-test-pin" });
    assert.equal(res.status, remote === "0" ? 403 : 200);
    if (remote === "1") {
      const room = await res.json();
      socket = io(url, {
        auth: { role: "host", code: room.code, token: room.token },
        extraHeaders: { Origin: origin },
      });
      const [session] = await once(socket, "session");
      assert.equal(session.addresses[0], origin);
      socket.disconnect();
    }
    server.kill();
    await once(server, "exit");
  }
  console.log(
    "PASS public origin, remote teacher opt-in, proxy mode and persistent DB path configuration",
  );
} finally {
  socket?.disconnect();
  if (server?.exitCode === null && !server.killed) {
    server.kill();
    await once(server, "exit");
  }
  for (const suffix of ["", "-wal", "-shm"])
    try {
      unlinkSync(file + suffix);
    } catch {}
  try {
    rmdirSync(folder);
  } catch {}
}
