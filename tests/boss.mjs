import assert from "node:assert/strict";
import { computeBoss, resolveBoss, validBossRules } from "../boss.ts";
import { defaults } from "../shared.ts";
import { standard, validate } from "../bank.ts";

const paper = (correct, exempt = false) => ({
  value: "Một lượt trả lời",
  correct,
  points: 0,
  exempt,
});
const input = (n, correct, possible = 5 * n, rules = {}) => {
  const roster = Array.from({ length: n }, (_, i) => "p" + i);
  return {
    roster,
    rules: { ...defaults, ...rules },
    possible,
    previous: Array.from({ length: possible }, (_, i) => ({
      id: roster[i % n],
      correct: i < correct,
    })),
  };
};
let cases = 0;

// Every attainable prior result for realistic classes must allow an all-correct win.
for (const n of [1, 2, 3, 5, 10, 30]) {
  for (let correct = 0; correct <= 5 * n; correct++) {
    const args = input(n, correct);
    let battle = computeBoss(args);
    const ratio = correct / (5 * n);
    const required =
      ratio < 0.5
        ? Math.ceil((3 * n * 55) / 100)
        : ratio < 0.8
          ? 2 * n
          : Math.ceil((3 * n * 3) / 4);
    assert.equal(battle.required, required);
    assert.equal(battle.hp, required * 10);
    assert.equal(battle.initialHp, battle.hp);
    assert.equal(battle.ratio, ratio);
    assert.equal(battle.priorCorrect, correct);
    assert.equal(battle.priorPossible, 5 * n);
    const lengths = Object.fromEntries(args.roster.map((id) => [id, 5]));
    const papers = Object.fromEntries(
      args.roster.map((id) => [id, paper(true)]),
    );
    for (let turn = 0; turn < 3; turn++) {
      const result = resolveBoss(battle, papers, lengths, turn === 2);
      for (const id of args.roster) {
        assert.equal(result.deltas[id], turn === 2 ? 2 : 0);
        lengths[id] += result.deltas[id];
      }
      battle = result.battle;
      assert.ok(battle.hp >= 0);
    }
    assert.equal(battle.hp, 0);
    assert.equal(battle.rewarded, true);
    assert.equal(battle.initialHp, required * 10);
    const replay = resolveBoss(battle, papers, lengths, true);
    assert.ok(Object.values(replay.deltas).every((delta) => delta === 0));
    cases++;
  }
}

// Exact thresholds and no prior questions are deterministic.
for (const [correct, expected] of [
  [0, 5],
  [49, 5],
  [50, 6],
  [79, 6],
  [80, 7],
  [100, 7],
]) {
  assert.equal(computeBoss(input(3, correct, 100)).required, expected);
}
assert.equal(computeBoss(input(3, 0, 0)).ratio, 0);
assert.equal(computeBoss(input(3, 0, 0)).hp, 50);

// R ignores any answers from people outside the roster; inputs and snapshot stay independent.
const args = input(3, 6);
args.previous.push({ id: "outside", correct: true });
const original = structuredClone(args);
const snapshot = computeBoss(args);
assert.equal(snapshot.priorCorrect, 6);
assert.deepEqual(args, original);
args.roster.push("newcomer");
args.rules.damage = 50;
assert.deepEqual(snapshot.roster, ["p0", "p1", "p2"]);
assert.equal(snapshot.rules.damage, 10);
const snapshotBefore = structuredClone(snapshot);
const frozen = resolveBoss(
  snapshot,
  { newcomer: paper(true), p0: paper(false) },
  { p0: 5, p1: 5, p2: 5, newcomer: 5 },
  false,
);
assert.equal(frozen.battle.hp, snapshot.hp);
assert.equal(frozen.deltas.newcomer, undefined);
assert.deepEqual(snapshot, snapshotBefore);

// One paper, including a multi-part response, increments the wrong counter only once.
let battle = computeBoss(input(3, 0));
let lengths = { p0: 20, p1: 2, p2: 1 };
for (let turn = 0; turn < 3; turn++) {
  const result = resolveBoss(
    battle,
    { p0: paper(false), p1: paper(false), p2: paper(false) },
    lengths,
    turn === 2,
  );
  assert.equal(result.deltas.p0, -(turn + 1));
  assert.equal(result.deltas.p1, turn === 0 ? -1 : 0);
  assert.equal(result.deltas.p2, 0);
  lengths = Object.fromEntries(
    Object.entries(lengths).map(([id, length]) => [
      id,
      length + result.deltas[id],
    ]),
  );
  battle = result.battle;
  assert.equal(battle.wrongCounts.p0, turn + 1);
  assert.equal(battle.resolvedQuestions, turn + 1);
  assert.equal(battle.defeated.includes("p0"), turn === 2);
}
assert.deepEqual(lengths, { p0: 14, p1: 1, p2: 1 });
assert.deepEqual(battle.lossUsed, { p0: 6, p1: 1, p2: 0 });
assert.deepEqual(battle.wrongCounts, { p0: 3, p1: 3, p2: 3 });
assert.deepEqual(battle.defeated, ["p0", "p1", "p2"]);
assert.equal(battle.rewarded, false);
const settled = structuredClone(battle);
const repeated = resolveBoss(
  battle,
  { p0: paper(false), p1: paper(true), p2: paper(false) },
  lengths,
  true,
);
assert.deepEqual(repeated.deltas, { p0: 0, p1: 0, p2: 0 });
assert.deepEqual(
  repeated.battle,
  settled,
  "fourth settlement cannot repeat penalties or damage",
);
const nextBoss = computeBoss(input(3, 0));
assert.deepEqual(
  nextBoss.wrongCounts,
  { p0: 0, p1: 0, p2: 0 },
  "new station resets wrong counters",
);
assert.deepEqual(
  nextBoss.defeated,
  [],
  "defeated players return at the new station",
);
assert.equal(nextBoss.resolvedQuestions, 0);
assert.deepEqual(
  lengths,
  { p0: 14, p1: 1, p2: 1 },
  "starting a new Boss never resets accumulated lengths",
);

// Missing answers, technical exemptions and unassessed work do not create penalties.
battle = computeBoss(input(3, 0));
const neutral = resolveBoss(
  battle,
  { p0: paper(false, true), p2: paper(null) },
  { p0: 5, p1: 5, p2: 5 },
  false,
);
assert.deepEqual(neutral.deltas, { p0: 0, p1: 0, p2: 0 });
assert.deepEqual(neutral.battle.last.losses, {});
assert.equal(neutral.battle.hp, battle.hp);
assert.deepEqual(neutral.battle.wrongCounts, { p0: 0, p1: 0, p2: 0 });
assert.deepEqual(neutral.battle.defeated, []);

// Correct and technical outcomes do not erase or increment prior wrong turns.
let mixed = computeBoss(input(1, 0));
mixed = resolveBoss(mixed, { p0: paper(false) }, { p0: 20 }, false).battle;
mixed = resolveBoss(mixed, { p0: paper(true) }, { p0: 19 }, false).battle;
assert.equal(mixed.wrongCounts.p0, 1);
const finalMixed = resolveBoss(mixed, { p0: paper(false) }, { p0: 19 }, true);
assert.equal(finalMixed.deltas.p0, -2);
assert.equal(finalMixed.battle.wrongCounts.p0, 2);
assert.deepEqual(finalMixed.battle.defeated, []);

// Custom damage, first-error loss, bonus and manual HP remain bounded and editable.
for (const damage of [1, 7, 10, 25, 999]) {
  const dynamic = computeBoss(input(3, 15, 15, { damage }));
  assert.equal(dynamic.hp, 7 * damage);
  assert.ok(dynamic.hp <= 9 * damage);
  const manual = computeBoss(
    input(3, 0, 15, { damage, autoHP: false, hp: 9 * damage }),
  );
  assert.equal(manual.hp, 9 * damage);
  assert.throws(() =>
    computeBoss(input(3, 0, 15, { damage, autoHP: false, hp: 9 * damage + 1 })),
  );
}
const capped = resolveBoss(
  computeBoss(input(1, 0, 5, { loss: 9, maxLoss: 2 })),
  { p0: paper(false) },
  { p0: 10 },
  false,
);
assert.equal(
  capped.deltas.p0,
  -9,
  "legacy maxLoss is ignored by new progressive Battles",
);
const noPenalty = resolveBoss(
  computeBoss(input(1, 0, 5, { loss: 0 })),
  { p0: paper(false) },
  { p0: 10 },
  false,
);
assert.equal(noPenalty.deltas.p0, 0);
assert.equal(
  noPenalty.battle.wrongCounts.p0,
  1,
  "zero body-loss still records one wrong turn",
);
const legacyCap = resolveBoss(
  { rules: { ...defaults, loss: 9, maxLoss: 2 }, hp: 60 },
  { p0: paper(false) },
  { p0: 10 },
  false,
);
assert.equal(
  legacyCap.deltas.p0,
  -2,
  "persisted legacy Battles retain their fixed penalty cap",
);
const earlyWin = computeBoss(
  input(1, 0, 5, { autoHP: false, hp: 1, bonus: 4 }),
);
let resolved = resolveBoss(earlyWin, { p0: paper(true) }, { p0: 5 }, false);
assert.equal(resolved.battle.hp, 0);
assert.equal(resolved.deltas.p0, 0);
assert.equal(resolved.battle.rewarded, false);
resolved = resolveBoss(resolved.battle, { p0: paper(false) }, { p0: 5 }, false);
assert.equal(resolved.deltas.p0, -1);
resolved = resolveBoss(resolved.battle, { p0: paper(true) }, { p0: 4 }, true);
assert.equal(resolved.deltas.p0, 4);
assert.equal(resolved.battle.rewarded, true);

assert.throws(() => computeBoss(input(0, 0, 0)));
assert.throws(() => computeBoss(input(1, 0, -1)));
assert.throws(() => computeBoss({ ...input(1, 5), possible: 4 }));
assert.ok(validBossRules(defaults));
const legacy = { hp: 60, damage: 10, loss: 1, bonus: 2, seconds: 60 };
assert.ok(validBossRules(legacy));
assert.equal(computeBoss(input(3, 0, 15, legacy)).rules.maxLoss, 2);
for (const invalid of [
  { maxLoss: 21 },
  { maxLoss: -1 },
  { maxLoss: 1.5 },
  { autoHP: "true" },
  { damage: 0 },
  { hp: Infinity },
  { seconds: 0 },
]) {
  assert.equal(validBossRules({ ...defaults, ...invalid }), false);
  assert.throws(() => computeBoss(input(3, 0, 15, invalid)));
}
const config = standard();
assert.ok(config.boss.every((r) => r.autoHP && r.maxLoss === 2));
assert.equal(validate({ name: "Bộ game", config, items: [] }), "");
config.boss[0].maxLoss = 21;
assert.match(validate({ name: "Bộ game", config, items: [] }), /Boss/);
config.boss = [legacy, legacy, legacy];
assert.equal(validate({ name: "Bộ game", config, items: [] }), "");
console.log(
  `Boss math passed: ${cases} class/result combinations, thresholds, frozen roster, progressive1/2/3, defeat after3, floor, exemptions, station reset, bonus once, config validation.`,
);
