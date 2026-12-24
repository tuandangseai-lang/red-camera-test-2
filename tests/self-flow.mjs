import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { quizzes, view } from "../quiz.ts";
import { offset } from "../station-flow.ts";
import { sample } from "../library.ts";

const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE rooms(code TEXT PRIMARY KEY); INSERT INTO rooms VALUES ('SELF'); CREATE TABLE players(code TEXT,id TEXT,score INTEGER,length INTEGER); INSERT INTO players VALUES ('SELF','a',0,5),('SELF','b',0,5),('SELF','c',0,5)",
);
let game = quizzes(db);
const read = () => game.read("SELF");
const run = () => read().stationRuns[read().station];
const card = (index) => read().bank[read().station][index];
const scores = () =>
  db
    .prepare("SELECT length FROM players WHERE code='SELF' ORDER BY id")
    .all()
    .map((p) => p.length);
const action = (op, props = {}, role = "host", id = "", online) =>
  game.apply(
    "SELF",
    role,
    id,
    { op, revision: read().revision, ...props },
    online,
  );
const ok = (...args) => assert.equal(action(...args), "", args[0]);
const wrong = (c) =>
  c.options?.find((v) => v !== c.answer) ??
  (c.answer === "999" ? "998" : "999");
const submit = (id, target, correct = true) =>
  ok(
    "station:submit",
    { target, value: correct ? card(target).answer : wrong(card(target)) },
    "player",
    id,
  );
const choose = (id, target) => ok("station:choose", { target }, "player", id);
const skip = (id, target) => ok("station:skip", { target }, "player", id);
const hidden = (id) => {
  const v = view(read(), "player", id);
  assert.equal(v.feedback, undefined);
  assert.equal(v.papers, undefined);
  assert.equal(v.stationTask.items, undefined);
  assert.ok(!v.question || !("answer" in v.question));
  assert.ok(!v.mine || !("correct" in v.mine));
};
const source = sample();
assert.equal(source.items.length, 27);
for (const c of source.items) if (c.role === "common") c.seconds = 10;
for (const r of source.config.boss) r.seconds = 5;
const originalNow = Date.now;
let clock = originalNow();
Date.now = () => clock;
try {
  game.init("SELF", [1, 1, 1], source);
  assert.equal(run().phase, "ready");
  assert.ok(action("station:start", {}, "player", "a"));
  ok("station:start");
  assert.equal(run().phase, "working");
  assert.equal(Object.keys(run().sessions).length, 3);
  assert.deepEqual(
    Object.values(run().sessions).map((s) => s.active),
    [0, 0, 0],
  );
  assert.ok(action("station:choose", { target: 3 }, "player", "a"));
  assert.ok(action("station:skip", { target: 0 }, "player", "a"));
  assert.ok(
    action(
      "station:submit",
      { target: 1, value: card(1).answer },
      "player",
      "a",
    ),
  );
  assert.ok(action("station:score", {}, "player", "a"));
  for (const id of ["a", "b"]) {
    for (let i = 0; i < 3; i++) {
      const revision = read().revision;
      submit(id, i, !(id === "b" && i === 0));
      assert.equal(
        read().revision,
        revision,
        "student submissions must not invalidate peers",
      );
      assert.ok(
        action(
          "station:submit",
          { target: i, value: card(i).answer },
          "player",
          id,
        ),
      );
      hidden(id);
    }
    assert.equal(view(read(), "player", id).stationTask.mandatoryDone, 3);
    assert.equal(view(read(), "player", id).stationTask.options.length, 3);
  }
  for (const i of [3, 4, 5]) {
    choose("a", i);
    submit("a", i);
  }
  skip("b", 3);
  skip("b", 4);
  choose("b", 5);
  submit("b", 5);
  const end = run().end,
    firstTaskEnd = run().sessions.c.taskEnd;
  game = quizzes(db); // A new service reads persisted progress, as after host/backend reload.
  assert.equal(run().end, end);
  assert.equal(run().sessions.c.taskEnd, firstTaskEnd);
  clock = firstTaskEnd + 1;
  assert.equal(game.expire("SELF"), true);
  assert.equal(run().sessions.c.active, 1);
  assert.deepEqual(run().sessions.c.timedOut, [0]);
  submit("c", 1);
  submit("c", 2);
  choose("c", 3);
  submit("c", 3, false);
  skip("c", 4);
  choose("c", 5);
  submit("c", 5);
  assert.deepEqual(
    scores(),
    [5, 5, 5],
    "no score changes during individual work",
  );
  hidden("a");
  hidden("b");
  hidden("c");
  assert.equal(view(read(), "display", "").stationTask.papers, undefined);
  assert.equal(view(read(), "host", "").stationTask.papers, undefined);
  assert.equal(
    view(read(), "host", "").feedback,
    undefined,
    "the projected teacher screen must not reveal solutions while students work",
  );
  assert.ok(action("station:score"));
  db.exec(
    "CREATE TRIGGER fail_self_close BEFORE UPDATE ON players WHEN NEW.id='b' BEGIN SELECT RAISE(ABORT,'test close rollback'); END",
  );
  assert.throws(() => action("station:close"), /test close rollback/);
  assert.deepEqual(scores(), [5, 5, 5]);
  assert.equal(run().phase, "working");
  assert.equal(read().answers[offset(read(), 0, 0)].a.points, 0);
  db.exec("DROP TRIGGER fail_self_close");
  ok("station:close");
  assert.equal(run().phase, "review");
  assert.deepEqual(
    scores(),
    [10, 8, 8],
    "automatic results update official lengths immediately at review",
  );
  assert.ok(
    action(
      "station:submit",
      { target: 5, value: card(5).answer },
      "player",
      "c",
    ),
  );
  assert.equal(view(read(), "player", "a").stationTask.items.length, 6);
  assert.equal(
    view(read(), "player", "a").stationTask.items[0].mine.correct,
    true,
  );
  assert.equal(
    view(read(), "player", "a").stationTask.items[0].answer,
    card(0).answer,
  );
  assert.ok(!JSON.stringify(view(read(), "player", "b")).includes('"answers"'));
  const displayReview = view(read(), "display", "").stationTask.papers;
  assert.ok(displayReview.every((p) => Object.keys(p.answers).length === 0));
  assert.ok(action("station:score"), "essay must block whole-station scoring");
  assert.ok(action("station:boss"));
  assert.ok(
    action(
      "station:grade",
      { target: 4, id: "a", correct: true },
      "player",
      "b",
    ),
  );
  db.exec(
    "CREATE TRIGGER fail_self_grade BEFORE UPDATE ON players WHEN NEW.id='a' BEGIN SELECT RAISE(ABORT,'test grade rollback'); END",
  );
  assert.throws(
    () => action("station:grade", { target: 4, id: "a", correct: true }),
    /test grade rollback/,
  );
  assert.deepEqual(scores(), [10, 8, 8]);
  assert.equal(read().answers[offset(read(), 0, 4)].a.correct, null);
  db.exec("DROP TRIGGER fail_self_grade");
  ok("station:grade", { target: 4, id: "a", correct: true });
  assert.deepEqual(
    scores(),
    [12, 8, 8],
    "manual grade updates lengths without a second scoring click",
  );
  ok("station:grade", { target: 4, id: "a", correct: true });
  assert.deepEqual(
    scores(),
    [12, 8, 8],
    "repeated grade cannot duplicate awards",
  );
  ok("station:show", { field: "all" });
  assert.equal(
    view(read(), "player", "a").stationTask.items[0].answer,
    undefined,
  );
  assert.ok(
    view(read(), "host", "").stationTask.papers.every(
      (p) =>
        p.answer === undefined &&
        p.explanation === undefined &&
        p.focus === undefined,
    ),
    "hidden review solutions are hidden on the teacher's projected screen too",
  );
  ok("station:show", { field: "all" });
  ok("station:score");
  assert.equal(run().phase, "scored");
  assert.deepEqual(scores(), [12, 8, 8]);
  const q = read(),
    recovery = q.answers[offset(q, 0, 5)];
  assert.equal(recovery.a.points, 0);
  assert.equal(recovery.b.points, 1);
  assert.equal(recovery.c.points, 1);
  assert.equal(q.answers[offset(q, 0, 0)].b.correct, false);
  assert.equal(q.answers[offset(q, 0, 0)].c, undefined);
  assert.ok(action("station:score"));
  assert.deepEqual(scores(), [12, 8, 8]);

  ok("station:boss", {}, "host", "", ["a", "b", "c"]);
  assert.equal(read().step, "open");
  assert.equal(read().battles[0].priorPossible, 12);
  assert.equal(read().battles[0].priorCorrect, 9);
  assert.equal(read().battles[0].initialHp, 60);
  assert.deepEqual(read().battles[0].roster, ["a", "b", "c"]);
  db.prepare("INSERT INTO players VALUES ('SELF','outsider',0,5)").run();
  assert.ok(action("submit", { value: card(6).answer }, "player", "outsider"));
  db.prepare("DELETE FROM players WHERE id='outsider'").run();
  const historyBeforeBoss = structuredClone(read().answers.slice(0, 18));
  for (let turn = 0; turn < 3; turn++) {
    if (turn) ok("next");
    const c = card(read().index);
    assert.equal(read().step, "open");
    const hostOpen = view(read(), "host", "");
    assert.equal(
      hostOpen.feedback,
      undefined,
      "Boss answer and explanation stay hidden before responses close",
    );
    assert.equal(hostOpen.papers, undefined);
    assert.ok(!("answer" in hostOpen.question));
    for (const id of ["a", "b", "c"]) {
      if (turn === 2 && id === "c") continue;
      ok(
        "submit",
        { value: turn === 2 && id === "a" ? wrong(c) : c.answer },
        "player",
        id,
      );
      assert.ok(action("submit", { value: c.answer }, "player", id));
    }
    if (turn === 2) ok("technical", { id: "c" });
    if (turn === 1) {
      clock = read().end + 1;
      assert.equal(game.expire("SELF"), true);
    } else ok("lock");
    assert.equal(
      read().step,
      "result",
      "close/timeout publishes objective Boss answers once",
    );
    assert.equal(read().battles[0].hp, turn === 0 ? 30 : 0);
    assert.equal(read().battles[0].initialHp, 60);
    assert.ok(view(read(), "player", "a").feedback.answer);
    assert.ok(action("publish"));
    if (turn < 2) assert.deepEqual(scores(), [12, 8, 8]);
  }
  assert.deepEqual(scores(), [13, 10, 10]);
  assert.equal(read().battles[0].rewarded, true);
  ok("technical", { id: "a" });
  assert.deepEqual(
    scores(),
    [14, 10, 10],
    "late technical exemption refunds only own penalty",
  );
  assert.ok(action("technical", { id: "a" }));
  assert.deepEqual(read().answers.slice(0, 18), historyBeforeBoss);
  ok("advance");
  assert.equal(read().station, 1);
  assert.deepEqual(scores(), [14, 10, 10]);

  // Entire station timeout locks all unfinished work; a losing Boss still advances.
  ok("station:start");
  const secondEnd = run().end;
  game = quizzes(db);
  assert.equal(run().end, secondEnd);
  clock = secondEnd + 1;
  assert.equal(game.expire("SELF"), true);
  assert.equal(run().phase, "review");
  assert.ok(
    Object.values(run().sessions).every((s) => s.timedOut.length === 3),
  );
  assert.ok(action("station:choose", { target: 3 }, "player", "a"));
  ok("station:score");
  ok("station:boss", {}, "host", "", ["a", "b", "c"]);
  assert.equal(read().battles[1].priorPossible, 9);
  assert.equal(read().battles[1].initialHp, 50);
  for (let turn = 0; turn < 3; turn++) {
    if (turn) ok("next");
    const c = card(read().index);
    for (const id of ["a", "b", "c"])
      ok("submit", { value: wrong(c) }, "player", id);
    ok("lock");
    assert.equal(read().step, "result");
    assert.equal(read().battles[1].hp, 50);
  }
  assert.deepEqual(scores(), [8, 4, 4]);
  assert.deepEqual(read().battles[1].lossUsed, { a: 6, b: 6, c: 6 });
  assert.deepEqual(read().battles[1].wrongCounts, { a: 3, b: 3, c: 3 });
  assert.deepEqual(read().battles[1].defeated, ["a", "b", "c"]);
  assert.equal(read().battles[1].rewarded, false);
  ok("advance");
  assert.equal(read().station, 2);
  ok("station:start");
  ok("station:close");
  ok("station:score");
  ok("station:boss", {}, "host", "", ["a", "b", "c"]);
  assert.deepEqual(
    scores(),
    [8, 4, 4],
    "returning at the next station preserves remaining lengths",
  );
  assert.deepEqual(read().battles[2].wrongCounts, { a: 0, b: 0, c: 0 });
  assert.deepEqual(read().battles[2].defeated, []);
  for (let turn = 0; turn < 3; turn++) {
    if (turn) ok("next");
    for (const id of ["a", "b", "c"])
      ok("submit", { value: card(read().index).answer }, "player", id);
    ok("lock");
  }
  ok("advance");
  assert.equal(read().step, "done");
  assert.deepEqual(scores(), [10, 6, 6]);
  assert.equal(read().battles.filter((b) => b.hp === 0).length, 2);
  assert.equal(read().answers[offset(read(), 0, 0)].b.correct, false);
  console.log(
    "PASS self station flow: independent required questions, optional choose/skip, projected answer privacy, timers/reload, immediate grading, recovery eligibility, rollback, dynamic Boss, technical exemptions, progressive penalties, defeated state, return next station, history across all 3 stations.",
  );
} finally {
  Date.now = originalNow;
  db.close();
}
