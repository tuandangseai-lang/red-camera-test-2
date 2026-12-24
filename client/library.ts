import "./library.css";
import { stations } from "../shared.ts";
import { roles, kinds, validate, type Game, type Item } from "../bank.ts";
import { edit, configure, esc } from "./editor.ts";
import { parseTable, exportTable, download } from "./sheets.ts";
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const main = $("main");
let pin = "",
  game: Game,
  id = "",
  version = 0,
  station = 0,
  dirty = false,
  busy = false;
let timer = 0;
function message(s: string) {
  $("#status").textContent = s;
  clearTimeout(timer);
  timer = window.setTimeout(() => ($("#status").textContent = ""), 6000);
}
async function api(op: string, payload: object = {}) {
  const res = await fetch(op === "room" ? "/api/rooms" : "/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, pin, ...payload }),
  });
  if (res.status === 413)
    throw Error("Bộ game vượt 12 MB. Hãy giảm dung lượng ảnh.");
  if (res.status === 429)
    throw Error("Quá nhiều yêu cầu. Vui lòng thử lại sau một phút.");
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
async function run(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  main.inert = true;
  try {
    await fn();
  } catch (e) {
    message(e instanceof Error ? e.message : "Không thể xử lý.");
  } finally {
    busy = false;
    main.inert = false;
  }
}
function btn(op: string, name: string, cls = "", idx = -1) {
  return `<button type="button" data-action="${op}" data-index="${idx}" class="${cls}">${name}</button>`;
}
type Summary = { id: string; name: string; updated: number; version: number };
let summaries: Summary[] = [];
async function list() {
  const result = await api("list");
  summaries = result.list;
  dirty = false;
  main.innerHTML = `<div class="bar"><div><small>THƯ VIỆN GIÁO VIÊN</small><h1>Ngân hàng câu hỏi</h1></div>${btn("new", "＋ Tạo bộ game", "primary")}</div>
 <section class="templates"><h2>Bắt đầu từ bộ mẫu</h2><p>3 trạm · 5 câu cá nhân và 3 câu Boss mỗi trạm. Thay câu hỏi và đặt luật riêng cho lớp.</p>
 <div class="bar">${btn("new", "Dùng mẫu 24 câu", "primary")}${btn("legacy", "Mẫu cũ 27 câu")}${btn("restore", "Khôi phục JSON")}</div></section>
 <div class="bar"><h2>Bộ game đã lưu · ${summaries.length}</h2><a href="/host">Về Host ↗</a></div>
 <div class="games">${summaries.map((s, i) => `<section><small>PHIÊN BẢN ${s.version}</small><h3>${esc(s.name)}</h3><p>${new Date(s.updated).toLocaleString("vi-VN")}</p><div class="bar">${btn("load", "Mở bộ game", "primary", i)}${btn("clone", "Nhân bản", "", i)}${btn("delete", "Xóa", "danger", i)}</div></section>`).join("") || "<p>Chưa có bộ game đã lưu. Chọn bộ mẫu phía trên để bắt đầu.</p>"}</div>`;
}
function open(g: Game, key = "", v = 0) {
  game = g;
  id = key;
  version = v;
  station = 0;
  dirty = !id;
  render();
}
function change() {
  dirty = true;
  render();
}
function render() {
  const group = game.items.filter((c) => c.subject === station),
    boss = group.filter((c) => c.role === "boss").length;
  const cfg = game.config;
  main.innerHTML = `<div class="bar">${btn("back", "← Thư viện", "thin")}<small id="saved">${dirty ? "CHƯA LƯU" : "ĐÃ LƯU · V" + version}</small><div class="bar right">${btn("copyGame", "Lưu bản sao")}${btn("save", "Lưu bộ game")}${btn("play", "Lưu & tạo phòng →", "primary")}</div></div>
 <section class="summary"><input aria-label="Tên bộ game" id="gameName" maxlength="100" value="${esc(game.name)}"><div class="bar"><p>${game.items.length} câu · ${cfg.initial} đốt ban đầu · ${cfg.minutes.join(" / ")} phút</p>${btn("config", "Cấu hình trận đấu", "violet")}</div></section>
 <div class="bar tabs">${stations.map((s, i) => btn("tab", s + " · " + game.items.filter((c) => c.subject === i).length, i === station ? "selected" : "", i)).join("")}</div>
 <section class="questions">
 <div class="bar"><h2>${group.length - boss} cá nhân · ${boss} Boss</h2><div class="right bar">${btn("add", "＋ Thêm câu", "primary")}</div></div>
 <div class="bar"><input type="search" id="find" placeholder="Tìm nội dung, chủ đề, vai trò hoặc khối…" aria-label="Tìm câu hỏi"></div>
 <div id="rows">${
   group
     .map((c, i) => {
       const j = game.items.indexOf(c);
       return `<div class="row" data-row="${j}"><div class="index">${String(i + 1).padStart(2, "0")}</div><div class="desc"><div><small class="${c.role}">${roles[c.role]}</small> · ${kinds[c.kind]} · ${c.seconds}s</div><b>${esc(c.text)}</b><p>Khối ${c.grade} · ${esc(c.topic)} ${c.image ? " · Có ảnh" : ""}</p></div><div class="bar actions">${btn("up", "↑", "", j)}${btn("down", "↓", "", j)}${btn("preview", "Xem trước", "", j)}${btn("edit", "Sửa", "", j)}${btn("copy", "Sao chép", "", j)}${btn("remove", "Xóa", "danger", j)}</div></div>`;
     })
     .join("") || "<p>Chưa có câu nào tại trạm này.</p>"
 }</div></section>
 <section class="io"><h2>Nhập và sao lưu</h2><p>Nhập theo các cột của mẫu. Dùng JSON để giữ toàn bộ cấu hình và ảnh nhúng.</p><div class="bar">${btn("template", "Tải mẫu Excel")}${btn("templateCsv", "Mẫu CSV")}${btn("append", "Nhập thêm")}${btn("replace", "Nhập thay toàn bộ")}${btn("xlsx", "Xuất Excel")}${btn("csv", "Xuất CSV")}${btn("json", "Sao lưu JSON")}</div></section>`;
  $("#gameName").oninput = (e) => {
    game.name = (e.target as HTMLInputElement).value;
    dirty = true;
    $("#saved").textContent = "CHƯA LƯU";
  };
  $("#find").oninput = (e) => {
    const term = (e.target as HTMLInputElement).value.toLocaleLowerCase("vi");
    main
      .querySelectorAll<HTMLElement>(".row")
      .forEach(
        (r) =>
          (r.hidden = !r
            .querySelector(".desc")!
            .textContent!.toLocaleLowerCase("vi")
            .includes(term)),
      );
  };
  main
    .querySelectorAll<HTMLButtonElement>("[data-action=up],[data-action=down]")
    .forEach((b) => {
      b.title = b.dataset.action === "up" ? "Đưa lên" : "Đưa xuống";
      b.disabled =
        game.items[Number(b.dataset.index)] ===
        (b.dataset.action === "up" ? group[0] : group.at(-1));
    });
}
async function save(copy = false) {
  const err = validate(game);
  if (err) throw Error(err);
  if (!dirty && !copy && id) return;
  const next = copy
    ? { ...game, name: game.name.slice(0, 88) + " · Bản sao" }
    : game;
  const out = await api("save", { game: next, id: copy ? "" : id, version });
  id = out.id;
  version = out.version;
  game = next;
  dirty = false;
  render();
  message("Đã lưu bộ game.");
}
function insert(c: Item, after?: number) {
  let at = after === undefined ? -1 : after + 1;
  if (at < 0) {
    at = game.items.findIndex(
      (v) =>
        v.subject === c.subject &&
        ((c.role !== "boss" && v.role === "boss") ||
          (c.role === "common" && v.role === "recovery")),
    );
    if (at < 0) at = game.items.length;
  }
  game.items.splice(at, 0, c);
  station = c.subject;
  change();
}
function pick(op: string) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = op === "restore" ? ".json" : ".csv,.xlsx";
  input.onchange = () =>
    run(async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 12 * 1024 * 1024)
        throw Error("Tệp quá lớn. Giới hạn 12 MB.");
      if (op === "restore") {
        const data = JSON.parse(await file.text());
        const err = validate(data);
        if (err) throw Error(err);
        open(data);
        message("Đã mở bản sao. Bấm Lưu bộ game để lưu vào thư viện.");
        return;
      }
      const items = await parseTable(file);
      const merged = op === "append" ? [...game.items, ...items] : items;
      if (op === "append")
        merged.sort(
          (a, b) =>
            Number(a.role === "boss") - Number(b.role === "boss") ||
            Number(a.role === "recovery") - Number(b.role === "recovery"),
        );
      const err = validate({ ...game, items: merged });
      if (err) throw Error(err);
      if (
        op === "replace" &&
        !confirm(
          "Thay toàn bộ câu hỏi bằng " + items.length + " câu trong tệp?",
        )
      )
        return;
      game.items = merged;
      station = items[0].subject;
      change();
      message("Đã nhập " + items.length + " câu. Hãy lưu bộ game.");
    });
  input.click();
}
async function action(op: string, i: number) {
  const choice = summaries[i];
  if (op === "restore" || op === "append" || op === "replace") return pick(op);
  if (op === "new" || op === "legacy") {
    open((await api("sample", { legacy: op === "legacy" })).game);
    return;
  }
  if (op === "delete") {
    if (confirm("Xóa bộ “" + choice.name + "” khỏi thư viện?")) {
      await api("delete", { id: choice.id, version: choice.version });
      await list();
    }
    return;
  }
  if (op === "load" || op === "clone") {
    const out = await api("get", { id: choice.id });
    if (op === "clone") {
      open(out.game);
      await save(true);
    } else open(out.game, choice.id, out.version);
    return;
  }
  if (op === "back") {
    if (!dirty || confirm("Rời bộ game và bỏ thay đổi chưa lưu?")) await list();
    return;
  }
  if (op === "tab") {
    station = i;
    render();
    return;
  }
  if (op === "config")
    return configure(game.config, (c) => {
      game.config = c;
      change();
    });
  if (op === "copyGame" || op === "save" || op === "play") {
    if (op === "play") {
      const err = validate(game, true);
      if (err) throw Error(err);
    }
    await save(op === "copyGame");
    if (op === "play") {
      const room = await api("room", { gameId: id, version });
      sessionStorage.setItem("host:" + room.code, room.token);
      location.assign("/host?room=" + room.code);
    }
    return;
  }
  if (op === "json")
    return download(
      "SE-game.json",
      new Blob([JSON.stringify(game, null, 2)], { type: "application/json" }),
    );
  if (op === "csv" || op === "xlsx") return exportTable(game.items, op);
  if (op.startsWith("template")) {
    const template = (await api("sample")).game as Game;
    return exportTable(template.items, op === "template" ? "xlsx" : "csv");
  }
  const c = game.items[i];
  if (op === "add")
    return edit(
      {
        subject: station,
        grade: 8,
        role: "common",
        topic: "",
        kind: "choice",
        text: "",
        answer: "",
        explanation: "",
        focus: "",
        seconds: 90,
      },
      (item) => insert(item),
    );
  if (op === "edit" || op === "preview")
    return edit(
      c,
      (item) => {
        if (c.subject !== item.subject || c.role !== item.role) {
          game.items.splice(i, 1);
          insert(item);
        } else {
          game.items[i] = item;
          change();
        }
      },
      op === "preview",
    );
  if (op === "copy") return insert(structuredClone(c), i);
  if (op === "remove") {
    if (confirm("Xóa câu hỏi này khỏi bộ đang soạn?")) {
      game.items.splice(i, 1);
      change();
    }
    return;
  }
  const next =
    op === "up"
      ? game.items.findLastIndex((v, j) => v.subject === station && j < i)
      : game.items.findIndex((v, j) => v.subject === station && j > i);
  if (next !== -1) {
    [game.items[i], game.items[next]] = [game.items[next], game.items[i]];
    change();
  }
}
export function start() {
  main.className = "library";
  $("#role").textContent = "GIÁO VIÊN";
  main.innerHTML =
    '<form class="gate"><small>SE SNAKE QUEST</small><h2>Ngân hàng câu hỏi</h2><label>PIN giáo viên<input name="pin" required type="password" autocomplete="off" placeholder="Xem trong cửa sổ máy chủ"></label><button class="primary">Mở thư viện →</button><a class="switch" href="/host">Về Host</a></form>';
  main.querySelector("form")!.onsubmit = (e) => {
    e.preventDefault();
    pin = String(new FormData(e.target as HTMLFormElement).get("pin"));
    run(list);
  };
  main.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "button[data-action]",
    );
    if (b) run(() => action(b.dataset.action!, Number(b.dataset.index)));
  };
  window.onbeforeunload = (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = true;
    }
  };
}
