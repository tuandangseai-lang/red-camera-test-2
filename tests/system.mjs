import { chromium } from "playwright-core";
import { io } from "socket.io-client";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { unlinkSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

const port = 43222,
  url = "http://127.0.0.1:" + port;
const file = "data/system-" + randomUUID() + ".sqlite";
const sockets = [],
  errors = [];
let server, browser;
const waitFor = async (check, label) => {
  const deadline = Date.now() + 9000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw Error("Timeout " + label);
};
async function post(path, body) {
  const response = await fetch(url + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: url },
    body: JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}
async function observer(page, role, code, token) {
  const socket = io(url, { auth: { role, code, token }, reconnection: false });
  const item = { page, socket, q: null, state: null, session: null };
  socket.on("quiz", (q) => {
    item.q = q;
  });
  socket.on("state", (state) => {
    item.state = state;
  });
  socket.on("session", (session) => {
    item.session = session;
  });
  sockets.push(socket);
  await once(socket, "connect");
  await waitFor(() => item.state && item.session, role + " observer");
  return item;
}
try {
  server = spawn(process.execPath, ["server.ts"], {
    env: {
      ...process.env,
      PORT: String(port),
      SE_PIN: "123456",
      SE_LEGACY_FLOW: "1",
      SE_BIND: "127.0.0.1",
      SE_DB: file,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("server startup failed");
    }),
  ]);
  const sample = await post("/api/library", {
    op: "sample",
    pin: "123456",
    legacy: false,
  });
  const game = sample.data.game;
  game.name = "System audit · 3 students";
  game.config.initial = 1;
  game.config.points.common = [1, 20];
  const saved = (
    await post("/api/library", { op: "save", pin: "123456", game })
  ).data;
  const room = (
    await post("/api/rooms", {
      pin: "123456",
      gameId: saved.id,
      version: saved.version,
    })
  ).data;
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  const code = room.code;
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    headless: true,
  });
  async function page(width, height) {
    const context = await browser.newContext({ viewport: { width, height } });
    const p = await context.newPage();
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(e.message));
    return p;
  }
  const h = await page(1366, 768),
    d = await page(1280, 720),
    pages = [
      await page(360, 800),
      await page(768, 1024),
      await page(1366, 768),
    ];
  await h.goto(url + "/host");
  await h.evaluate(
    ({ code, token }) => sessionStorage.setItem("host:" + code, token),
    room,
  );
  await h.goto(url + "/host?room=" + code);
  await h.waitForSelector("#start");
  assert.equal(await h.locator("#open,#arena-tabs").count(), 0);
  const host = await observer(h, "host", code, room.token);
  await d.goto(url + "/display?room=" + code + "#" + host.session.display);
  await d.waitForSelector("canvas");
  for (const [i, p] of pages.entries()) {
    await p.goto(url + "/play?code=" + code);
    await p.fill("[name=name]", ["An", "Bình", "Chi"][i]);
    await p.locator("[name=skin]").nth(i).check();
    await p.click("button");
    await p.waitForSelector("#self");
  }
  const display = await observer(
    d,
    "display",
    code,
    await d.evaluate((c) => sessionStorage.getItem("display:" + c), code),
  );
  const players = [];
  for (const p of pages)
    players.push(
      await observer(
        p,
        "player",
        code,
        await p.evaluate((c) => sessionStorage.getItem("player:" + c), code),
      ),
    );
  await h.click("#start");
  await waitFor(() => host.q, "playing state");
  for (const op of [123, null, {}, ["open"]]) {
    assert(
      await host.socket
        .timeout(2500)
        .emitWithAck("quiz:action", { op, revision: host.q.revision }),
    );
  }
  assert(await host.socket.timeout(2500).emitWithAck("quiz:action", null));
  async function command(op, extra = {}) {
    const rev = host.q.revision;
    const reply = await host.socket
      .timeout(2500)
      .emitWithAck("quiz:action", { op, revision: rev, ...extra });
    assert.equal(reply, "", op + " " + reply);
    await waitFor(() => host.q.revision > rev, op + " update");
    await waitFor(
      () =>
        [display, ...players].every((p) => p.q?.revision === host.q.revision),
      op + " shared revision",
    );
  }
  async function submit(i, value, extra = {}) {
    const reply = await players[i].socket
      .timeout(2500)
      .emitWithAck("quiz:action", {
        op: "submit",
        revision: host.q.revision,
        value,
        ...extra,
      });
    assert.equal(reply, "");
  }
  const myId = players[0].session.id;
  for (const op of [
    "open",
    "lock",
    "publish",
    "next",
    "boss",
    "begin",
    "advance",
    "grade",
    "show",
    "review:start",
  ]) {
    const reply = await players[0].socket
      .timeout(2500)
      .emitWithAck("quiz:action", {
        op,
        revision: host.q.revision,
        id: myId,
        correct: true,
        target: 0,
        seconds: 30,
      });
    assert(reply, "student controlled " + op);
  }
  assert.match(
    await players[0].socket
      .timeout(2500)
      .emitWithAck("command", { type: "adjust", id: myId, delta: 20 }),
    /quyền/,
  );
  assert.match(
    await display.socket.timeout(2500).emitWithAck("command", "close"),
    /quyền/,
  );
  const fake = io(url, {
    auth: {
      role: "host",
      code,
      token: await pages[0].evaluate(
        (c) => sessionStorage.getItem("player:" + c),
        code,
      ),
    },
    reconnection: false,
  });
  sockets.push(fake);
  await once(fake, "connect_error");
  const otherRoom = (
    await post("/api/rooms", {
      pin: "123456",
      gameId: saved.id,
      version: saved.version,
    })
  ).data;
  const crossRoom = io(url, {
    auth: { role: "host", code: otherRoom.code, token: room.token },
    reconnection: false,
  });
  sockets.push(crossRoom);
  await once(crossRoom, "connect_error");
  assert.equal((await post("/api/library", { op: "list" })).status, 403);
  assert.equal((await fetch(url + "/data/quest.sqlite")).status, 404);
  assert.equal((await fetch(url + "/questions.ts")).status, 404);
  console.log(
    "PASS role forgery, unauthorized controls, private source/data routes",
  );
  await command("open");
  for (const p of [display, ...players]) {
    assert.equal(p.q.feedback, undefined);
    assert.equal(p.q.papers, undefined);
    assert.equal(p.q.question.answer, undefined);
  }
  const originalEnd = host.q.end;
  const first = host.q.question.options[1];
  await Promise.all([
    submit(0, first),
    submit(1, host.q.question.options[0]),
    submit(2, first, { id: myId, correct: true, points: 99 }),
  ]);
  const flood = await Promise.all(
    Array.from({ length: 25 }, () =>
      players[0].socket.timeout(2500).emitWithAck("quiz:action", {
        op: "submit",
        revision: host.q.revision,
        value: first,
      }),
    ),
  );
  assert(flood.every((msg) => msg));
  await waitFor(() => host.q.count === 3, "3 distinct papers");
  await Promise.all(pages.map((p) => p.reload()));
  await Promise.all(pages.map((p) => p.waitForSelector(".paper")));
  await h.reload();
  await h.waitForSelector("[data-op=lock]");
  assert.equal(host.q.end, originalEnd);
  for (const p of players) {
    assert.equal(p.q.mine.correct, undefined);
    assert.equal(p.q.mine.points, undefined);
  }
  assert.equal(host.state.players[0].score, 0);
  await command("lock");
  const p0 = players[0].session.id,
    p1 = players[1].session.id;
  await command("grade", { id: p1, correct: true });
  await command("grade", { id: p1, correct: false });
  await command("publish");
  assert.equal(host.state.players.find((p) => p.id === p1).length, 1);
  assert.equal(host.state.players.find((p) => p.id === p0).length, 2);
  await command("grade", { id: p1, correct: true });
  assert.equal(host.state.players.find((p) => p.id === p1).length, 2);
  await command("grade", { id: p1, correct: false });
  assert.equal(host.state.players.find((p) => p.id === p1).length, 1);
  console.log(
    "PASS concurrent/duplicate submit, claimed identity ignored, reload, grade correction, minimum length",
  );
  await command("show", { field: "answer" });
  assert.equal(players[0].q.feedback.answer, first);
  for (const [j, value] of [
    [1, "Đúng"],
    [2, "A"],
    [3, "7"],
  ]) {
    await command("next");
    await command("open");
    await Promise.all([submit(0, value), submit(1, value), submit(2, value)]);
    await command("lock");
    await command("publish");
  }
  await command("next");
  await command("open");
  await Promise.all(
    players.map((_, i) => submit(i, host.q.question.options[1])),
  );
  await command("lock");
  const preRecovery = host.state.players.map((p) => p.length);
  await command("publish");
  const recovery = host.state.players.map((p) => p.length);
  assert.deepEqual(
    recovery,
    preRecovery.map((n, i) => n + Number(i === 1)),
  );
  console.log("PASS recovery eligibility, no award for perfect commons");
  await command("boss");
  await command("begin");
  for (let j = 0; j < 3; j++) {
    if (j) {
      await command("next");
      await command("open");
    }
    const value = [host.q.question.options?.[1], "Sai", "60"][j];
    await Promise.all(players.map((_, i) => submit(i, value)));
    await command("lock");
    await command("publish");
    assert.equal(host.q.battle.hp, j === 0 ? 30 : 0);
    if (j < 2)
      assert(
        await host.socket.timeout(2500).emitWithAck("quiz:action", {
          op: "advance",
          revision: host.q.revision,
        }),
      );
  }
  const endLengths = host.state.players.map((p) => p.length);
  const db = new DatabaseSync(file);
  const beforeHistory = JSON.parse(
    db.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
  ).answers;
  await command("advance");
  assert.deepEqual(
    host.state.players.map((p) => p.length),
    endLengths,
  );
  assert.deepEqual(
    JSON.parse(
      db.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
    ).answers,
    beforeHistory,
  );
  console.log(
    "PASS early zero HP, finishing round, single bonus, station history",
  );
  await command("open");
  await pages[0].context().setOffline(true);
  await pages[0].getByText(/Mất kết nối/).waitFor({ timeout: 18000 });
  await pages[0].context().setOffline(false);
  await pages[0].waitForSelector("#response");
  assert.equal(players[0].q.station, 1);
  db.prepare(
    "UPDATE quizzes SET data=json_set(data,'$.end',1),deadline=1 WHERE code=?",
  ).run(code);
  await waitFor(
    () => host.q.expired && host.q.step === "locked",
    "station timeout",
  );
  assert(
    await players[1].socket.timeout(2500).emitWithAck("quiz:action", {
      op: "submit",
      revision: host.q.revision,
      value: host.q.question.options[0],
    }),
  );
  assert.equal(host.q.count, 0);
  for (const p of [h, d, ...pages]) {
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "horizontal page overflow " + p.url(),
    );
    const box = await p.locator("#quiz").boundingBox();
    assert(
      box && box.x >= 0 && box.x + box.width <= p.viewportSize().width,
      "question clipped horizontally",
    );
  }
  assert.deepEqual(
    [host, ...players, display].map((p) => p.q.station),
    [1, 1, 1, 1, 1],
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS reconnect, timeout rejects late answer, shared state, phone/iPad/desktop layout",
  );
  await command("publish");
  for (const station of [1, 2]) {
    if (station === 2) {
      await command("open");
      db.prepare(
        "UPDATE quizzes SET data=json_set(data,'$.end',1),deadline=1 WHERE code=?",
      ).run(code);
      await waitFor(
        () => host.q.expired && host.q.step === "locked",
        "third station timeout",
      );
      await command("publish");
    }
    await command("boss");
    await command("begin");
    for (let k = 0; k < 3; k++) {
      if (k) {
        await command("next");
        await command("open");
      }
      await command("lock");
      await command("publish");
    }
    await command("advance");
  }
  await waitFor(() => host.q.report, "teacher summary report");
  await d.waitForSelector(".results");
  await pages[0].waitForSelector(".results");
  assert.equal(
    await d.locator(".board").evaluate((el) => getComputedStyle(el).display),
    "block",
  );
  for (const page of [h, d, ...pages]) {
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "summary overflow",
    );
  }
  await d.screenshot({ path: "tests/summary.png", fullPage: true });
  await pages[0].screenshot({
    path: "tests/summary-mobile.png",
    fullPage: true,
  });
  assert(host.q.report.questions.length > 0);
  assert.equal(display.q.report.questions, undefined);
  for (const p of players) {
    assert.equal(p.q.report.questions, undefined);
    assert(p.q.report.players.find((r) => r.id === p.session.id).metrics);
    assert(
      p.q.report.players
        .filter((r) => r.id !== p.session.id)
        .every((r) => !r.metrics),
    );
  }
  const scoreBefore = host.state.players.map((p) => [p.id, p.score, p.length]);
  const originalBefore = JSON.parse(
    db.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
  ).answers;
  const wrong = host.q.report.questions.find((q) => q.key === 0);
  assert(wrong.wrong > 0);
  const firstCounts = host.q.report.players.map((p) => [
    p.id,
    p.metrics.firstCorrect,
  ]);
  await command("review:start", { target: 0, seconds: 30 });
  assert(host.q.reviewing);
  assert(!players[1].q.feedback);
  await h.reload();
  await h.waitForSelector('[data-op="lock"]');
  const response = await players[1].socket
    .timeout(2500)
    .emitWithAck("quiz:action", {
      op: "review:submit",
      revision: host.q.revision,
      value: first,
    });
  assert.equal(response, "");
  await command("review:lock");
  await command("review:publish");
  await command("review:finish");
  assert.deepEqual(
    host.state.players.map((p) => [p.id, p.score, p.length]),
    scoreBefore,
  );
  assert.deepEqual(
    JSON.parse(
      db.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
    ).answers,
    originalBefore,
  );
  assert.deepEqual(
    host.q.report.players.map((p) => [p.id, p.metrics.firstCorrect]),
    firstCounts,
  );
  assert.equal(
    host.q.report.players.find((p) => p.id === p1).metrics.reviewCorrect,
    1,
  );
  await pages[1].reload();
  await pages[1].waitForSelector("#quiz");
  await h.waitForSelector("[data-export=xlsx]");
  for (const format of ["json", "csv", "xlsx"]) {
    const pending = h.waitForEvent("download");
    await h.click("[data-export=" + format + "]");
    const file = await (await pending).path();
    const content = readFileSync(file);
    assert(content.length > 100);
    if (format === "json") {
      const report = JSON.parse(content.toString());
      assert.equal(report.code, code);
      assert.equal(
        report.players.find((p) => p.id === p1).metrics.reviewCorrect,
        1,
      );
    } else if (format === "csv") {
      assert(content.toString("utf8").includes("Đúng lần đầu"));
      assert(content.toString("utf8").includes("Củng cố 1"));
    } else {
      const Excel = (await import("exceljs")).default,
        book = new Excel.Workbook();
      await book.xlsx.load(content);
      assert(book.worksheets.length >= 8);
      assert(book.getWorksheet("Lịch sử").rowCount > 24);
      assert(book.getWorksheet("Nhật ký chấm"));
    }
  }
  console.log(
    "PASS real report downloads Excel/CSV/JSON and responsive summary",
  );
  assert.deepEqual(errors, []);
  db.close();
  console.log(
    "PASS teacher-only report, own metrics privacy, replay reload, immutable first attempts and scores",
  );
} finally {
  sockets.forEach((socket) => socket.disconnect());
  await browser?.close();
  if (server?.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  for (const suffix of ["", "-wal", "-shm"])
    try {
      unlinkSync(file + suffix);
    } catch {}
}
