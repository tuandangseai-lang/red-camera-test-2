import { strict as assert } from "node:assert";
import { DatabaseSync } from "node:sqlite";
import { quizzes, view } from "../quiz.ts";
import { sample } from "../library.ts";
import { validate } from "../bank.ts";
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE rooms(code TEXT PRIMARY KEY); INSERT INTO rooms VALUES ('X'); CREATE TABLE players(code TEXT,id TEXT,score INTEGER,length INTEGER); INSERT INTO players VALUES ('X','a',0,5),('X','b',0,5),('X','c',0,5)",
);
const game = quizzes(db);
const read = () => game.read("X");
function act(op, props = {}, role = "host", id = "") {
  return game.apply("X", role, id, { revision: read().revision, op, ...props });
}
const ok = (...args) => assert.equal(act(...args), "");
const scores = () =>
  db
    .prepare("SELECT score FROM players ORDER BY id")
    .all()
    .map((p) => p.score);
game.init("X", [15, 10, 12], sample(true), "legacy");
for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 6; j++) {
    ok("open");
    const q = read();
    assert.equal(q.station, i);
    assert.equal(q.index, j);
    const card = q.bank[i][j];
    const v = view(q, "player", "a");
    assert(!v.feedback && !v.papers && !v.question.answer);
    assert.equal(v.duration, [15, 10, 12][i] * 60000);
    assert(act("grade", { correct: true, id: "b" }, "player", "a"));
    for (const id of ["a", "b", "c"]) {
      if (id === "c" && j === 0) continue;
      const value =
        id === "b" && j === 1
          ? card.options.find((s) => s !== card.answer)
          : j === 3
            ? card.answer + ",0"
            : card.answer;
      ok("submit", { value }, "player", id);
      assert(act("submit", { value }, "player", id));
    }
    assert(!view(read(), "display", "").papers);
    assert(!view(read(), "player", "b").mine.correct);
    ok("lock");
    if (j === 4) {
      assert(act("publish"));
      assert(act("boss"));
      for (const id of ["a", "b", "c"]) ok("grade", { id, correct: true });
    }
    const old = read().revision;
    ok("publish");
    assert(game.apply("X", "host", "", { op: "publish", revision: old }));
    if (j === 0) {
      const before = scores()[0];
      ok("grade", { id: "a", correct: false });
      assert.equal(scores()[0], before - 1);
      ok("grade", { id: "a", correct: true });
      assert.equal(scores()[0], before);
    }
    if (j === 5) {
      assert.equal(view(read(), "player", "a").mine.points, 0);
      assert.equal(view(read(), "player", "b").mine.points, 1);
      assert.equal(view(read(), "player", "c").mine.points, 1);
      assert.deepEqual(
        scores(),
        [7, 7, 7].map((n) => n * (i + 1)),
      );
      ok("boss");
      assert(act("advance"));
      assert(act("begin", { rules: { hp: -1 } }));
      ok("begin", {
        rules: { hp: 100, damage: 10, loss: 1, bonus: 2, seconds: 25 },
      });
      for (let k = 0; k < 3; k++) {
        if (k) {
          ok("next");
          ok("open");
        }
        const turn = read();
        assert.equal(turn.index, k + 6);
        assert.equal(view(turn, "display", "").duration, 25000);
        const key = turn.bank[i][6 + k].answer;
        for (const id of ["a", "b", "c"])
          ok("submit", { value: key }, "player", id);
        ok("lock");
        ok("publish");
        assert.equal(read().battles[i].hp, 100 - 30 * (k + 1));
        assert(act("grade", { id: "a", correct: false }));
        if (k < 2) assert(act("advance"));
      }
      ok("advance");
    } else ok("next");
  }
}
assert.equal(read().step, "done");
assert.equal(view(read(), "host", "").wins, 0);
assert.equal(read().answers.filter((a) => a.a).length, 27);
assert(
  db
    .prepare("SELECT length FROM players")
    .all()
    .every((p) => p.length === 26),
);
console.log(
  "PASS 18 questions, 3 stations, recovery, replay, privacy, grading, adjustments, final lengths",
);
game.init("X", [1, 1, 1], sample(true), "legacy");
ok("open");
ok("submit", { value: "Lực kế" }, "player", "a");
const now = Date.now;
Date.now = () => read().end + 5;
assert(game.expire("X"));
assert(act("submit", { value: "Lực kế" }, "player", "b"));
assert(act("next"));
ok("publish");
assert.equal(scores()[0], 22);
assert(act("next"));
ok("boss");
Date.now = now;
console.log(
  "PASS timeout preserves submitted work and locks remaining questions",
);
ok("begin");
for (let k = 0; k < 3; k++) {
  if (k) {
    ok("next");
    ok("open");
  }
  const q = read();
  const card = q.bank[0][k + 6];
  for (const id of ["a", "b", "c"])
    ok(
      "submit",
      { value: k === 2 && id === "b" ? "999" : card.answer },
      "player",
      id,
    );
  ok("lock");
  ok("publish");
  assert.equal(read().battles[0].hp, k === 0 ? 30 : 0);
  assert(act("publish"));
  if (k < 2) {
    assert(act("advance"));
    assert.deepEqual(scores(), [22, 21, 21]);
  }
}
assert.deepEqual(scores(), [24, 22, 23]);
assert.equal(read().battles[0].last.before, 0);
assert.equal(read().battles[0].last.losses.b, 1);
ok("advance");
assert.deepEqual(scores(), [24, 22, 23]);
assert.equal(read().answers[20].b.value, "999");
console.log(
  "PASS default early defeat, finishing blow, individual penalty, one team bonus, retained history",
);
ok("open");
Date.now = () => read().end + 5;
game.expire("X");
Date.now = now;
ok("publish");
ok("boss");
ok("begin", { rules: { hp: 1, damage: 9, loss: 20, bonus: 3, seconds: 10 } });
for (let i = 0; i < 3; i++) {
  if (i) {
    ok("next");
    ok("open");
  }
  const card = read().bank[1][6 + i];
  ok(
    "submit",
    { value: card.options?.find((o) => o !== card.answer) ?? "999" },
    "player",
    "a",
  );
  if (i === 2) ok("submit", { value: card.answer }, "player", "b");
  Date.now = () => read().end + 5;
  assert(game.expire("X"));
  Date.now = now;
  assert(act("submit", { value: card.answer }, "player", "c"));
  ok("publish");
}
assert.equal(read().battles[1].hp, 0);
assert.equal(
  db.prepare("SELECT length FROM players WHERE id='a'").get().length,
  4,
);
assert.deepEqual(scores(), [-1, 25, 26]);
console.log(
  "PASS clock, custom settings, length floor, no cross-penalty, unanswered neutral",
);
const custom = sample(false);
assert.equal(validate(custom, true), "");
custom.items.splice(1, 0, structuredClone(custom.items[0]));
custom.items.splice(15, 1);
custom.items.push({ ...custom.items.at(-1) });
assert.equal(validate(custom, true), "");
game.init("X", custom.config.minutes, custom, "legacy");
for (let s = 0; s < 3; s++) {
  const personal = [6, 5, 5][s],
    boss = [3, 2, 4][s];
  for (let i = 0; i < personal + boss; i++) {
    if (i === personal) {
      ok("boss");
      ok("begin");
    } else {
      if (i) ok("next");
      ok("open");
    }
    const q = read(),
      v = view(q, "host", "");
    assert.equal(v.personal, personal);
    assert.equal(v.total, personal + boss);
    ok("submit", { value: q.bank[s][i].answer }, "player", "a");
    ok("lock");
    ok("publish");
  }
  ok("advance");
}
assert.equal(read().step, "done");
assert.equal(read().answers.filter((a) => a.a).length, 25);
console.log(
  "PASS independent station sizes and unique answer history across variable Boss rounds",
);
