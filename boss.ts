import { bounds, type Battle, type Rules, type Submission } from "./shared.ts";

const integer = (n: unknown, min: number, max: number) =>
  typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
export function validBossRules(r: Rules) {
  if (
    !r ||
    !(Object.keys(bounds) as (keyof typeof bounds)[]).every((k) =>
      integer(r[k], ...bounds[k]),
    )
  )
    return false;
  return (
    (r.autoHP === undefined || typeof r.autoHP === "boolean") &&
    (r.maxLoss === undefined || integer(r.maxLoss, 0, 20))
  );
}
export function computeBoss(input: {
  roster: string[];
  rules: Rules;
  previous: { id: string; correct: boolean }[];
  possible: number;
}): Battle {
  const roster = [...new Set(input.roster)];
  if (!roster.length) throw Error("Cần ít nhất một học sinh tham gia Boss.");
  if (!validBossRules(input.rules)) throw Error("Thông số Boss không hợp lệ.");
  const possible = input.possible;
  if (!Number.isInteger(possible) || possible < 0)
    throw Error("Số lượt trước Boss không hợp lệ.");
  const previous = input.previous.filter((a) => roster.includes(a.id));
  const correct = previous.filter((a) => a.correct === true).length;
  if (correct > possible) throw Error("Số câu đúng vượt số lượt đã mở.");
  const ratio = possible ? correct / possible : 0;
  const turns = roster.length * 3;
  const required =
    possible && correct * 100 >= possible * 80
      ? Math.ceil((turns * 3) / 4)
      : possible && correct * 100 >= possible * 50
        ? Math.ceil((turns * 2) / 3)
        : Math.ceil((turns * 55) / 100);
  const maxHp = turns * input.rules.damage;
  const hp =
    input.rules.autoHP === false
      ? input.rules.hp
      : required * input.rules.damage;
  if (hp > maxHp)
    throw Error(
      "HP không được vượt " + maxHp + " để cả lớp đúng đủ 3 câu luôn thắng.",
    );
  const rules = {
    ...input.rules,
    hp,
    maxLoss: input.rules.maxLoss ?? 2,
    autoHP: input.rules.autoHP !== false,
  };
  return {
    rules,
    hp,
    initialHp: hp,
    required,
    ratio,
    priorCorrect: correct,
    priorPossible: possible,
    roster,
    lossUsed: Object.fromEntries(roster.map((id) => [id, 0])),
    wrongCounts: Object.fromEntries(roster.map((id) => [id, 0])),
    defeated: [],
    resolvedQuestions: 0,
    rewarded: false,
  };
}
export function resolveBoss(
  battle: Battle,
  papers: Record<string, Submission>,
  lengths: Record<string, number>,
  last: boolean,
): { battle: Battle; deltas: Record<string, number> } {
  const b = structuredClone(battle),
    r = b.rules,
    roster = b.roster ?? Object.keys(lengths);
  const cap = r.maxLoss ?? 2;
  const progressive = !!b.wrongCounts;
  if (progressive && (b.resolvedQuestions ?? 0) >= 3)
    return {
      battle: b,
      deltas: Object.fromEntries(roster.map((id) => [id, 0])),
    };
  const before = b.hp,
    attackers = roster.filter((id) => papers[id]?.correct === true);
  b.hp = Math.max(0, before - attackers.length * r.damage);
  b.lossUsed ??= {};
  const bonus = last && b.hp === 0 && !b.rewarded ? r.bonus : 0;
  if (last && b.hp === 0) b.rewarded = true;
  const losses: Record<string, number> = {},
    mid: Record<string, number> = {},
    deltas: Record<string, number> = {};
  for (const id of roster) {
    const length = lengths[id];
    if (!Number.isInteger(length) || length < 1)
      throw Error("Độ dài rắn không hợp lệ.");
    const used = b.lossUsed[id] ?? 0,
      p = papers[id];
    if (progressive && p?.correct === false && !p.exempt) {
      b.wrongCounts![id] = Math.min(3, (b.wrongCounts![id] ?? 0) + 1);
      if (b.wrongCounts![id] >= 3 && !(b.defeated ??= []).includes(id))
        b.defeated.push(id);
    }
    const lost =
      p?.correct === false && !p.exempt
        ? Math.min(
            progressive ? r.loss * b.wrongCounts![id] : r.loss,
            progressive ? Infinity : Math.max(0, cap - used),
            Math.max(0, length - 1),
          )
        : 0;
    b.lossUsed[id] = used + lost;
    if (lost) losses[id] = lost;
    mid[id] = length - lost;
    deltas[id] = bonus - lost;
  }
  b.last = { before, attackers, losses, bonus, mid };
  if (progressive) b.resolvedQuestions = (b.resolvedQuestions ?? 0) + 1;
  return { battle: b, deltas };
}
