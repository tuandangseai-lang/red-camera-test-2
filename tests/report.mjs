import assert from "node:assert/strict";
import { buildReport, entries } from "../report.ts";
import { sample } from "../library.ts";

const game = sample();
const bank = [0, 1, 2].map((station) =>
  ["common", "challenge", "recovery", "boss"].map((role) =>
    game.items.find((c) => c.subject === station && c.role === role),
  ),
);
const config = structuredClone(game.config);
config.points.recovery = [0, 0];
const q = {
  bank,
  config,
  battles: config.boss.map((rules) => ({ rules, hp: 0 })),
  answers: Array.from({ length: 12 }, () => ({})),
  reviews: [],
  rounds: {},
};
const roster = [
  { id: "a", name: "An", skin: 0, length: 12, score: 7 },
  { id: "b", name: "Bình", skin: 1, length: 12, score: 7 },
  { id: "c", name: "Chi", skin: 2, length: 8, score: 3 },
];
const indexed = entries(q);
assert.deepEqual(
  indexed.map((e) => e.ordinal),
  [0, 1, 2, 9, 3, 4, 5, 10, 6, 7, 8, 11],
);
for (const e of indexed)
  for (const id of ["a", "b"])
    q.answers[e.ordinal][id] = {
      value: "PRIVATE-" + id + "-" + e.ordinal,
      correct: true,
      points:
        e.item.role === "challenge" ? 2 : e.item.role === "common" ? 1 : 0,
    };
q.answers[0].a.correct = false;
q.answers[0].a.points = 0;
q.answers[0].a.submittedAt = 100;
q.answers[0].a.assessedAt = 200;
q.answers[0].a.assessments = [{ correct: false, at: 200 }];
delete q.answers[1].b;
q.answers[9].b.correct = false;
q.answers[9].b.points = -1;
q.rounds["9"] = { publishedAt: 500, lengths: { a: 9, b: 8, c: 5 } };
q.reviews.push({
  id: "review-1",
  station: 0,
  index: 0,
  step: "result",
  end: 0,
  expired: false,
  shown: [],
  seconds: 60,
  answers: { a: { value: "Corrected", correct: true, points: 0 } },
});
q.reviews.push({
  id: "review-2",
  station: 0,
  index: 3,
  step: "result",
  end: 0,
  expired: false,
  shown: [],
  seconds: 60,
  answers: { b: { value: "Corrected Boss", correct: true, points: 0 } },
});
const before = JSON.stringify(q);
const report = buildReport("ABC123", q, roster, true, "");
assert.equal(JSON.stringify(q), before);
assert.deepEqual(
  report.players.map((p) => p.rank),
  [1, 1, 3],
);
assert.deepEqual(report.awards, {
  hunter: ["a", "b"],
  progress: ["a"],
  accuracy: ["a"],
});
const a = report.players.find((p) => p.id === "a"),
  b = report.players.find((p) => p.id === "b"),
  c = report.players.find((p) => p.id === "c");
assert.deepEqual(a.metrics, {
  firstCorrect: 8,
  firstTotal: 9,
  wrong: 1,
  missed: 0,
  pending: 0,
  recoveryCorrect: 3,
  recoveryEarned: 1,
  challengeCorrect: 3,
  challengeTotal: 3,
  bossDamage: 30,
  reviewCorrect: 1,
  reviewTotal: 1,
});
assert.equal(b.metrics.firstCorrect, 7);
assert.equal(b.metrics.missed, 1);
assert.equal(b.metrics.recoveryEarned, 0);
assert.equal(c.metrics.missed, 12);
assert.equal(a.stations[0].finalLength, 9);
assert.equal(a.stations[1].finalLength, undefined);
assert.equal(report.bosses[0].damage, 10);
assert.equal(report.bosses[0].won, true);
const failed = report.questions.find((r) => r.key === 0);
assert.equal(failed.wrong, 1);
assert.equal(failed.answers[0].correct, false);
assert.deepEqual(failed.answers[0].assessments, [{ correct: false, at: 200 }]);
assert.equal(failed.answers[0].reviews[0].correct, true);
assert.equal(failed.answers[0].reviews[0].published, true);
const player = buildReport("ABC123", q, roster, false, "a");
assert(!player.questions);
assert(player.players.find((p) => p.id === "a").metrics);
assert(!player.players.find((p) => p.id === "b").metrics);
assert(!JSON.stringify(player).includes("PRIVATE-"));
const display = buildReport("ABC123", q, roster, false, "");
assert(display.players.every((p) => !p.metrics && !p.stations));
assert(!JSON.stringify(display).includes("PRIVATE-"));

const clean = structuredClone(q);
clean.answers.forEach((group) => {
  delete group.c;
  for (const answer of Object.values(group)) answer.correct = true;
});
clean.answers[1].b = { value: "correct", correct: true, points: 2 };
assert.deepEqual(
  buildReport("ABC123", clean, roster, true, "").awards.accuracy,
  ["a", "b"],
);
assert.deepEqual(
  buildReport("ABC123", clean, roster, true, "").awards.progress,
  [],
);
const technical = structuredClone(q);
technical.answers[9].b.exempt = true;
technical.answers[9].b.points = 0;
const exemptionReport = buildReport("ABC123", technical, roster, true, "");
const exemptPlayer = exemptionReport.players.find((p) => p.id === "b");
assert.equal(exemptPlayer.metrics.firstTotal, b.metrics.firstTotal - 1);
assert.equal(exemptPlayer.metrics.firstCorrect, b.metrics.firstCorrect);
assert.equal(exemptPlayer.metrics.wrong, b.metrics.wrong - 1);
const exemptQuestion = exemptionReport.questions.find((r) => r.key === 9);
assert.equal(exemptQuestion.technical, 1);
assert.equal(
  exemptQuestion.answers.find((a) => a.id === "b").status,
  "technical",
);
console.log(
  "PASS report ranking ties, original/recovery/review separation, technical exemptions, station lengths, Boss finishing damage, privacy and awards",
);
