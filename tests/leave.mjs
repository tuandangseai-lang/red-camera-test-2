import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { unlinkSync } from "node:fs";
import { io } from "socket.io-client";

const port = 43228,
  url = "http://127.0.0.1:" + port;
const file = "data/leave-" + randomUUID() + ".sqlite";
const sockets = [];
let server, db;
async function waitFor(check, label) {
  const deadline = Date.now() + 7000;
  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  throw Error("Timeout " + label);
}
async function post(path, body) {
  const response = await fetch(url + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: url },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
async function connect(role, auth) {
  const socket = io(url, {
    auth: { role, ...auth },
    autoConnect: false,
    forceNew: true,
    reconnection: false,
  });
  sockets.push(socket);
  const peer = { socket, q: undefined, state: undefined, session: undefined };
  socket.on("quiz", (value) => {
    peer.q = value;
  });
  socket.on("state", (value) => {
    peer.state = value;
  });
  socket.on("session", (value) => {
    peer.session = value;
  });
  const ready = new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  socket.connect();
  await ready;
  await waitFor(() => peer.state && peer.session, role + " initial state");
  return peer;
}
const ack = (peer, event, ...args) =>
  peer.socket.timeout(4000).emitWithAck(event, ...args);
async function quiz(peer, op, data = {}) {
  const result = await ack(peer, "quiz:action", {
    revision: peer.q.revision,
    op,
    ...data,
  });
  assert.equal(result, "", op);
}
const readQuiz = (code) =>
  JSON.parse(
    db.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
  );
const row = (id) => db.prepare("SELECT * FROM players WHERE id=?").get(id);
try {
  server = spawn(process.execPath, ["server.ts"], {
    env: {
      ...process.env,
      PORT: String(port),
      SE_BIND: "127.0.0.1",
      SE_PIN: "123456",
      SE_LEGACY_FLOW: "0",
      SE_DB: file,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("server failed to start");
    }),
  ]);
  const created = await post("/api/rooms", {
    pin: "123456",
    minutes: [1, 1, 1],
    legacy: true,
  });
  assert.equal(created.status, 200);
  const hostAuth = created.data,
    code = hostAuth.code;
  let host = await connect("host", hostAuth);
  const pupils = [];
  for (const [index, name] of ["An", "Bình", "Chi"].entries()) {
    const joined = await post("/api/join", { code, name, skin: index });
    assert.equal(joined.status, 200);
    const peer = await connect("player", joined.data);
    pupils.push({ peer, auth: joined.data });
  }
  await waitFor(
    () => host.state.players.filter((p) => p.online).length === 3,
    "three pupils online",
  );
  assert.equal(await ack(host, "command", "start"), "");
  await waitFor(() => host.q?.stationTask, "station ready");
  db = new DatabaseSync(file);
  await quiz(host, "station:start");
  for (let index = 0; index < 3; index++)
    await quiz(pupils[0].peer, "station:submit", {
      target: index,
      value: readQuiz(code).bank[0][index].answer,
    });
  await quiz(pupils[1].peer, "station:submit", {
    target: 0,
    value: readQuiz(code).bank[0][0].answer,
  });
  await quiz(host, "station:close");
  await quiz(host, "station:score");
  await quiz(host, "station:boss");
  for (let turn = 0; turn < 3; turn++) {
    const q = readQuiz(code),
      answer = q.bank[q.station][q.index].answer;
    await Promise.all(
      pupils.map((pupil) => quiz(pupil.peer, "submit", { value: answer })),
    );
    await quiz(host, "lock");
    if (turn < 2) await quiz(host, "next");
  }
  const ids = pupils.map((pupil) => pupil.peer.session.id);
  assert.deepEqual(
    ids.map((id) => row(id).length),
    [10, 8, 7],
  );
  const original = readQuiz(code);
  assert.ok(original.ceremonies[0]);
  const studentBefore = row(ids[0]);
  assert.equal(studentBefore.active, 1);

  // Closing the transport simulates a temporary disconnect or a tab reload.
  pupils[0].peer.socket.disconnect();
  await waitFor(
    () => host.state.players.find((p) => p.id === ids[0])?.online === false,
    "temporary disconnect",
  );
  assert.equal(row(ids[0]).length, 10);
  assert.equal(row(ids[0]).score, studentBefore.score);
  assert.equal(row(ids[0]).active, 1);
  pupils[0].peer = await connect("player", pupils[0].auth);
  assert.equal(pupils[0].peer.session.id, ids[0]);
  assert.equal(
    pupils[0].peer.state.players.find((p) => p.id === ids[0]).length,
    10,
  );
  assert.deepEqual(readQuiz(code).answers, original.answers);
  assert.deepEqual(readQuiz(code).ceremonies, original.ceremonies);
  host.socket.disconnect();
  host = await connect("host", hostAuth);
  await waitFor(() => host.q?.stationResult, "host reload restores ceremony");
  assert.deepEqual(readQuiz(code).answers, original.answers);
  assert.equal(row(ids[0]).active, 1);
  assert.equal(row(ids[0]).length, 10);
  assert.match(await ack(host, "player:leave"), /quyền/);
  const duplicate = await connect("player", pupils[0].auth);

  // Explicit leaving resets only that active player's current points and revokes every tab.
  assert.equal(await ack(pupils[0].peer, "player:leave"), "");
  await waitFor(
    () => !pupils[0].peer.socket.connected && !duplicate.socket.connected,
    "all old pupil transports revoked",
  );
  const left = row(ids[0]);
  assert.equal(left.length, 5);
  assert.equal(left.score, 0);
  assert.equal(left.active, 0);
  assert.equal(left.token, null);
  await waitFor(
    () => !host.state.players.some((p) => p.id === ids[0]),
    "left pupil removed from live roster",
  );
  assert.deepEqual(
    host.state.players.map((p) => p.id),
    ids.slice(1),
  );
  assert.deepEqual(
    readQuiz(code).answers,
    original.answers,
    "leaving must not erase scored paper receipts",
  );
  assert.deepEqual(
    readQuiz(code).ceremonies,
    original.ceremonies,
    "completed station snapshots remain historical within the old session",
  );
  assert.deepEqual(
    ids.slice(1).map((id) => row(id).length),
    [8, 7],
  );
  const expired = io(url, {
    auth: { role: "player", ...pupils[0].auth },
    autoConnect: false,
    forceNew: true,
    reconnection: false,
  });
  sockets.push(expired);
  const denied = once(expired, "connect_error");
  expired.connect();
  assert.match((await denied)[0].message, /expired/);
  const replay = await post("/api/join", { code, name: "An mới", skin: 0 });
  assert.equal(
    replay.status,
    400,
    "leaving cannot reopen an already-playing room to replay its scored questions",
  );
  const freshRoom = await post("/api/rooms", {
    pin: "123456",
    minutes: [1, 1, 1],
    legacy: true,
  });
  assert.equal(freshRoom.status, 200);
  const freshJoin = await post("/api/join", {
    code: freshRoom.data.code,
    name: "An",
    skin: 0,
  });
  assert.equal(freshJoin.status, 200);
  const fresh = await connect("player", freshJoin.data);
  assert.notEqual(fresh.session.id, ids[0]);
  assert.equal(row(fresh.session.id).length, 5);
  assert.equal(row(fresh.session.id).score, 0);
  assert.equal(row(fresh.session.id).active, 1);
  assert.deepEqual(
    readQuiz(freshRoom.data.code).ceremonies ?? {},
    {},
    "a new demo session has no inherited station badges",
  );
  assert.deepEqual(readQuiz(freshRoom.data.code).completedStations ?? [], []);
  assert.equal(row(ids[0]).length, 5);
  await quiz(host, "advance");
  await quiz(host, "station:start");
  assert.equal(
    readQuiz(code).stationRuns[1].sessions[ids[0]],
    undefined,
    "a pupil who left does not reappear in the next station roster",
  );
  console.log(
    "PASS three-player explicit exit resets only current points/length, revokes all tabs and old tokens, preserves scored receipts and old station results, prevents replay; network/player/host reload preserve progress; fresh demo session starts with five segments and no inherited titles.",
  );
} finally {
  for (const socket of sockets) socket.disconnect();
  if (db) db.close();
  if (server && server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  for (const suffix of ["", "-wal", "-shm"])
    try {
      unlinkSync(file + suffix);
    } catch {}
}
