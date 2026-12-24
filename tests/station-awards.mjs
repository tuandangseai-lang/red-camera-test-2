import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { quizzes, view } from "../quiz.ts";
import { sample } from "../library.ts";
import { buildReport } from "../report.ts";

const db = new DatabaseSync(":memory:");
db.exec(`
  CREATE TABLE rooms(code TEXT PRIMARY KEY);
  CREATE TABLE players(id TEXT PRIMARY KEY,code TEXT,name TEXT,skin INTEGER DEFAULT 0,score INTEGER DEFAULT 0,length INTEGER DEFAULT 5,active INTEGER DEFAULT 1);
  INSERT INTO rooms VALUES ('WIN'),('LOSS');
  INSERT INTO players(id,code,name,length) VALUES ('wa','WIN','An',5),('wb','WIN','Bình',5),('wc','WIN','Chi',5),('la','LOSS','An',12),('lb','LOSS','Bình',12),('lc','LOSS','Chi',12);
`);
const engine = quizzes(db);
const read = (code) => engine.read(code);
const people = (code) =>
  db
    .prepare(
      "SELECT id,name,skin,score,length FROM players WHERE code=? ORDER BY id",
    )
    .all(code);
const lengths = (code) => people(code).map((p) => p.length);
const action = (code, op, props = {}, role = "host", id = "") =>
  engine.apply(
    code,
    role,
    id,
    { op, revision: read(code).revision, ...props },
    people(code).map((p) => p.id),
  );
const ok = (...args) => assert.equal(action(...args), "", args[1]);
const wrong = (card) =>
  card.options?.find((value) => value !== card.answer) ??
  (card.answer === "999" ? "998" : "999");
function prepareStation(code) {
  ok(code, "station:start");
  ok(code, "station:close");
  ok(code, "station:score");
  assert.ok(
    action(code, "finish-stations"),
    "cannot complete an unfinished Boss",
  );
  ok(code, "station:boss");
  assert.equal(read(code).step, "open");
}
function submitBoss(code, id, correct) {
  const q = read(code),
    card = q.bank[q.station][q.index];
  ok(
    code,
    "submit",
    { value: correct ? card.answer : wrong(card) },
    "player",
    id,
  );
}
function ceremony(code) {
  const q = read(code);
  return q.ceremonies?.[String(q.station)];
}
try {
  const win = sample();
  win.config.boss[0] = { ...win.config.boss[0], autoHP: false, hp: 10 };
  win.config.boss[1] = { ...win.config.boss[1], autoHP: false, hp: 20 };
  engine.init("WIN", [1, 1, 1], win);
  prepareStation("WIN");
  const firstBattle = structuredClone(read("WIN").battles[0]);
  assert.equal(firstBattle.initialHp, 10);
  assert.equal(ceremony("WIN"), undefined);
  assert.equal(
    view(read("WIN"), "host", "").feedback,
    undefined,
    "projected teacher screen must not reveal a live Boss answer",
  );
  for (let turn = 0; turn < 3; turn++) {
    submitBoss("WIN", "wa", true);
    submitBoss("WIN", "wb", true);
    ok("WIN", "technical", { id: "wc" });
    if (turn < 2) {
      ok("WIN", "lock");
      assert.equal(read("WIN").battles[0].hp, 0);
      assert.equal(
        ceremony("WIN"),
        undefined,
        "defeating Boss early does not award a partial station",
      );
      assert.deepEqual(
        lengths("WIN"),
        [5, 5, 5],
        "victory bonus waits for all three questions",
      );
      assert.equal(view(read("WIN"), "player", "wa").stationResult, undefined);
      ok("WIN", "next");
    } else {
      db.exec(
        `CREATE TRIGGER fail_ceremony_save BEFORE INSERT ON quizzes WHEN NEW.code='WIN' AND json_type(NEW.data,'$.ceremonies."0"') IS NOT NULL BEGIN SELECT RAISE(ABORT,'ceremony rollback'); END`,
      );
      assert.throws(() => action("WIN", "lock"), /ceremony rollback/);
      assert.equal(read("WIN").step, "locked");
      assert.equal(ceremony("WIN"), undefined);
      assert.deepEqual(lengths("WIN"), [5, 5, 5]);
      db.exec("DROP TRIGGER fail_ceremony_save");
      ok("WIN", "publish");
    }
  }
  const result = structuredClone(ceremony("WIN"));
  assert.equal(result.won, true);
  assert.equal(result.title, "Vật lí");
  assert.deepEqual(
    result.players.map((p) => [
      p.id,
      p.length,
      p.rank,
      p.damage,
      p.warrior,
      p.king,
    ]),
    [
      ["wa", 7, 1, 30, true, true],
      ["wb", 7, 1, 30, true, true],
      ["wc", 7, 1, 0, false, true],
    ],
  );
  assert.deepEqual(read("WIN").completedStations, [0]);
  for (const role of ["host", "display", "player"])
    assert.deepEqual(view(read("WIN"), role, "wa").stationResult, result);
  assert.ok(action("WIN", "publish"));
  assert.ok(action("WIN", "advance", {}, "player", "wa"));
  assert.deepEqual(lengths("WIN"), [7, 7, 7]);
  assert.deepEqual(
    ceremony("WIN"),
    result,
    "duplicate actions cannot award again",
  );
  const answerHistory = structuredClone(read("WIN").answers);
  ok("WIN", "advance");
  assert.equal(read("WIN").station, 1);
  assert.equal(read("WIN").stationRuns[1].phase, "ready");
  assert.equal(read("WIN").battles[1], undefined);
  assert.deepEqual(lengths("WIN"), [7, 7, 7]);
  assert.deepEqual(read("WIN").answers, answerHistory);
  assert.deepEqual(read("WIN").ceremonies[0], result);
  assert.equal(view(read("WIN"), "host", "").stationResult, undefined);
  prepareStation("WIN");
  const nextBattle = read("WIN").battles[1];
  assert.equal(nextBattle.initialHp, 20);
  assert.equal(nextBattle.hp, 20);
  assert.deepEqual(Object.values(nextBattle.lossUsed), [0, 0, 0]);
  assert.deepEqual(Object.values(nextBattle.wrongCounts), [0, 0, 0]);
  assert.equal(nextBattle.resolvedQuestions, 0);
  assert.equal(nextBattle.last, undefined);
  assert.equal(nextBattle.rewarded, false);
  assert.deepEqual(
    lengths("WIN"),
    [7, 7, 7],
    "continuing must not reset snakes to five segments",
  );

  const loss = sample();
  loss.config.boss[0] = { ...loss.config.boss[0], autoHP: false, hp: 90 };
  engine.init("LOSS", [1, 1, 1], loss);
  prepareStation("LOSS");
  for (let turn = 0; turn < 3; turn++) {
    submitBoss("LOSS", "la", turn === 0);
    submitBoss("LOSS", "lb", false);
    submitBoss("LOSS", "lc", false);
    ok("LOSS", "lock");
    if (turn < 2) ok("LOSS", "next");
  }
  const failed = ceremony("LOSS");
  assert.equal(failed.won, false);
  assert.ok(
    failed.players.every((p) => !p.warrior),
    "damage does not earn a warrior title when Boss survives",
  );
  assert.equal(failed.players.find((p) => p.id === "la").damage, 10);
  assert.deepEqual(
    failed.players.filter((p) => p.king).map((p) => p.id),
    ["la"],
  );
  assert.deepEqual(
    lengths("LOSS"),
    [9, 6, 6],
    "wrong answer losses escalate one, two and three segments",
  );
  assert.deepEqual(
    failed.players.map((p) => p.length),
    lengths("LOSS"),
  );
  assert.deepEqual(read("LOSS").battles[0].wrongCounts, {
    la: 2,
    lb: 3,
    lc: 3,
  });
  assert.equal(read("LOSS").battles[0].resolvedQuestions, 3);
  ok("LOSS", "technical", { id: "lb" });
  assert.deepEqual(
    lengths("LOSS"),
    [9, 9, 6],
    "late technical exemption refunds only the last three-segment penalty",
  );
  assert.deepEqual(
    ceremony("LOSS")
      .players.filter((p) => p.king)
      .map((p) => p.id),
    ["la", "lb"],
    "late correction updates tied station winners",
  );
  assert.deepEqual(
    ceremony("LOSS").players.map((p) => p.length),
    lengths("LOSS"),
  );
  assert.equal(read("LOSS").battles[0].wrongCounts.lb, 2);
  assert.equal(read("LOSS").battles[0].lossUsed.lb, 3);
  assert.ok(action("LOSS", "technical", { id: "lb" }));
  assert.deepEqual(lengths("LOSS"), [9, 9, 6]);
  ok("LOSS", "finish-stations");
  assert.equal(read("LOSS").step, "done");
  assert.deepEqual(read("LOSS").completedStations, [0]);
  assert.equal(read("LOSS").battles[1], undefined);
  assert.deepEqual(lengths("LOSS"), [9, 9, 6]);
  assert.ok(action("LOSS", "finish-stations"));
  const report = buildReport("LOSS", read("LOSS"), people("LOSS"), true, "");
  assert.equal(
    report.players.find((p) => p.id === "la").metrics.firstTotal,
    8,
    "summary excludes future unplayed stations",
  );
  assert.ok(
    report.questions.every((q) => q.station === 0),
    "teacher report contains played stations only",
  );
  assert.equal(
    report.players.find((p) => p.id === "lb").metrics.firstTotal,
    7,
    "technical exemption is excluded from original accuracy",
  );
  assert.equal(
    report.questions.find((q) => q.station === 0 && q.index === 8).technical,
    1,
  );
  console.log(
    "PASS per-station session ceremonies, contribution-only warriors, tied kings after final bonus and late exemption, award/score rollback and replay guard, retained lengths/history, fresh next Boss and early session summary.",
  );
} finally {
  db.close();
}
