import express from "express";
import { rateLimit } from "express-rate-limit";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomInt, createHash } from "node:crypto";
import { networkInterfaces } from "node:os";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Server } from "socket.io";
import { colors, type State, type Player } from "./shared.ts";
import { quizzes, view } from "./quiz.ts";
import { validate, type Game } from "./bank.ts";
import { sample } from "./library.ts";
import { buildReport } from "./report.ts";

const port = Number(process.env.PORT || 3210);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("PORT phải từ 1 đến 65535.");
const configuredOrigin =
  process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const publicOrigin = configuredOrigin ? new URL(configuredOrigin).origin : "";
if (publicOrigin && !publicOrigin.startsWith("https://"))
  throw Error("PUBLIC_ORIGIN cần HTTPS.");
const secret = () => randomBytes(24).toString("hex");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const pin = process.env.SE_PIN || String(randomInt(100000, 1000000));
const addresses = [
  ...(publicOrigin ? [publicOrigin] : []),
  ...Object.values(networkInterfaces())
    .flat()
    .filter(
      (a) =>
        a?.family === "IPv4" &&
        !a.internal &&
        !a.address.startsWith("169.254."),
    )
    .map((a) => "http://" + a!.address + ":" + port),
];
const origins = [
  "http://localhost:" + port,
  "http://127.0.0.1:" + port,
  ...addresses,
];
const dbPath = resolve(process.env.SE_DB || "data/quest.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA busy_timeout=5000;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, host TEXT, display TEXT, phase TEXT DEFAULT 'lobby', started INTEGER, created INTEGER);
 CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, code TEXT REFERENCES rooms(code) ON DELETE CASCADE,
 name TEXT, normalized TEXT, skin INTEGER, token TEXT, score INTEGER DEFAULT 0, length INTEGER DEFAULT 5, UNIQUE(code,normalized));
`);
for (const column of ["practice", "muted"]) {
  if (
    !db
      .prepare("SELECT name FROM pragma_table_info('rooms') WHERE name=?")
      .get(column)
  )
    db.exec("ALTER TABLE rooms ADD COLUMN " + column + " INTEGER DEFAULT 0");
}
function clean() {
  db.prepare("DELETE FROM rooms WHERE created < ?").run(
    Date.now() - 7 * 86400000,
  );
}
if (
  !db
    .prepare(
      "SELECT name FROM pragma_table_info('players') WHERE name='active'",
    )
    .get()
)
  db.exec("ALTER TABLE players ADD COLUMN active INTEGER DEFAULT 1");
clean();
const quiz = quizzes(db);
db.exec(
  "CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY, name TEXT, version INTEGER, data TEXT, updated INTEGER)",
);
function loadGame(id: string) {
  const row = db.prepare("SELECT data,version FROM games WHERE id=?").get(id);
  return row
    ? {
        game: JSON.parse(String(row.data)) as Game,
        version: Number(row.version),
      }
    : undefined;
}
function teacher(req: express.Request) {
  return (
    (process.env.SE_REMOTE_HOST === "1" ||
      (["127.0.0.1", "::ffff:127.0.0.1", "::1"].includes(
        req.socket.remoteAddress || "",
      ) &&
        origins.slice(0, 2).includes(req.headers.origin || ""))) &&
    req.body?.pin === pin
  );
}
setInterval(clean, 3600000).unref();
type Room = Pick<State, "code" | "phase" | "started"> & {
  host: string;
  display: string;
  practice: number;
  muted: number;
};
const room = (code: string) =>
  db.prepare("SELECT * FROM rooms WHERE code=?").get(code) as Room | undefined;
const app = express();
if (process.env.RENDER === "true") app.set("trust proxy", 1);
else if (process.env.SE_TRUST_PROXY === "1") app.set("trust proxy", "loopback");
app.disable("x-powered-by");
app.get("/healthz", (_req, res) => {
  try {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});
const server = createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 8192,
  pingInterval: 5000,
  pingTimeout: 6000,
  allowRequest: (req, done) =>
    done(null, !req.headers.origin || origins.includes(req.headers.origin)),
});
const online = new Map<string, number>();
function snapshot(code: string): State | undefined {
  const r = room(code);
  if (!r) return;
  const list = db
    .prepare(
      "SELECT id,name,skin,score,length FROM players WHERE code=? AND active=1 ORDER BY rowid",
    )
    .all(code) as unknown as Omit<Player, "online">[];
  const current = quiz.read(code);
  return {
    code,
    practice: !!r.practice,
    muted: !!r.muted,
    phase: r.phase,
    started: r.started,
    now: Date.now(),
    players: list.map((p) => ({
      ...p,
      defeated:
        current?.battles[current.station]?.defeated?.includes(p.id) ?? false,
      online: !!r.practice || online.has(p.id),
    })),
  };
}
function sendQuiz(code: string) {
  const q = quiz.read(code);
  if (!q) return;
  for (const sid of io.sockets.adapter.rooms.get(code) ?? []) {
    const peer = io.sockets.sockets.get(sid);
    if (peer) {
      const v = view(q, peer.data.role, peer.data.id);
      if (v.stationTask?.roster) {
        const names = new Map(
          snapshot(code)?.players.map((p) => [p.id, p.name]),
        );
        v.stationTask.roster.forEach(
          (p) => (p.name = names.get(p.id) ?? p.name),
        );
      }
      if (q.step === "done" && !q.reviewActive) {
        const people = db
          .prepare("SELECT id,name,skin,score,length FROM players WHERE code=?")
          .all(code) as {
          id: string;
          name: string;
          skin: number;
          score: number;
          length: number;
        }[];
        v.report = buildReport(
          code,
          q,
          people,
          peer.data.role === "host",
          peer.data.id,
        );
      }
      peer.emit("quiz", v);
    }
  }
}
setInterval(() => {
  for (const code of quiz.due()) publish(code);
}, 250).unref();
function impactSignature(code: string) {
  const q = quiz.read(code);
  return JSON.stringify([q?.station, q?.index, q?.battles[q.station]?.last]);
}
function emitNewImpact(code: string, before: string) {
  const q = quiz.read(code),
    impact = q?.battles[q.station]?.last;
  if (
    impact &&
    q?.step === "result" &&
    impactSignature(code) !== before &&
    impact.bonus &&
    Object.keys(impact.losses).length
  )
    io.to(code).emit("battle:loss", impact.mid);
}
function publish(code: string) {
  const before = impactSignature(code);
  quiz.expire(code);
  emitNewImpact(code, before);
  const state = snapshot(code);
  if (state) io.to(code).emit("state", state);
  if (state?.phase === "playing" && !state.practice) {
    sendQuiz(code);
  }
}
app.use("/api/library", express.json({ limit: "12mb" }));
app.use(express.json({ limit: "4kb" }));
app.use(
  "/api",
  rateLimit({ windowMs: 60000, limit: 180 }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!origins.includes(req.headers.origin || "") || !req.is("json"))
      return void res.sendStatus(403);
    next();
  },
);
app.post(
  "/api/library",
  rateLimit({ windowMs: 60000, limit: 12, skipSuccessfulRequests: true }),
  (req, res) => {
    if (!teacher(req))
      return void res
        .status(403)
        .json({ error: "Mở trên localhost và nhập đúng PIN giáo viên." });
    const { op, game, version } = req.body;
    const id = typeof req.body.id === "string" ? req.body.id : "";
    if (op === "list")
      return void res.json({
        list: db
          .prepare(
            "SELECT id,name,version,updated FROM games ORDER BY updated DESC",
          )
          .all(),
      });
    if (op === "sample")
      return void res.json({ game: sample(req.body.legacy !== false) });
    const existing = id ? loadGame(id) : undefined;
    if (id && !existing)
      return void res.status(404).json({ error: "Không tìm thấy bộ game." });
    if (op === "get" && existing) return void res.json(existing);
    if (existing && existing.version !== version)
      return void res.status(409).json({
        error: "Bộ game đã thay đổi ở tab khác. Lưu bản sao để giữ chỉnh sửa.",
      });
    if (op === "delete" && existing) {
      db.prepare("DELETE FROM games WHERE id=?").run(id);
      return void res.json({ ok: true });
    }
    if (op === "save") {
      const error = validate(game);
      if (error) return void res.status(400).json({ error });
      const key = id || secret(),
        next = (existing?.version ?? 0) + 1;
      db.prepare("INSERT OR REPLACE INTO games VALUES(?,?,?,?,?)").run(
        key,
        game.name,
        next,
        JSON.stringify(game),
        Date.now(),
      );
      return void res.json({ id: key, version: next });
    }
    res.status(400).json({ error: "Lệnh không hợp lệ." });
  },
);
app.post(
  "/api/rooms",
  rateLimit({ windowMs: 60000, limit: 10 }),
  (req, res) => {
    if (!teacher(req))
      return void res.status(403).json({
        error:
          "Hãy dùng máy giáo viên tại localhost và nhập đúng PIN trong cửa sổ máy chủ.",
      });
    const saved =
      typeof req.body.gameId === "string"
        ? loadGame(req.body.gameId)
        : undefined;
    if (req.body.gameId && (!saved || saved.version !== req.body.version))
      return void res
        .status(409)
        .json({ error: "Hãy mở lại phiên bản mới nhất của bộ game." });
    const game = saved?.game ?? sample(req.body.legacy !== false);
    const error = validate(game, true);
    if (error) return void res.status(400).json({ error });
    if (
      process.env.SE_LEGACY_FLOW !== "1" &&
      [0, 1, 2].some(
        (i) =>
          game.items.filter((c) => c.subject === i && c.role === "boss")
            .length !== 3,
      )
    )
      return void res
        .status(400)
        .json({ error: "Mỗi trạm cần đúng 3 câu Boss trước khi tạo phòng." });
    const minutes = saved
      ? game.config.minutes
      : (req.body.minutes ?? [15, 15, 15]);
    if (
      !Array.isArray(minutes) ||
      minutes.length !== 3 ||
      !minutes.every((m) => Number.isInteger(m) && m >= 1 && m <= 120)
    )
      return void res
        .status(400)
        .json({ error: "Mỗi trạm cần từ 1 đến 120 phút." });
    let code = "";
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    do {
      code = Array.from(
        { length: 6 },
        () => alphabet[randomInt(alphabet.length)],
      ).join("");
    } while (room(code));
    const token = secret();
    db.prepare(
      "INSERT INTO rooms(code,host,display,created) VALUES (?,?,?,?)",
    ).run(code, digest(token), secret(), Date.now());
    if (req.body.practice === true) {
      db.prepare(
        "UPDATE rooms SET practice=1, phase='playing',started=? WHERE code=?",
      ).run(Date.now(), code);
      const add = db.prepare(
        "INSERT INTO players(id,code,name,normalized,skin,token) VALUES (?,?,?,?,?,?)",
      );
      ["Mầm", "Sao", "Sóng"].forEach((name, i) =>
        add.run(secret().slice(0, 16), code, name, name, i, digest(secret())),
      );
    }
    if (req.body.practice !== true)
      quiz.init(
        code,
        minutes,
        game,
        process.env.SE_LEGACY_FLOW === "1" ? "legacy" : "self",
      );
    res.json({ code, token });
  },
);
app.post("/api/join", (req, res) => {
  const { code, name, skin } = req.body || {};
  const r = typeof code === "string" && room(code);
  if (!r || r.phase !== "lobby")
    return void res
      .status(400)
      .json({ error: "Mã phòng không đúng hoặc phòng đã khóa." });
  const label =
    typeof name === "string"
      ? name.normalize("NFC").trim().replace(/\s+/g, " ")
      : "";
  if (
    !/^[\p{L}\p{M}\p{N} ._-]{1,20}$/u.test(label) ||
    !Number.isInteger(skin) ||
    !colors[skin]
  )
    return void res
      .status(400)
      .json({ error: "Chọn màu và nhập tên từ 1 đến 20 ký tự chữ hoặc số." });
  const token = secret();
  const result = db
    .prepare(
      "INSERT OR IGNORE INTO players(id,code,name,normalized,skin,token,length) VALUES (?,?,?,?,?,?,?)",
    )
    .run(
      secret().slice(0, 16),
      code,
      label,
      label.toLocaleLowerCase("vi"),
      skin,
      digest(token),
      quiz.read(code)?.config.initial ?? 5,
    );
  if (!result.changes)
    return void res
      .status(409)
      .json({ error: "Tên này đã được dùng. Hãy thêm số hoặc chọn tên khác." });
  res.json({ code, token });
  publish(code);
});
io.use((socket, next) => {
  const { role, code, token } = socket.handshake.auth;
  const r = typeof code === "string" && room(code);
  if (!r || r.phase === "closed" || typeof token !== "string" || !token)
    return next(new Error("expired"));
  let id = "";
  if (role === "player") {
    const p = db
      .prepare("SELECT id FROM players WHERE code=? AND token=? AND active=1")
      .get(code, digest(token));
    if (!p) return next(new Error("expired"));
    id = String(p.id);
  } else if (
    !(role === "host" && r.host === digest(token)) &&
    !(role === "display" && r.display === token)
  )
    return next(new Error("expired"));
  socket.data = { role, code, id };
  next();
});
io.on("connection", (socket) => {
  const { code, role, id } = socket.data;
  socket.join(code);
  if (id) online.set(id, (online.get(id) || 0) + 1);
  const r = room(code)!;
  socket.emit("session", {
    id,
    ...(role === "host" ? { display: r.display } : {}),
    ...(role !== "player"
      ? { addresses: addresses.length ? addresses : [origins[0]] }
      : {}),
  });
  publish(code);
  socket.on("player:leave", (ack) => {
    if (typeof ack !== "function") return;
    if (role !== "player") return ack("Không có quyền.");
    quiz.leave(code, id);
    ack("");
    publish(code);
    setTimeout(() => {
      for (const peer of io.sockets.sockets.values())
        if (peer.data.code === code && peer.data.id === id)
          peer.disconnect(true);
    }, 50).unref();
  });
  socket.on("quiz:action", (action, ack) => {
    if (typeof ack !== "function") return;
    if (
      role === "player" &&
      !db
        .prepare("SELECT id FROM players WHERE code=? AND id=? AND active=1")
        .get(code, id)
    )
      return ack("Em đã thoát lượt chơi.");
    if (room(code)?.phase !== "playing" || role === "display")
      return ack("Không có quyền.");
    const expiryBefore = impactSignature(code);
    if (quiz.expire(code)) {
      emitNewImpact(code, expiryBefore);
      publish(code);
    }
    if (!action || typeof action.op !== "string")
      return ack("Lệnh không hợp lệ.");
    let error = "";
    const before = impactSignature(code);
    try {
      error = quiz.apply(
        code,
        role,
        id,
        action,
        snapshot(code)
          ?.players.filter((p) => p.online)
          .map((p) => p.id),
      );
    } catch (e) {
      console.error(
        "Không thể lưu bài hoặc lệnh.",
        e instanceof Error ? e.message : "",
      );
      return ack(
        "Máy chủ chưa lưu được. Giáo viên kiểm tra ổ đĩa rồi thử lại.",
      );
    }
    if (!error) {
      emitNewImpact(code, before);
      if (
        [
          "grade",
          "publish",
          "lock",
          "technical",
          "advance",
          "finish-stations",
          "station:score",
          "station:close",
          "station:grade",
        ].includes(action.op)
      )
        publish(code);
      else sendQuiz(code);
    }
    ack(error);
  });
  socket.on("clock", (ack) => {
    if (typeof ack === "function") ack(Date.now());
  });
  socket.on("command", (action, ack) => {
    const reply = (s: string) => {
      if (typeof ack === "function") ack(s);
    };
    if (role !== "host") return reply("Không có quyền.");
    const state = snapshot(code);
    if (!state || state.phase === "closed") return reply("Phòng đã đóng.");
    if (action === "start" && state.phase === "lobby") {
      if (state.players.filter((p) => p.online).length < 3)
        return reply("Cần ít nhất 3 học sinh trực tuyến.");
      if (!quiz.read(code))
        quiz.init(
          code,
          [15, 15, 15],
          undefined,
          process.env.SE_LEGACY_FLOW === "1" ? "legacy" : "self",
        );
      db.prepare("UPDATE rooms SET phase='playing',started=? WHERE code=?").run(
        Date.now(),
        code,
      );
    } else if (action?.type === "mute" && typeof action.value === "boolean") {
      db.prepare("UPDATE rooms SET muted=? WHERE code=?").run(
        Number(action.value),
        code,
      );
    } else if (
      action?.type === "adjust" &&
      state.practice &&
      state.phase === "playing"
    ) {
      const p = state.players.find((p) => p.id === action.id);
      if (
        !p ||
        !Number.isInteger(action.delta) ||
        !action.delta ||
        Math.abs(action.delta) > 20
      )
        return reply("Chọn rắn và số đốt từ 1 đến 20.");
      const length = Math.max(1, p.length + action.delta);
      if (length > 100) return reply("Phòng thử giới hạn 100 đốt mỗi rắn.");
      if (length === p.length) return reply("Rắn phải giữ ít nhất 1 đốt thân.");
      db.prepare(
        "UPDATE players SET length=?,score=score+? WHERE id=? AND code=?",
      ).run(length, length - p.length, p.id, code);
    } else if (action === "close") {
      db.prepare(
        "UPDATE rooms SET phase='closed',host=NULL,display=NULL WHERE code=?",
      ).run(code);
    } else return reply("Lệnh không hợp lệ.");
    publish(code);
    reply("");
    if (action === "close") io.in(code).disconnectSockets(true);
  });
  socket.on("disconnect", () => {
    if (!id) return;
    const n = (online.get(id) || 1) - 1;
    if (n) online.set(id, n);
    else online.delete(id);
    publish(code);
  });
});
app.use(express.static("dist"));
app.get(["/play", "/host", "/display", "/bank"], (_, res) =>
  res.sendFile("dist/index.html", { root: process.cwd() }),
);
server.listen(port, process.env.SE_BIND || "0.0.0.0", () =>
  console.log(
    "Host: " +
      origins[0] +
      "/host   PIN: " +
      pin +
      "\nLAN: " +
      addresses.join(" "),
  ),
);
