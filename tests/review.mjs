import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { quizzes, view } from "../quiz.ts";
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE rooms(code TEXT PRIMARY KEY);INSERT INTO rooms VALUES('R');CREATE TABLE players(code TEXT,id TEXT,score INTEGER,length INTEGER);INSERT INTO players VALUES('R','a',0,5)",
);
const game = quizzes(db),
  read = () => game.read("R");
const action = (op, other = {}, role = "host") =>
  game.apply("R", role, role === "player" ? "a" : "", {
    op,
    revision: read().revision,
    ...other,
  });
const ok = (...args) => assert.equal(action(...args), "");
game.init("R", [15, 15, 15], undefined, "legacy");
ok("open");
ok("submit", { value: "Lực kế" }, "player");
ok("lock");
db.exec(
  "CREATE TRIGGER reject_score BEFORE UPDATE OF score ON players BEGIN SELECT RAISE(ABORT,'test write failure');END",
);
assert.throws(() => action("publish"), /test write failure/);
assert.equal(read().step, "locked");
assert.equal(db.prepare("SELECT length FROM players").get().length, 5);
db.exec("DROP TRIGGER reject_score");
ok("publish");
assert.equal(db.prepare("SELECT length FROM players").get().length, 6);
assert(action("publish"));
console.log(
  "PASS failed write rolls back quiz and score together, retry scores once",
);
const q = read();
q.step = "done";
q.end = 0;
q.answers[0].a.correct = false;
db.prepare("UPDATE quizzes SET data=?,deadline=0 WHERE code=?").run(
  JSON.stringify(q),
  "R",
);
const original = JSON.stringify(read().answers);
ok("review:start", { target: 0, seconds: 5 });
assert(action("review:start", { target: 0, seconds: 5 }, "player"));
assert(!view(read(), "player", "a").feedback);
const now = Date.now;
Date.now = () => read().reviews.at(-1).end + 1;
assert(game.expire("R"));
assert(action("review:submit", { value: "Lực kế" }, "player"));
Date.now = now;
assert.equal(view(read(), "display", "").step, "locked");
ok("review:publish");
ok("review:finish");
// Original essay at ordinal 4 must receive a manual assessment.
ok("review:start", { target: 4, seconds: 60 });
ok(
  "review:submit",
  { value: "Áp suất tăng khi diện tích tiếp xúc giảm." },
  "player",
);
ok("review:lock");
assert(action("review:publish"));
assert(action("review:finish"));
ok("review:grade", { id: "a", correct: true });
ok("review:publish");
ok("review:show", { field: "explanation" });
assert(view(read(), "display", "").feedback.explanation);
ok("review:finish");
assert.equal(JSON.stringify(read().answers), original);
assert.equal(db.prepare("SELECT length FROM players").get().length, 6);
assert.equal(read().reviews.length, 2);
console.log(
  "PASS reinforcement timeout, manual grade gate, selective reveal and immutable original history",
);
