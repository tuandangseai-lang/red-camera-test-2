import type { DatabaseSync } from "node:sqlite";
import type { Action, Quiz } from "./quiz.ts";
import type { QuizView, Submission, Feedback } from "./shared.ts";
import type { Card } from "./questions.ts";

export type SelfSession = {
  left?: boolean;
  opened: number[];
  finished: number[];
  skipped: number[];
  timedOut: number[];
  active?: number;
  taskEnd?: number;
};
export type StationRun = {
  phase: "ready" | "working" | "review" | "scored";
  revealed: boolean;
  started: number;
  end: number;
  sessions: Record<string, SelfSession>;
  scoreLedger?: Record<string, Record<string, string>>;
};
export const newRun = (): StationRun => ({
  phase: "ready",
  revealed: false,
  started: 0,
  end: 0,
  sessions: {},
});
const fields: (keyof Feedback)[] = ["answer", "explanation", "focus"];
const size = (q: Quiz, s = q.station) =>
  q.bank[s].findIndex((c) => c.role === "boss");
const commons = (q: Quiz) =>
  q.bank[q.station].flatMap((c, i) => (c.role === "common" ? [i] : []));
export function offset(q: Quiz, s: number, i: number) {
  const n = size(q, s),
    boss = i >= n;
  return q.bank.reduce(
    (sum, set, j) =>
      sum +
      (boss
        ? size(q, j) + (j < s ? set.length - size(q, j) : 0)
        : j < s
          ? size(q, j)
          : 0),
    boss ? i - n : i,
  );
}
const paper = (q: Quiz, i: number) => q.answers[offset(q, q.station, i)];
const scoringSignature = (p: Submission, eligible: boolean) =>
  JSON.stringify([p.correct, !!p.exempt, eligible]);
const canRecover = (q: Quiz, pid: string) =>
  commons(q).some((i) => {
    const p = paper(q, i)[pid];
    return !p || p.correct === false;
  });

/** Apply newly assessed work inside the caller's transaction; never restore paid awards after a session exit. */
export function reconcileStation(db: DatabaseSync, code: string, q: Quiz) {
  const run = q.stationRuns?.[q.station];
  if (!run || !["review", "scored"].includes(run.phase)) return;
  const ledger = (run.scoreLedger ??= {});
  const update = db.prepare(
    "UPDATE players SET score=score+?,length=? WHERE code=? AND id=?",
  );
  for (const row of db
    .prepare("SELECT * FROM players WHERE code=?")
    .all(code)) {
    if (row.active === 0) continue;
    const pid = String(row.id),
      before = Number(row.length);
    let length = before;
    const state = (ledger[pid] ??= {});
    const recoveryEligible = canRecover(q, pid);
    for (let i = 0; i < size(q); i++) {
      const p = paper(q, i)[pid],
        c = q.bank[q.station][i];
      if (!p) continue;
      const eligible = c.role !== "recovery" || recoveryEligible;
      const signature = scoringSignature(p, eligible);
      if (state[i] === signature) continue;
      const [gain, loss] =
        q.config.points[c.role as "common" | "challenge" | "recovery"];
      const desired =
        p.exempt || !eligible || p.correct === null
          ? 0
          : p.correct
            ? gain
            : -loss;
      const delta = Math.max(1 - length, desired - p.points);
      p.points += delta;
      length += delta;
      state[i] = signature;
    }
    if (length !== before) update.run(length - before, length, code, pid);
  }
  const lengths = Object.fromEntries(
    db
      .prepare("SELECT id,length FROM players WHERE code=?")
      .all(code)
      .map((p) => [String(p.id), Number(p.length)]),
  );
  q.rounds ??= {};
  for (let i = 0; i < size(q); i++) {
    const key = String(offset(q, q.station, i));
    q.rounds[key] = {
      ...q.rounds[key],
      openedAt: q.rounds[key]?.openedAt ?? run.started,
      publishedAt: Date.now(),
      lengths,
    };
  }
}

function seedPaidLedger(q: Quiz, run: StationRun) {
  if (run.phase !== "scored" || run.scoreLedger) return;
  run.scoreLedger = {};
  for (const pid of Object.keys(run.sessions)) {
    const recoveryEligible = canRecover(q, pid);
    const state: Record<string, string> = (run.scoreLedger[pid] = {});
    for (let i = 0; i < size(q); i++) {
      const p = paper(q, i)[pid];
      if (p)
        state[i] = scoringSignature(
          p,
          q.bank[q.station][i].role !== "recovery" || recoveryEligible,
        );
    }
  }
}
function activate(
  q: Quiz,
  run: StationRun,
  s: SelfSession,
  i: number,
  at: number,
) {
  s.active = i;
  if (!s.opened.includes(i)) s.opened.push(i);
  s.taskEnd =
    q.bank[q.station][i].role === "common"
      ? Math.min(run.end, at + q.bank[q.station][i].seconds * 1000)
      : run.end;
}
function next(q: Quiz, run: StationRun, s: SelfSession, at: number) {
  delete s.active;
  delete s.taskEnd;
  const i = commons(q).find((i) => !s.finished.includes(i));
  if (i !== undefined && at < run.end) activate(q, run, s, i, at);
}
function close(q: Quiz, run: StationRun) {
  run.phase = "review";
  run.revealed = true;
  q.step = "locked";
  q.end = 0;
  q.expired = true;
  q.shown = [...fields];
  q.revision++;
  for (const s of Object.values(run.sessions)) {
    delete s.active;
    delete s.taskEnd;
  }
}
export function stationTick(q: Quiz, now = Date.now()) {
  const run = q.stationRuns?.[q.station];
  if (!run || run.phase !== "working") return false;
  let changed = false;
  for (const s of Object.values(run.sessions)) {
    if (s.left) continue;
    while (s.active !== undefined && s.taskEnd! <= now) {
      const i = s.active,
        at = s.taskEnd!;
      s.finished.push(i);
      s.timedOut.push(i);
      next(q, run, s, at);
      changed = true;
    }
  }
  if (now >= run.end) {
    close(q, run);
    changed = true;
  }
  return changed;
}
export function stationView(q: Quiz, role: string, id: string): QuizView {
  const run = q.stationRuns![q.station],
    s = run.sessions[id],
    host = role === "host",
    n = size(q),
    done = commons(q).filter((i) => s?.finished.includes(i)).length;
  const t: NonNullable<QuizView["stationTask"]> = {
    phase: run.phase,
    revealed: run.revealed,
    end: run.end,
    now: Date.now(),
    taskEnd: s?.taskEnd,
    active: s?.active,
    activeKey:
      s?.active === undefined ? undefined : offset(q, q.station, s.active),
    mandatoryDone: done,
    mandatoryTotal: commons(q).length,
    options: [],
  };
  const v: QuizView = {
    stationTask: t,
    station: q.station,
    index: s?.active ?? 0,
    step: q.step,
    revision: q.revision,
    now: Date.now(),
    end: run.phase === "working" ? run.end : 0,
    duration: q.minutes[q.station] * 60000,
    expired: q.expired,
    shown: q.shown,
    personal: n,
    total: q.bank[q.station].length,
    recovery: false,
    topic: "Tự làm bài",
    count: 0,
    pending: 0,
  };
  if (role === "player") {
    t.options = q.bank[q.station].slice(0, n).flatMap((c, i) =>
      c.role === "common"
        ? []
        : [
            {
              index: i,
              key: offset(q, q.station, i),
              role: c.role as "challenge" | "recovery",
              text: c.text,
              status: paper(q, i)[id]
                ? "submitted"
                : s?.skipped.includes(i)
                  ? "skipped"
                  : run.phase === "review" || run.phase === "scored"
                    ? "expired"
                    : "available",
            },
          ],
    );
    if (run.phase === "working" && s?.active !== undefined) {
      const c = q.bank[q.station][s.active];
      v.question = {
        kind: c.kind,
        text: c.text,
        options: c.options,
        image: c.image,
        alt: c.alt,
      };
      const p = paper(q, s.active)[id];
      if (p) v.mine = { value: p.value };
    }
    if (run.revealed)
      t.items = q.bank[q.station].slice(0, n).map((c, i) => ({
        index: i,
        key: offset(q, q.station, i),
        role: c.role,
        text: c.text,
        mine:
          paper(q, i)[id] ??
          (s?.skipped.includes(i)
            ? { value: "", correct: false, points: 0, skipped: true }
            : undefined),
        ...Object.fromEntries(q.shown.map((k) => [k, c[k]])),
      }));
  } else {
    t.roster = Object.entries(run.sessions)
      .filter(([, session]) => !session.left)
      .map(([pid, session]) => ({
        id: pid,
        name: pid,
        completed: session.finished.length,
        total: n,
        pending: q.bank[q.station]
          .slice(0, n)
          .filter((_, i) => paper(q, i)[pid]?.correct === null).length,
      }));
    if (run.revealed)
      t.papers = q.bank[q.station].slice(0, n).map((c, i) => ({
        index: i,
        key: offset(q, q.station, i),
        role: c.role,
        text: c.text,
        ...Object.fromEntries(q.shown.map((k) => [k, c[k]])),
        answers: host ? paper(q, i) : {},
      }));
    if (host)
      v.pending = q.bank[q.station]
        .slice(0, n)
        .reduce(
          (sum, _, i) =>
            sum +
            Object.entries(paper(q, i)).filter(
              ([pid, a]) =>
                !q.leftPlayers?.includes(pid) &&
                a.correct === null &&
                !a.exempt,
            ).length,
          0,
        );
  }
  return v;
}
export function stationActions(
  db: DatabaseSync,
  read: (code: string) => Quiz | undefined,
  save: (code: string, q: Quiz) => void,
  mark: (c: Card, v: string) => boolean | null,
) {
  function persist(code: string, q: Quiz, settle = false) {
    db.exec("BEGIN IMMEDIATE");
    try {
      if (settle) reconcileStation(db, code, q);
      save(code, q);
      db.exec("COMMIT");
    } catch (e) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      throw e;
    }
  }
  return (code: string, role: string, id: string, a: Action) => {
    const q = read(code),
      run = q?.stationRuns?.[q.station];
    if (
      !q ||
      !run ||
      q.battles[q.station] ||
      q.step === "boss" ||
      q.step === "done"
    )
      return "Trạm không còn nhận thao tác này.";
    if (stationTick(q)) persist(code, q, run.phase === "review");
    if (role === "player") {
      const s = run.sessions[id],
        i = a.target;
      if (
        run.phase !== "working" ||
        !s ||
        !Number.isInteger(i) ||
        i! < 0 ||
        i! >= size(q)
      )
        return "Câu đã khóa.";
      const c = q.bank[q.station][i!],
        p = paper(q, i!);
      if (a.op === "station:choose" || a.op === "station:skip") {
        if (
          c.role === "common" ||
          commons(q).some((j) => !s.finished.includes(j)) ||
          s.finished.includes(i!)
        )
          return "Nhiệm vụ không khả dụng.";
        if (a.op === "station:skip") {
          s.skipped.push(i!);
          s.finished.push(i!);
          if (s.active === i) {
            delete s.active;
            delete s.taskEnd;
          }
        } else activate(q, run, s, i!, Date.now());
      } else if (a.op === "station:submit") {
        if (s.active !== i || Date.now() >= s.taskEnd! || p[id])
          return "Câu đã khóa hoặc đã nhận bài.";
        const value =
          typeof a.value === "string" ? a.value.normalize("NFC").trim() : "";
        if (
          !value ||
          value.length > 1200 ||
          (c.options && !c.options.includes(value))
        )
          return "Đáp án không hợp lệ.";
        p[id] = {
          value,
          correct: mark(c, value),
          points: 0,
          submittedAt: Date.now(),
        };
        s.finished.push(i!);
        next(q, run, s, Date.now());
      } else return "Không có quyền.";
      save(code, q);
      return "";
    }
    if (role !== "host") return "Không có quyền.";
    if (a.revision !== q.revision) return "Lượt đã thay đổi. Hãy kiểm tra lại.";
    seedPaidLedger(q, run);
    let settle = false;
    if (a.op === "station:start" && run.phase === "ready") {
      run.phase = "working";
      run.started = Date.now();
      run.end = run.started + q.minutes[q.station] * 60000;
      q.end = run.end;
      q.expired = false;
      q.step = "open";
      for (const p of db
        .prepare("SELECT * FROM players WHERE code=?")
        .all(code)) {
        if (p.active === 0) continue;
        const s: SelfSession = {
          opened: [],
          finished: [],
          skipped: [],
          timedOut: [],
        };
        run.sessions[String(p.id)] = s;
        next(q, run, s, run.started);
      }
    } else if (a.op === "station:close" && run.phase === "working") {
      close(q, run);
      settle = true;
    } else if (a.op === "station:reveal" && run.phase === "review") {
      run.revealed = true;
      q.shown = [...fields];
    } else if (a.op === "station:show" && run.revealed) {
      if (String(a.field) === "all")
        q.shown = q.shown.length ? [] : [...fields];
      else if (fields.includes(a.field))
        q.shown = q.shown.includes(a.field)
          ? q.shown.filter((f) => f !== a.field)
          : [...q.shown, a.field];
      else return "Lệnh không hợp lệ.";
    } else if (
      a.op === "station:grade" &&
      ["review", "scored"].includes(run.phase) &&
      typeof a.correct === "boolean" &&
      Number.isInteger(a.target) &&
      a.target! >= 0 &&
      a.target! < size(q) &&
      paper(q, a.target!)[a.id]
    ) {
      const p = paper(q, a.target!)[a.id];
      p.correct = a.correct;
      p.assessedAt = Date.now();
      (p.assessments ??= []).push({ correct: a.correct, at: p.assessedAt });
      settle = true;
    } else if (a.op === "station:score" && run.phase === "review") {
      if (
        q.bank[q.station]
          .slice(0, size(q))
          .some((_, i) =>
            Object.entries(paper(q, i)).some(
              ([pid, p]) =>
                !q.leftPlayers?.includes(pid) &&
                p.correct === null &&
                !p.exempt,
            ),
          )
      )
        return "Còn bài chờ giáo viên chấm.";
      run.phase = "scored";
      q.step = "result";
      settle = true;
    } else if (a.op === "station:boss" && run.phase === "scored") {
      q.step = "boss";
      q.index = 0;
      q.end = 0;
      q.expired = false;
      q.shown = [];
    } else return "Lệnh không hợp lệ.";
    q.revision++;
    persist(code, q, settle);
    return "";
  };
}
