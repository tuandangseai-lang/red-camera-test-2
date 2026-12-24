import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { strict as assert } from "node:assert";
import { io } from "socket.io-client";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { unlinkSync } from "node:fs";
const url = "http://127.0.0.1:43219";
const file = "data/test-" + randomUUID() + ".sqlite";
let server, browser, probe;
async function boot() {
  server = spawn(process.execPath, ["server.ts"], {
    env: {
      ...process.env,
      SE_DB: file,
      PORT: "43219",
      SE_BIND: "127.0.0.1",
      SE_PIN: "123456",
      SE_LEGACY_FLOW: "1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("boot failed");
    }),
  ]);
}
const errors = [];
async function page(width) {
  const ctx = await browser.newContext({ viewport: { width, height: 850 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
async function displayLink(hostPage, code) {
  const token = await hostPage.evaluate(
    (c) => sessionStorage.getItem("host:" + c),
    code,
  );
  const socket = io(url, {
    autoConnect: false,
    reconnection: false,
    auth: { role: "host", code, token },
  });
  try {
    const ready = once(socket, "session", {
      signal: AbortSignal.timeout(5000),
    });
    socket.connect();
    const [session] = await ready;
    return url + "/display?room=" + code + "#" + session.display;
  } finally {
    socket.disconnect();
  }
}
try {
  await boot();
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    headless: true,
  });
  const h = await page(1366),
    d = await page(1280),
    a = await page(360),
    b = await page(768),
    c = await page(1024);
  await h.goto(url + "/host");
  await h.fill("[name=pin]", "123456");
  await h.click("button");
  await h.waitForSelector("#start");
  const code = await h.innerText("strong");
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(await h.locator("#open,#arena-tabs").count(), 0);
  await d.goto(await displayLink(h, code));
  await d.waitForSelector("canvas");
  assert.equal(await d.innerText("#url"), await h.innerText("#url"));
  assert.equal(await d.locator("#start").count(), 0);
  const other = await page(1000);
  await other.goto(url + "/host");
  await other.fill("[name=pin]", "123456");
  await other.click("button");
  await other.waitForSelector("#start");
  assert.notEqual(await other.innerText("strong"), code);
  async function join(p, name, skin) {
    await p.goto(url + "/play");
    await p.fill("[name=code]", code);
    await p.fill("[name=name]", name);
    await p.locator("[name=skin]").nth(skin).check();
    await p.click("button");
  }
  await join(a, "An", 2);
  await a.waitForSelector("#self");
  await join(b, "AN", 3);
  await b.getByText(/Tên này/).waitFor();
  assert(await h.isDisabled("#start"));
  await Promise.all([join(b, "Bình", 3), join(c, "Chi", 4)]);
  const pages = [h, d, a, b, c];
  await Promise.all(pages.map((p) => p.getByText("3/3 trực tuyến").waitFor()));
  assert.equal(await other.innerText("#count"), "0/0 trực tuyến");
  const displayToken = await d.evaluate(
    (k) => sessionStorage.getItem(k),
    "display:" + code,
  );
  probe = io(url, { auth: { role: "display", code, token: displayToken } });
  await once(probe, "connect");
  assert.match(
    await probe.timeout(2000).emitWithAck("command", "close"),
    /quyền/,
  );
  probe.disconnect();
  console.log("PASS room isolation, display read only, matching QR URLs");
  console.log("PASS 5 contexts, code, duplicate, roster, minimum");
  const token = await a.evaluate(
    (k) => sessionStorage.getItem(k),
    "player:" + code,
  );
  probe = io(url, { auth: { role: "player", code, token } });
  await once(probe, "connect");
  assert.match(
    await probe.timeout(2000).emitWithAck("command", "start"),
    /quyền/,
  );
  probe.emit("score", 999);
  probe.emit("command", { phase: "playing", score: 999, started: 1 });
  probe.disconnect();
  assert(await h.isVisible("#start"));
  const fake = io(url, { auth: { role: "host", code, token } });
  await once(fake, "connect_error");
  fake.disconnect();
  console.log("PASS unauthorized controls and role spoof rejected");
  await h.screenshot({ path: "tests/host.png", fullPage: true });
  await h.click("#start");
  await Promise.all(pages.map((p) => p.waitForSelector("main.live")));
  assert(await other.isVisible("#start"));
  const hostToken = await h.evaluate(
    (k) => sessionStorage.getItem(k),
    "host:" + code,
  );
  probe = io(url, { auth: { role: "host", code, token: hostToken } });
  await once(probe, "connect");
  assert.match(
    await probe.timeout(2000).emitWithAck("command", {
      type: "adjust",
      id: (await h.locator("#list article").first().getAttribute("id")).slice(
        5,
      ),
      delta: 4,
    }),
    /không hợp lệ/,
  );
  probe.disconnect();
  await other.goto(url + "/host");
  await other.fill("[name=pin]", "123456");
  await other.locator("details.advanced > summary").click();
  await other.check("[name=practice]");
  await other.click("button");
  await other.waitForSelector('#list article[data-body="5"]');
  const projection = await page(1280);
  await projection.goto(
    await displayLink(other, await other.innerText("strong")),
  );
  const first = "#list article:first-child";
  await projection.waitForSelector(first + '[data-body="5"]');
  const pixels = () =>
    other.locator("#shared-arena").evaluate((el) => el.toDataURL());
  const initial = await pixels();
  await other.waitForTimeout(240);
  assert.notEqual(initial, await pixels());
  await other.click("#plus");
  await other.waitForSelector(first + '[data-stage="food"][data-body="5"]');
  await other.screenshot({ path: "tests/food.png", fullPage: true });
  await Promise.all(
    [other, projection].map((p) =>
      p.waitForSelector(first + '[data-body="7"]'),
    ),
  );
  assert.equal(
    await projection.locator('#list article[data-body="5"]').count(),
    2,
  );
  await other.fill("#amount", "20");
  await other.click("#minus");
  await other.waitForSelector(first + '[data-stage="loss"][data-body="1"]');
  await other.click("#minus");
  await other.getByText(/ít nhất 1 đốt/).waitFor();
  await other.fill("#amount", "3");
  await other.click("#plus");
  await other.click("#plus");
  await other.click("#minus");
  await other.waitForSelector(first + '[data-stage="swim"][data-body="4"]');
  await other.reload();
  await other.waitForSelector(first + '[data-body="4"]');
  await projection.close();
  console.log(
    "PASS practice isolation, shared canvas motion, food, growth, floor, queued changes, reload",
  );
  await other.close();
  for (const p of pages) {
    assert.equal(await p.locator("article").count(), 3);
    assert.equal(await p.locator("#shared-arena").count(), 1);
    assert.equal(
      await p.locator("#shared-arena").getAttribute("data-snakes"),
      "3",
    );
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  console.log("PASS synchronized start and layout");
  await a.context().setOffline(true);
  await a.getByText(/Mất kết nối ·/).waitFor({ timeout: 18000 });
  await h.waitForFunction(
    () => document.querySelector("#count")?.textContent === "2/3 trực tuyến",
    null,
    { timeout: 18000 },
  );
  await a.context().setOffline(false);
  await h.waitForFunction(
    () => document.querySelector("#count")?.textContent === "3/3 trực tuyến",
    null,
    { timeout: 18000 },
  );
  await a.locator("#self").getByText("An").waitFor();
  console.log("PASS offline and reconnect");
  const db = new DatabaseSync(file);
  const before = db.prepare("SELECT * FROM rooms WHERE code=?").get(code);
  assert.equal(
    db.prepare("SELECT score FROM players WHERE name='An'").get().score,
    0,
  );
  db.prepare("UPDATE players SET score=17,length=9 WHERE name='An'").run();
  db.close();
  await a.reload();
  await a
    .locator("#self")
    .getByText(/17 điểm/)
    .waitFor();
  await a.screenshot({ path: "tests/mobile.png", fullPage: true });
  server.kill();
  await once(server, "exit");
  await boot();
  await Promise.all(
    pages.map(async (p) => {
      await p.reload();
      await p.waitForFunction(
        () =>
          document.querySelector("#count")?.textContent === "3/3 trực tuyến",
        null,
        { timeout: 18000 },
      );
    }),
  );
  assert.match(await a.innerText("#self"), /17 điểm · 9 đốt/);
  const verify = new DatabaseSync(file);
  assert.equal(
    verify.prepare("SELECT started FROM rooms WHERE code=?").get(code).started,
    before.started,
  );
  verify.close();
  assert.deepEqual(errors, []);
  console.log("PASS reload, SQLite restart, same score, length, timestamp");
  const click = (op) => h.click("[data-op=" + op + "]");
  const submit = async (p, value) => {
    if (typeof value === "number")
      await p.locator("#response input").nth(value).check();
    else await p.fill("#response textarea", value);
    await p.click("#response button");
    await p.locator(".paper").waitFor();
  };
  for (let i = 0; i < 5; i++) {
    await click("open");
    await a.waitForSelector("#response");
    if (i === 0) {
      await Promise.all(pages.map((p) => p.locator("#clock").waitFor()));
      const clocks = await Promise.all(pages.map((p) => p.innerText("#clock")));
      assert(
        clocks.every((t) => ["15:00", "14:59", "14:58"].includes(t)),
        JSON.stringify(clocks),
      );
    }
    if (i === 3) {
      await d.waitForSelector("#quiz img");
      await d.screenshot({ path: "tests/question.png", fullPage: true });
      await a.screenshot({ path: "tests/answer.png", fullPage: true });
    }
    if (i === 4) {
      await b.fill("#response textarea", "Bản nháp");
      await submit(a, "Giảm diện tích <b>riêng</b>");
      assert.equal(await b.inputValue("textarea"), "Bản nháp");
      assert(!(await b.innerText("#quiz")).includes("riêng"));
      assert(!(await d.innerText("#quiz")).includes("riêng"));
      const expiry = new DatabaseSync(file);
      expiry
        .prepare(
          "UPDATE quizzes SET data=json_set(data,'$.end',1),deadline=1 WHERE code=?",
        )
        .run(code);
      expiry.close();
      await h.getByText(/Hết giờ trạm/).waitFor();
      assert(await h.isDisabled("[data-op=publish]"));
      assert.equal(await h.locator("[data-op=boss]").count(), 0);
      await h.click("[data-correct=true]");
    } else {
      await submit(a, [1, 0, "A", "7"][i]);
      await click("lock");
    }
    await click("publish");
    await d.getByText(/Đã công bố/).waitFor();
    assert.equal(await d.locator(".solution").count(), 0);
    await h.click("[data-field=explanation]");
    await d.waitForSelector(".solution");
    assert.equal(await d.locator(".solution").count(), 1);
    if (i < 4) await click("next");
  }
  await click("boss");
  await d.setViewportSize({ width: 1280, height: 720 });
  await h.click("#battle-settings button");
  for (let k = 0; k < 3; k++) {
    if (k) {
      await click("next");
      await click("open");
    }
    await Promise.all(
      pages.map((p) =>
        p.getByText(new RegExp("Boss • Câu " + (k + 1) + "/3")).waitFor(),
      ),
    );
    if (k === 0) {
      assert(
        await d
          .locator(".choices")
          .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
      );
      await a.screenshot({ path: "tests/boss-phone.png", fullPage: true });
    }
    const answer = [1, 1, "60"][k];
    await Promise.all([
      submit(a, answer),
      submit(b, k === 2 ? "3" : answer),
      submit(c, answer),
    ]);
    await click("lock");
    await click("publish");
    if (k < 2) {
      await d.waitForSelector(".battle.impact");
      assert.equal(await d.locator(".lunge").count(), 3);
      assert.equal(
        await d.locator(".meter").getAttribute("aria-valuenow"),
        k === 0 ? "30" : "0",
      );
    } else {
      await d.locator(".station-ceremony.won,.battle.impact").first().waitFor();
      if (await d.locator(".battle").count()) {
        assert.equal(await d.locator(".lunge").count(), 2);
        assert.equal(
          await d.locator(".meter").getAttribute("aria-valuenow"),
          "0",
        );
      }
    }
    if (k === 0) {
      await d.waitForTimeout(1000);
      await d.screenshot({ path: "tests/boss.png" });
    }
    if (k === 2) {
      await b.getByText(/Chiến thắng!/).waitFor();
      await b.waitForSelector('#list article:nth-child(2)[data-body="6"]', {
        state: "attached",
      });
      await b.screenshot({ path: "tests/boss-mobile.png", fullPage: true });
      await b.reload();
      await b.getByText(/Chiến thắng!/).waitFor();
      assert.match(await b.innerText("#self"), /1 điểm · 6 đốt/);
    }
  }
  await click("advance");
  await a.getByText(/Hóa học • Câu 1/).waitFor();
  for (const station of [1, 2]) {
    await click("open");
    await h.waitForSelector("[data-op=lock]");
    const expiry = new DatabaseSync(file);
    expiry
      .prepare(
        "UPDATE quizzes SET data=json_set(data,'$.end',1),deadline=1 WHERE code=?",
      )
      .run(code);
    expiry.close();
    await click("publish");
    await click("boss");
    await h.locator("#battle-settings details > summary").click();
    await h.fill("#battle-settings [name=hp]", "95");
    await h.fill("#battle-settings [name=seconds]", "30");
    await h.click("#battle-settings button");
    for (let j = 0; j < 3; j++) {
      if (j) {
        await click("next");
        await click("open");
      }
      await d.waitForSelector(".monster" + station);
      if (!j) {
        assert.equal(
          await d.locator(".meter").getAttribute("aria-valuemax"),
          "95",
        );
        await d.screenshot({ path: "tests/boss-" + station + ".png" });
      }
      await click("lock");
      await click("publish");
    }
    await d.getByText(/Chưa hạ được Boss|Boss vẫn còn HP/).waitFor();
    await click("advance");
  }
  await d
    .locator(".boss-total")
    .getByText(/1\/3 Boss/)
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS synchronized Boss, attack, finishing moves, individual loss + shared prize, reload",
  );
  console.log(
    "PASS classroom UI, shared clocks, drafts, privacy, selective reveal, essay timeout, Boss gate",
  );
  h.once("dialog", (dialog) => dialog.accept());
  await h.locator("#room-controls > summary").click();
  await h.click("#close");
  await Promise.all(pages.map((p) => p.getByText("Phòng đã đóng").waitFor()));
  console.log("PASS close");
} finally {
  probe?.disconnect();
  await browser?.close();
  if (server?.exitCode === null && !server.killed) {
    server.kill();
    await once(server, "exit");
  }
  for (const suffix of ["", "-wal", "-shm"])
    try {
      unlinkSync(file + suffix);
    } catch {}
}
