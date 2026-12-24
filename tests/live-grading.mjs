import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { quizzes, view } from "../quiz.ts";
import { offset, reconcileStation } from "../station-flow.ts";
import { sample } from "../library.ts";

const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE rooms(code TEXT PRIMARY KEY); INSERT INTO rooms VALUES ('GRADE'); CREATE TABLE players(code TEXT,id TEXT,score INTEGER,length INTEGER); INSERT INTO players VALUES ('GRADE','a',0,5),('GRADE','b',0,5),('GRADE','c',0,1)",
);
const game = quizzes(db),
  source = sample();
const common = source.items.filter(
  (c) => c.subject === 0 && c.role === "common",
);
common[0].kind = "essay";
delete common[0].options;
source.config.points.common = [1, 2];
game.init("GRADE", [15, 15, 15], source);
const read = () => game.read("GRADE");
const length = (id) =>
  Number(db.prepare("SELECT length FROM players WHERE id=?").get(id).length);
const act = (op, props = {}, role = "host", id = "") =>
  game.apply("GRADE", role, id, { op, revision: read().revision, ...props });
const ok = (...args) => assert.equal(act(...args), "");
const card = (i) => read().bank[0][i];
const submit = (id, i, value) =>
  ok("station:submit", { target: i, value }, "player", id);
const choose = (id, i) => ok("station:choose", { target: i }, "player", id);
const paper = (i, id) => read().answers[offset(read(), 0, i)][id];
ok("station:start");
for (const id of ["a", "b", "c"]) {
  submit(id, 0, "Bài giải thích cần cô chấm");
  for (const i of [1, 2])
    submit(
      id,
      i,
      id === "c"
        ? (card(i).options?.find((v) => v !== card(i).answer) ?? "999")
        : card(i).answer,
    );
  choose(id, 5);
  submit(id, 5, card(5).answer);
}
choose("a", 4);
submit("a", 4, "Bài thử thách giải thích");
assert.deepEqual(
  ["a", "b", "c"].map(length),
  [5, 5, 1],
  "working answers never change official length",
);
assert.equal(
  view(read(), "host", "").stationTask.papers,
  undefined,
  "no host solutions while class works",
);

db.exec(
  "CREATE TRIGGER fail_close BEFORE UPDATE ON players WHEN NEW.id='b' BEGIN SELECT RAISE(ABORT,'close rollback'); END",
);
assert.throws(() => act("station:close"), /close rollback/);
assert.equal(read().stationRuns[0].phase, "working");
assert.deepEqual(["a", "b", "c"].map(length), [5, 5, 1]);
assert.equal(paper(1, "a").points, 0);
db.exec("DROP TRIGGER fail_close");
ok("station:close");
assert.deepEqual(
  ["a", "b", "c"].map(length),
  [7, 7, 2],
  "objective awards apply once on close and respect floor",
);
assert.equal(
  paper(5, "a").points,
  0,
  "pending common is not a confirmed recovery prerequisite",
);
assert.equal(paper(5, "c").points, 1, "known wrong common enables recovery");
assert.ok(act("station:score"), "manual papers block finalization");

ok("station:grade", { target: 0, id: "a", correct: true });
assert.equal(
  length("a"),
  8,
  "manual click changes official length immediately",
);
ok("station:grade", { target: 0, id: "a", correct: true });
assert.equal(length("a"), 8, "repeated click cannot award twice");
ok("station:grade", { target: 0, id: "b", correct: false });
assert.equal(
  length("b"),
  6,
  "wrong manual applies configured loss and eligible recovery together",
);
assert.equal(paper(5, "b").points, 1);
ok("station:grade", { target: 0, id: "b", correct: true });
assert.equal(
  length("b"),
  8,
  "correction refunds loss and withdraws ineligible recovery",
);
assert.equal(paper(5, "b").points, 0);
ok("station:grade", { target: 0, id: "c", correct: true });
assert.equal(
  length("c"),
  3,
  "floor-clamped objective losses are not charged again after a later reward",
);

db.exec("UPDATE players SET length=5,score=0 WHERE id='a'");
ok("station:grade", { target: 0, id: "a", correct: true });
assert.equal(
  length("a"),
  5,
  "paid answers do not restore accumulated length after explicit exit reset",
);
const q = read();
reconcileStation(db, "GRADE", q);
assert.equal(length("a"), 5, "unchanged reconciliation preserves exit reset");

db.exec(
  "CREATE TRIGGER fail_grade BEFORE UPDATE ON players WHEN NEW.id='a' BEGIN SELECT RAISE(ABORT,'grade rollback'); END",
);
assert.throws(
  () => act("station:grade", { target: 4, id: "a", correct: true }),
  /grade rollback/,
);
assert.equal(paper(4, "a").correct, null);
assert.equal(length("a"), 5);
db.exec("DROP TRIGGER fail_grade");
ok("station:grade", { target: 4, id: "a", correct: true });
assert.equal(
  length("a"),
  7,
  "new pending work can earn after reset without replaying past awards",
);
ok("station:score");
assert.equal(length("a"), 7, "finalizing never repeats already paid awards");
ok("station:grade", { target: 4, id: "a", correct: false });
assert.equal(
  length("a"),
  5,
  "teacher may correct a finalized station before Boss starts",
);
assert.ok(act("station:score"), "finalization cannot replay");
assert.ok(
  act("station:grade", { target: 4, id: "a", correct: true }, "player", "b"),
  "students cannot grade",
);
ok("station:show", { field: "all" });
const hidden = view(read(), "host", "").stationTask.papers;
assert.ok(
  hidden.every(
    (p) =>
      p.answer === undefined &&
      p.explanation === undefined &&
      p.focus === undefined,
  ),
  "hiding solutions also hides the projected teacher view",
);
db.close();
console.log(
  "PASS immediate station grading, direct recovery recomputation, floor ledger, atomic close/grade rollback, exit reset preservation, finalization once and projected answer privacy",
);
