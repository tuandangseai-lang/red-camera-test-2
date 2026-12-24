import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";
import { sample } from "../library.ts";

const url = "http://127.0.0.1:3217";
const file = "data/simple-ui-" + randomUUID() + ".sqlite";
const errors = [];
const cards = sample(true).items.filter((item) => item.subject === 0);
let server, browser;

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
  await display.goto(await host.locator("#open").evaluate((a) => a.href));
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
  assert.equal(
    await host.locator("main").getAttribute("data-view"),
    "questions",
  );
  await host.locator('[data-station="start"]').click();
  await host
    .locator('main[data-station-phase="working"][data-view="arena"]')
    .waitFor();
  await display
    .locator('main[data-station-phase="working"][data-view="arena"]')
    .waitFor();
  await Promise.all(
    pupils.map((pupil) => pupil.locator("#stationResponse").waitFor()),
  );
  assert.equal(await host.locator("#shared-arena").count(), 1);
  assert.equal(await host.locator("#list canvas").count(), 0);
  assert.equal(await host.locator("#list article").count(), 3);
  const endButton = await host.locator("#station-end").boundingBox();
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
  await skip(pupils[0], 4);
  await choose(pupils[0], 5);
  await answer(pupils[0], cards[5]);
  await skip(pupils[1], 3);
  await skip(pupils[1], 4);
  await choose(pupils[1], 5);
  await answer(pupils[1], cards[5]);
  for (const target of [3, 4, 5]) await skip(pupils[2], target);
  await host.reload();
  await host
    .locator('main[data-station-phase="working"][data-view="arena"]')
    .waitFor();
  await lengths(host, [5, 5, 5]);
  await host.locator('[data-arena-tab="questions"]').click();
  await host.locator(".station-roster").waitFor();
  await host.locator('[data-arena-tab="arena"]').click();
  await host.click("#station-end");
  await Promise.all(
    [host, display].map((page) =>
      page
        .locator('main[data-station-phase="review"][data-view="questions"]')
        .waitFor(),
    ),
  );
  await Promise.all(
    pupils.map((pupil) => pupil.locator(".station-result").nth(5).waitFor()),
  );
  assert.equal(await pupils[0].locator(".station-result.correct").count(), 5);
  assert.equal(await pupils[1].locator(".station-result.wrong").count(), 3);
  const reviewText = await host.locator(".station-review-actions > div").boundingBox();
  assert(reviewText.width > 250, "teacher review text has readable width beside the score button");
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
  await lengths(host, [10, 6, 5]);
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
      await lengths(host, [10, 6, 5]);
      assert.match(await host.locator("#quiz").innerText(), /đòn kết thúc/i);
    }
    if (question < 2) await host.locator('[data-op="next"]').click();
  }
  await lengths(host, [12, 8, 7]);
  await host.screenshot({ path: "tests/simple-boss.png", fullPage: true });
  await Promise.all(
    [display, ...pupils].map((page) => lengths(page, [12, 8, 7])),
  );
  await host.locator('[data-op="advance"]').click();
  await host.locator('[data-station="start"]').waitFor();
  assert.match(await host.locator("#station-title").innerText(), /Hóa học/);
  await lengths(host, [12, 8, 7]);
  await pupils[0].reload();
  await pupils[0]
    .locator("#self")
    .getByText(/12 đốt/)
    .waitFor();
  await overflow(pages, "next station");
  assert.deepEqual(errors, []);
  console.log(
    "PASS simple classroom flow in 5 isolated browser contexts: independent mandatory questions, optional tasks/skip, hidden answers, review toggle, recovery eligibility, score once, direct Boss start, 3 Boss questions and finisher, reward once, shared arena, responsive layouts, host/player reload, persistent next-station lengths",
  );
} finally {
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
