import type { Config, Item } from "./bank.ts";
import type { Battle, Submission } from "./shared.ts";
import type {
  GameReport,
  Metrics,
  QuestionResult,
  ReviewRun,
  StationResult,
} from "./report-types.ts";

export type ReportSource = {
  completedStations?: number[];
  bank: Item[][];
  answers: Record<string, Submission>[];
  config: Config;
  battles: Battle[];
  reviews?: ReviewRun[];
  rounds?: Record<
    string,
    {
      openedAt?: number;
      publishedAt?: number;
      lengths?: Record<string, number>;
    }
  >;
};
type Person = {
  id: string;
  name: string;
  skin: number;
  score: number;
  length: number;
};
type Entry = { item: Item; station: number; index: number; ordinal: number };
const empty = (): Metrics => ({
  firstCorrect: 0,
  firstTotal: 0,
  wrong: 0,
  missed: 0,
  pending: 0,
  recoveryCorrect: 0,
  recoveryEarned: 0,
  challengeCorrect: 0,
  challengeTotal: 0,
  bossDamage: 0,
  reviewCorrect: 0,
  reviewTotal: 0,
});

export function entries(q: ReportSource): Entry[] {
  const sizes = q.bank.map((set) => {
    const index = set.findIndex((c) => c.role === "boss");
    return index < 0 ? set.length : index;
  });
  const personal = sizes.reduce((a, b) => a + b, 0);
  return q.bank.flatMap((set, station) =>
    set.map((item, index) => ({
      item,
      station,
      index,
      ordinal:
        index < sizes[station]
          ? sizes.slice(0, station).reduce((a, b) => a + b, 0) + index
          : personal +
            q.bank
              .slice(0, station)
              .reduce((n, cards, i) => n + cards.length - sizes[i], 0) +
            index -
            sizes[station],
    })),
  );
}

export function buildReport(
  code: string,
  q: ReportSource,
  people: Person[],
  teacher: boolean,
  id: string,
): GameReport {
  const all = entries(q).filter(
    (e) => !q.completedStations || q.completedStations.includes(e.station),
  );
  const paper = (e: Entry, pid: string) => q.answers[e.ordinal]?.[pid];
  const eligible = (station: number, pid: string) =>
    all.some(
      (e) =>
        e.station === station &&
        e.item.role === "common" &&
        paper(e, pid)?.correct !== true,
    );
  const bosses = q.bank.map((_, station) => {
    const b = q.battles[station],
      rules = b?.rules ?? q.config.boss[station];
    return {
      station,
      hp: b?.hp ?? rules.hp,
      maxHp: rules.hp,
      won: !!b && b.hp === 0,
      damage: all
        .filter((e) => e.station === station && e.item.role === "boss")
        .reduce(
          (n, e) =>
            n +
            people.filter((p) => paper(e, p.id)?.correct === true).length *
              rules.damage,
          0,
        ),
    };
  });
  const full = people
    .map((p) => {
      const stations = q.bank
        .map((_, station) => {
          const m: StationResult = {
            ...empty(),
            station,
            points: 0,
            bossWon: bosses[station].won,
          };
          for (const e of all.filter((e) => e.station === station)) {
            const a = paper(e, p.id),
              right = a?.correct === true;
            if (e.item.role !== "recovery" && !a?.exempt) {
              m.firstTotal++;
              m.firstCorrect += Number(right);
            }
            if (!a) m.missed++;
            else if (a.correct === false && !a.exempt) m.wrong++;
            else if (a.correct === null && !a.exempt) m.pending++;
            if (e.item.role === "recovery" && right) {
              m.recoveryCorrect++;
              m.recoveryEarned += Number(eligible(station, p.id));
            }
            if (e.item.role === "challenge") {
              m.challengeTotal++;
              m.challengeCorrect += Number(right);
            }
            if (e.item.role === "boss" && right)
              m.bossDamage +=
                bosses[station].damage === 0
                  ? 0
                  : (q.battles[station]?.rules ?? q.config.boss[station])
                      .damage;
            m.points += a?.points ?? 0;
          }
          if (
            m.bossWon &&
            (!q.battles[station]?.roster ||
              q.battles[station].roster!.includes(p.id))
          )
            m.points += (
              q.battles[station]?.rules ?? q.config.boss[station]
            ).bonus;
          const historic = all
            .filter(
              (e) =>
                e.station === station &&
                q.rounds?.[String(e.ordinal)]?.publishedAt,
            )
            .sort((a, b) => b.index - a.index)
            .find(
              (e) =>
                q.rounds?.[String(e.ordinal)]?.lengths?.[p.id] !== undefined,
            );
          if (historic)
            m.finalLength = q.rounds![String(historic.ordinal)].lengths![p.id];
          for (const review of q.reviews ?? []) {
            const a = review.answers[p.id];
            if (review.station === station && review.step === "result" && a) {
              m.reviewTotal++;
              m.reviewCorrect += Number(a.correct === true);
            }
          }
          return m;
        })
        .filter(
          (s) =>
            !q.completedStations || q.completedStations.includes(s.station),
        );
      const metrics = empty();
      for (const key of Object.keys(metrics) as (keyof Metrics)[])
        metrics[key] = stations.reduce((n, s) => n + s[key], 0);
      return {
        ...p,
        rank: 1 + people.filter((other) => other.length > p.length).length,
        metrics,
        stations,
      };
    })
    .sort(
      (a, b) =>
        b.length - a.length ||
        a.name.localeCompare(b.name, "vi") ||
        a.id.localeCompare(b.id),
    );
  const maxLength = Math.max(0, ...full.map((p) => p.length));
  const maxRecovery = Math.max(0, ...full.map((p) => p.metrics.recoveryEarned));
  const candidates = full.filter(
    (p) => p.metrics.firstTotal > 0 && p.metrics.firstCorrect > 0,
  );
  const best = candidates.reduce<(typeof candidates)[number] | undefined>(
    (a, b) =>
      !a ||
      b.metrics.firstCorrect * a.metrics.firstTotal >
        a.metrics.firstCorrect * b.metrics.firstTotal
        ? b
        : a,
    undefined,
  );
  const report: GameReport = {
    code,
    generatedAt: Date.now(),
    initial: q.config.initial,
    bosses: bosses.filter(
      (b) => !q.completedStations || q.completedStations.includes(b.station),
    ),
    players: full.map((p) =>
      teacher || p.id === id
        ? p
        : {
            id: p.id,
            name: p.name,
            skin: p.skin,
            score: p.score,
            length: p.length,
            rank: p.rank,
          },
    ),
    awards: {
      hunter: full.filter((p) => p.length === maxLength).map((p) => p.id),
      progress: maxRecovery
        ? full
            .filter((p) => p.metrics.recoveryEarned === maxRecovery)
            .map((p) => p.id)
        : [],
      accuracy: best
        ? candidates
            .filter(
              (p) =>
                p.metrics.firstCorrect * best.metrics.firstTotal ===
                best.metrics.firstCorrect * p.metrics.firstTotal,
            )
            .map((p) => p.id)
        : [],
    },
  };
  if (teacher) {
    report.questions = all
      .map((e) => {
        const row: QuestionResult = {
          key: e.ordinal,
          station: e.station,
          index: e.index,
          ordinal: e.ordinal,
          item: e.item,
          correct: 0,
          wrong: 0,
          missed: 0,
          pending: 0,
          technical: 0,
          total: people.length,
          answers: [],
        };
        for (const p of people) {
          const a = paper(e, p.id);
          const status = a?.exempt
            ? "technical"
            : !a
              ? "missed"
              : a.correct === true
                ? "correct"
                : a.correct === false
                  ? "wrong"
                  : "pending";
          row[status]++;
          row.answers.push({
            id: p.id,
            name: p.name,
            value: a?.value ?? null,
            correct: a?.correct ?? null,
            status,
            points: a?.points ?? 0,
            recoveryEligible:
              e.item.role === "recovery" && eligible(e.station, p.id),
            submittedAt: a?.submittedAt,
            assessedAt: a?.assessedAt,
            assessments: a?.assessments,
            reviews: (q.reviews ?? [])
              .filter(
                (r) =>
                  r.station === e.station &&
                  r.index === e.index &&
                  r.answers[p.id],
              )
              .map((r) => ({
                id: r.id,
                value: r.answers[p.id].value,
                correct: r.answers[p.id].correct,
                published: r.step === "result",
              })),
          });
        }
        return row;
      })
      .sort(
        (a, b) =>
          b.wrong - a.wrong ||
          b.missed - a.missed ||
          a.station - b.station ||
          a.index - b.index,
      );
  }
  return report;
}
