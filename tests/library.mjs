import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { unlinkSync, readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const url = "http://127.0.0.1:43220";
const file = "data/lib-" + randomUUID() + ".sqlite";
const server = spawn(process.execPath, ["server.ts"], {
  env: {
    ...process.env,
    SE_PIN: "123456",
    SE_LEGACY_FLOW: "1",
    SE_BIND: "127.0.0.1",
    PORT: "43220",
    SE_DB: file,
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser, p;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({ channel: process.env.BROWSER || "chrome" });
  p = await browser.newPage({ viewport: { width: 1320, height: 920 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e);
  });
  p.on("dialog", async (d) => d.accept());
  const login = async () => {
    await p.goto(url + "/bank");
    await p.fill("[name=pin]", "123456");
    await p.click("form button");
    await p.waitForSelector("[data-action=new]");
  };
  const act = (op, i = 0) =>
    p
      .locator('[data-action="' + op + '"]')
      .nth(i)
      .click();
  const save = async () => {
    await act("save");
    await p.getByText(/ĐÃ LƯU · V/).waitFor();
  };
  const download = async (op) => {
    const task = p.waitForEvent("download");
    await act(op);
    const d = await task;
    return await d.path();
  };
  const upload = async (op, path, name) => {
    const task = p.waitForEvent("filechooser");
    await act(op);
    const chooser = await task;
    await chooser.setFiles({
      name,
      mimeType: "application/octet-stream",
      buffer: readFileSync(path),
    });
  };
  await login();
  assert.equal(
    await p.evaluate(
      async () =>
        (
          await fetch("/api/library", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ op: "sample" }),
          })
        ).status,
    ),
    403,
  );
  await act("new");
  await p.fill("#gameName", "Bộ lớp 8A");
  await p.screenshot({ path: "tests/bank.png" });
  await act("edit");
  await p.fill("dialog [name=text]", "Câu đã sửa, lớp 8A?");
  await p.click("dialog footer button");
  await act("copy");
  await act("down", 1);
  await act("remove", 2);
  await act("preview");
  assert.match(await p.innerText("#phone"), /8A/);
  assert(!/Đáp án chính xác/.test(await p.innerText("#phone")));
  await p.click("#cancel");
  await act("add");
  await p.fill("dialog [name=topic]", "Kiến thức");
  await p.fill("dialog [name=text]", "Trả lời thử?");
  await p.selectOption("dialog [name=kind]", "short");
  await p.fill("dialog [name=answer]", "12");
  await p.fill("dialog [name=explanation]", "Giải thích");
  await p.fill("dialog [name=focus]", "Ghi nhớ");
  await p.click("dialog footer button");
  await p.getByText("7 cá nhân · 3 Boss").waitFor();
  await act("remove", 4);
  await act("config");
  await p.fill("dialog [name=initial]", "8");
  await p.fill("dialog [name=m0]", "11");
  await p.fill("dialog [name=common0]", "4");
  await p.fill("dialog [name=common1]", "2");
  await p.locator("dialog details summary").click();
  await p.selectOption('dialog [name="0autoHP"]', "0");
  assert.equal(await p.locator('dialog [name="0maxLoss"]').count(), 0);
  await p.fill('dialog [name="0loss"]', "2");
  await p.fill('dialog [name="0hp"]', "75");
  await p.click("dialog footer button");
  await save();
  console.log(
    "PASS teacher gate, edit/add/copy/move/delete/preview and settings",
  );
  const backup = await download("json");
  const game = JSON.parse(readFileSync(backup, "utf8"));
  assert.equal(game.items.length, 27);
  assert.equal(game.config.initial, 8);
  assert.equal(game.config.boss[0].hp, 75);
  assert.equal(game.config.boss[0].autoHP, false);
  assert.equal(
    game.config.boss[0].maxLoss,
    2,
    "legacy saved cap stays in the backup without an obsolete UI control",
  );
  assert.equal(game.config.boss[0].loss, 2);
  for (const [format, op] of [
    ["xlsx", "template"],
    ["csv", "templateCsv"],
  ]) {
    const template = await download(op);
    const data = readFileSync(template);
    assert(data.length > 500);
    const exported = await download(format);
    await upload("replace", exported, "rows." + format);
    await p.getByText(/Đã nhập 27 câu/).waitFor();
    await save();
    const roundtrip = JSON.parse(readFileSync(await download("json"), "utf8"));
    assert.equal(roundtrip.items[0].text, game.items[0].text);
    assert.equal(roundtrip.items.length, 27);
    assert.equal(roundtrip.items[3].image, "/forces.svg");
  }
  await act("back");
  await upload("restore", backup, "copy.json");
  await p.waitForSelector("#gameName");
  await p.fill("#gameName", "Bộ lớp 8B");
  await save();
  await p.reload();
  await login();
  await p.getByText("Bộ lớp 8A", { exact: true }).waitFor();
  await p.getByText("Bộ lớp 8B", { exact: true }).waitFor();
  console.log("PASS Excel and CSV roundtrip, JSON restore, persistence");
  await act("load", 1);
  await act("play");
  await p.waitForSelector("#start");
  const code = await p.innerText("strong");
  const db = new DatabaseSync(file);
  const q = JSON.parse(
    db.prepare("SELECT data FROM quizzes WHERE code=?").get(code).data,
  );
  assert.deepEqual(
    q.bank.map((s) => s.length),
    [9, 9, 9],
  );
  assert.equal(q.config.boss[0].hp, 75);
  const students = await Promise.all(
    ["Ánh", "Bình", "Chi"].map(async (name) => {
      const page = await browser.newPage({
        viewport: { width: 360, height: 800 },
      });
      await page.goto(url + "/play?code=" + code);
      await page.fill("[name=name]", name);
      await page.click("button");
      await page.getByText(/8 đốt/).waitFor();
      return page;
    }),
  );
  await p.click("#start");
  await p.click("[data-op=open]");
  await students[0].getByText("Câu đã sửa, lớp 8A?").waitFor();
  await students[0].getByText(/Câu 1\/6/).waitFor();
  for (const [i, s] of students.slice(0, 2).entries()) {
    await s
      .locator("#response input")
      .nth(i === 0 ? 1 : 0)
      .check();
    await s.click("#response button");
    await s.waitForSelector(".paper");
  }
  await p.click("[data-op=lock]");
  await p.click("[data-op=publish]");
  await students[0]
    .locator("#self")
    .getByText(/12 đốt/)
    .waitFor();
  await students[1].locator("#self").getByText(/6 đốt/).waitFor();
  assert.deepEqual(errors, []);
  db.close();
  console.log(
    "PASS saved room, 6+3, initial length, custom reward and penalty",
  );
} catch (e) {
  if (p) {
    console.error((await p.innerText("body")).slice(-900));
    await p.screenshot({ path: "tests/bank-error.png" });
  }
  throw e;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  for (const suf of ["", "-wal", "-shm"])
    try {
      unlinkSync(file + suf);
    } catch {}
}
