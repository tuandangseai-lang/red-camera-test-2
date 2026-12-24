import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { sample } from "../library.ts";
import { io } from "socket.io-client";
import { DatabaseSync } from "node:sqlite";

const url = "http://127.0.0.1:3217";
const file = "data/simple-ui-" + randomUUID() + ".sqlite";
const errors = [];
const cards = sample(true).items.filter((item) => item.subject === 0);
let server, browser, observer;

async function overflow(pages, label) {
  for (const page of pages)
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      label + " overflow " + page.viewportSize().width,
    );
}
async function answer(
  page,
  card,
  correct = true,
  selector = "#stationResponse",
) {
  const form = page.locator(selector);
  await form.waitFor();
  const key = await form.getAttribute("data-key");
  if (card.options) {
    const choice = correct
      ? card.options.indexOf(card.answer)
      : card.options.findIndex((option) => option !== card.answer);
    await form.locator(`input[value="${choice}"]`).check();
  } else
    await form.locator("textarea").fill(correct ? card.answer : "Chưa biết");
  await form.locator("button").click();
  if (selector === "#response") await form.waitFor({ state: "detached" });
  else
    await page.waitForFunction(
      ([query, before]) => {
        const next = document.querySelector(query);
        return !next || next.dataset.key !== before;
      },
      [selector, key],
    );
}
async function skip(page, target) {
  const button = page
    .locator(`[data-station="skip"][data-target="${target}"]`)
    .last();
  await button.click();
  await button.waitFor({ state: "detached" });
}
async function choose(page, target) {
  await page
    .locator(`[data-station="choose"][data-target="${target}"]`)
    .click();
  await page.locator(`#stationResponse[data-key="${target}"]`).waitFor();
}
async function lengths(page, expected) {
  await page.waitForFunction((wanted) => {
    const cards = [...document.querySelectorAll("#list article")];
    return (
      cards.length === wanted.length &&
      cards.every((card, i) => Number(card.dataset.body) === wanted[i])
    );
  }, expected);
}

try {
  server = spawn(process.execPath, ["server.ts"], {
    env: {
      ...process.env,
      PORT: "3217",
      SE_PIN: "123456",
      SE_DB: file,
      SE_BIND: "127.0.0.1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("server startup failed");
    }),
  ]);
  browser = await chromium.launch({
    channel: process.env.BROWSER || "chrome",
    headless: true,
  });
  async function page(width, height) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror", (error) => errors.push(error.message));
    return page;
  }
  const host = await page(1366, 900),
    display = await page(1280, 800);
  const pupils = [
    await page(390, 844),
    await page(768, 1024),
    await page(1024, 768),
  ];
  const pages = [host, display, ...pupils];
  await host.goto(url + "/host");
  assert.equal(await host.locator(".advanced[open]").count(), 0);
  await host.fill("[name=pin]", "123456");
  await host.locator("form > button").click();
  await host.locator("#start").waitFor();
  const code = await host.locator("strong").innerText();
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.equal(
    await host.locator("#open,#screen-options,#arena-tabs").count(),
    0,
  );
  observer = io(url, {
    autoConnect: false,
    auth: {
      role: "host",
      code,
      token: await host.evaluate(
        (code) => sessionStorage.getItem("host:" + code),
        code,
      ),
    },
  });
  const sessionReady = once(observer, "session");
  observer.connect();
  const [session] = await sessionReady;
  await display.goto(url + "/display?room=" + code + "#" + session.display);
  await display.locator("#roomQR").waitFor();
  for (const [i, pupil] of pupils.entries()) {
    await pupil.goto(url + "/play?code=" + code);
    await pupil.fill("[name=name]", ["An", "Bình", "Chi"][i]);
    await pupil.locator(`[name=skin][value="${i}"]`).check();
    await pupil.locator("form > button").click();
    await pupil.locator("#self").waitFor();
  }
  await host.getByText("3/3 trực tuyến").waitFor();
  await host.click("#start");
  await host.locator('[data-station="start"]').waitFor();
  assert.equal(await host.locator("main").getAttribute("data-view"), "single");
  await host.locator('[data-station="start"]').click();
  await host
    .locator('main[data-station-phase="working"][data-view="single"]')
    .waitFor();
  await display
    .locator('main[data-station-phase="working"][data-view="single"]')
    .waitFor();
  await Promise.all(
    pupils.map((pupil) => pupil.locator("#stationResponse").waitFor()),
  );
  assert.equal(await host.locator("#shared-arena").count(), 1);
  assert.equal(await host.locator("#list canvas").count(), 0);
  assert.equal(await host.locator("#list article").count(), 3);
  assert(await host.locator("#quiz").isVisible());
  assert(await host.locator("#arena-panel").isVisible());
  const endButton = await host.locator('[data-station="close"]').boundingBox();
  assert(
    endButton.y + endButton.height < host.viewportSize().height,
    "teacher's main control stays in view",
  );
  const firstFrame = await host
    .locator("#shared-arena")
    .evaluate((canvas) => canvas.toDataURL());
  await host.waitForTimeout(300);
  assert.notEqual(
    await host
      .locator("#shared-arena")
      .evaluate((canvas) => canvas.toDataURL()),
    firstFrame,
  );
  await host.screenshot({
    path: "tests/simple-host-arena.png",
    fullPage: true,
  });
  await pupils[0].screenshot({
    path: "tests/simple-mobile-question.png",
    fullPage: true,
  });
  await overflow(pages, "working");
  for (let question = 0; question < 3; question++) {
    await Promise.all(
      pupils.map((pupil, i) => answer(pupil, cards[question], i === 0)),
    );
    if (question === 0) {
      await pupils[1].reload();
      await pupils[1].locator('#stationResponse[data-key="1"]').waitFor();
    }
  }
  await Promise.all(
    pupils.map((pupil) => pupil.locator(".station-option").nth(2).waitFor()),
  );
  for (const pupil of pupils) {
    assert.equal(await pupil.locator(".station-option").count(), 3);
    assert.equal(await pupil.locator(".station-results").count(), 0);
  }
  await choose(pupils[0], 3);
  await answer(pupils[0], cards[3]);
  await choose(pupils[0], 4);
  await answer(pupils[0], cards[4]);
  await choose(pupils[0], 5);
  await answer(pupils[0], cards[5]);
  await skip(pupils[1], 3);
  await skip(pupils[1], 4);
  await choose(pupils[1], 5);
  await answer(pupils[1], cards[5]);
  for (const target of [3, 4, 5]) await skip(pupils[2], target);
  await host.reload();
  await host
    .locator('main[data-station-phase="working"][data-view="single"]')
    .waitFor();
  await lengths(host, [5, 5, 5]);
  await host.locator(".station-roster").waitFor();
  await host.locator('[data-station="close"]').click();
  await Promise.all(
    [host, display].map((page) =>
      page
        .locator('main[data-station-phase="review"][data-view="single"]')
        .waitFor(),
    ),
  );
  await Promise.all(
    pupils.map((pupil) => pupil.locator(".station-result").nth(5).waitFor()),
  );
  assert.equal(await pupils[0].locator(".station-result.correct").count(), 5);
  assert.equal(await pupils[1].locator(".station-result.wrong").count(), 3);
  await lengths(host, [10, 6, 5]);
  const directGrade = host
    .locator('[data-station="grade"][data-target="4"][data-correct="true"]')
    .filter({ visible: true })
    .first();
  await directGrade.waitFor();
  assert(await directGrade.isVisible(), "essay grade buttons appear directly");
  await directGrade.click();
  await Promise.all(pages.map((page) => lengths(page, [12, 6, 5])));
  await pupils[0]
    .locator("#self")
    .getByText(/12 đốt/)
    .waitFor();
  const reviewText = await host
    .locator(".station-review-actions > div")
    .boundingBox();
  assert(
    reviewText.width > 250,
    "teacher review text has readable width beside the score button",
  );
  await host.locator("#stationReveal").uncheck();
  await pupils[0].waitForFunction(
    () => document.querySelectorAll(".station-solution").length === 0,
  );
  await host.locator("#stationReveal").check();
  await pupils[0]
    .locator(".station-solution")
    .first()
    .waitFor({ state: "attached" });
  await host.screenshot({ path: "tests/simple-review.png", fullPage: true });
  await host.locator('[data-station="score"]').click();
  await host.locator('[data-station="boss"]').waitFor();
  await lengths(host, [12, 6, 5]);
  await pupils[0].locator(".station-result").nth(5).locator("summary").click();
  await pupils[1].locator(".station-result").nth(5).locator("summary").click();
  assert.match(
    await pupils[0].locator(".station-result").nth(5).innerText(),
    /không đủ điều kiện/,
  );
  assert.match(
    await pupils[1].locator(".station-result").nth(5).innerText(),
    /\+1 đốt/,
  );
  await host.locator('[data-station="boss"]').click();
  await Promise.all(
    pages.map((page) =>
      page.locator('main[data-phase="boss"] .battle').waitFor(),
    ),
  );
  await Promise.all(
    pupils.map((pupil) => pupil.locator("#response").waitFor()),
  );
  assert.equal(await host.locator("#arena-panel").isVisible(), false);
  const sceneBox = await host.locator(".battle").boundingBox(),
    questionBox = await host.locator("#quiz > h3").first().boundingBox();
  assert(
    sceneBox.y + sceneBox.height <= questionBox.y,
    "Boss scene is above question",
  );
  await overflow(pages, "boss");
  for (let question = 0; question < 3; question++) {
    await host.locator('[data-op="lock"]').waitFor();
    assert.equal(
      await host.locator(".solution").count(),
      0,
      "teacher screen keeps answers hidden while accepting submissions",
    );
    assert.equal(
      await host
        .getByText("Gợi ý riêng cho giáo viên", { exact: true })
        .count(),
      0,
    );
    await Promise.all(
      pupils.map((pupil) =>
        answer(pupil, cards[6 + question], true, "#response"),
      ),
    );
    await host.locator('[data-op="lock"]').click();
    await host
      .locator(question === 2 ? '[data-op="advance"]' : '[data-op="next"]')
      .waitFor();
    assert.equal(
      await host.locator('[data-op="publish"]').count(),
      0,
      "Boss answers are auto graded and published together",
    );
    if (question === 1) {
      assert.equal(
        await host.locator('[role="meter"]').getAttribute("aria-valuenow"),
        "0",
      );
      await lengths(host, [12, 6, 5]);
      assert.match(await host.locator("#quiz").innerText(), /đòn kết thúc/i);
    }
    if (question < 2) await host.locator('[data-op="next"]').click();
  }
  await lengths(host, [14, 8, 7]);
  await host.locator(".station-ceremony.won").waitFor();
  assert.match(
    await host.locator(".ceremony-badge.warrior").innerText(),
    /An, Bình, Chi/,
  );
  assert.match(await host.locator(".ceremony-badge.king").innerText(), /An/);
  assert(await host.locator('[data-op="finish-stations"]').isVisible());
  await host.screenshot({ path: "tests/simple-boss.png", fullPage: true });
  await Promise.all(
    [display, ...pupils].map((page) => lengths(page, [14, 8, 7])),
  );
  await host.locator('[data-op="advance"]').click();
  await host.locator('[data-station="start"]').waitFor();
  assert.match(await host.locator("#station-title").innerText(), /Hóa học/);
  await lengths(host, [14, 8, 7]);
  await pupils[0].reload();
  await pupils[0]
    .locator("#self")
    .getByText(/14 đốt/)
    .waitFor();
  pupils[0].once("dialog", (dialog) => dialog.dismiss());
  await pupils[0].locator("#leave-player").click();
  assert.match(
    pupils[0].url(),
    /room=/,
    "cancelling exit keeps current session",
  );
  await pupils[0]
    .locator("#self")
    .getByText(/14 đốt/)
    .waitFor();
  await overflow(pages, "next station");
  await host.locator('[data-station="start"]').click();
  await host.locator('[data-station="close"]').waitFor();
  await host.locator('[data-station="close"]').click();
  await host.locator('[data-station="score"]').waitFor();
  await host.locator('[data-station="score"]').click();
  await host.locator('[data-station="boss"]').click();
  const chemistry = sample(true).items.filter((item) => item.subject === 1);
  for (let question = 0; question < 3; question++) {
    await host.locator('[data-op="lock"]').waitFor();
    await Promise.all(
      pupils.map((pupil, i) =>
        answer(pupil, chemistry[6 + question], i !== 2, "#response"),
      ),
    );
    await host.locator('[data-op="lock"]').click();
    await host
      .locator(question === 2 ? '[data-op="advance"]' : '[data-op="next"]')
      .waitFor();
    if (question < 2) {
      await lengths(host, question === 0 ? [14, 8, 6] : [14, 8, 4]);
      await host.locator('[data-op="next"]').click();
    }
  }
  await host.locator(".station-ceremony").waitFor();
  await lengths(host, [16, 10, 3]);
  assert.match(
    await host.locator('.ceremony-rank-row[data-defeated="true"]').innerText(),
    /Chi.*Bị hạ/s,
  );
  assert.equal(
    await host.locator("#shared-arena").getAttribute("data-snakes"),
    "2",
  );
  await host.screenshot({ path: "tests/simple-defeated.png", fullPage: true });
  await host.locator('[data-op="advance"]').click();
  await host.locator('[data-station="start"]').waitFor();
  await lengths(host, [16, 10, 3]);
  assert.equal(
    await host.locator("#shared-arena").getAttribute("data-snakes"),
    "3",
    "defeated snake returns at next station",
  );
  assert.equal(
    await host.locator('.arena-legend [data-defeated="true"]').count(),
    0,
  );
  const audit = new DatabaseSync(file);
  const historyBefore = JSON.parse(
    audit.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
  );
  pupils[0].once("dialog", (dialog) => dialog.accept());
  await pupils[0].locator("#leave-player").click();
  await pupils[0].waitForURL(url + "/play");
  const departed = audit
    .prepare("SELECT length,score,active FROM players WHERE code=? AND name=?")
    .get(code, "An");
  assert.deepEqual({ ...departed }, { length: 5, score: 0, active: 0 });
  const historyAfter = JSON.parse(
    audit.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
  );
  assert.deepEqual(
    historyAfter.answers,
    historyBefore.answers,
    "explicit exit cannot erase answer history",
  );
  assert.deepEqual(
    historyAfter.ceremonies,
    historyBefore.ceremonies,
    "completed results remain in session",
  );
  audit.close();
  const oldRoomJoin = await fetch(url + "/api/join", {
    method: "POST",
    headers: { Origin: url, "Content-Type": "application/json" },
    body: JSON.stringify({ code, name: "An", skin: 0 }),
  });
  assert.equal(
    oldRoomJoin.status,
    400,
    "cannot re-enter ongoing locked room to replay scored questions",
  );
  const freshResponse = await fetch(url + "/api/rooms", {
    method: "POST",
    headers: { Origin: url, "Content-Type": "application/json" },
    body: JSON.stringify({ pin: "123456", legacy: true }),
  });
  assert.equal(freshResponse.status, 200);
  const fresh = await freshResponse.json();
  await pupils[0].goto(url + "/play?code=" + fresh.code);
  await pupils[0].fill("[name=name]", "An");
  await pupils[0].locator("form > button").click();
  await pupils[0]
    .locator("#self")
    .getByText(/0 điểm · 5 đốt/)
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS single teacher screen in 5 isolated contexts: no display links/tabs, hidden Boss answers, direct essay growth, themed ceremonies, progressive loss1/2/3, defeat and return next station, reload/continuous lengths, explicit exit and fresh-room reset without replay",
  );
} finally {
  observer?.disconnect();
  if (browser) await browser.close();
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  for (const suffix of ["", "-wal", "-shm"])
    try {
      unlinkSync(file + suffix);
    } catch {}
}
