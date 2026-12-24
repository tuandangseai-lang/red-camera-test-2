import { stations, bounds } from "../shared.ts";
import { issue, kinds, roles, type Config, type Item } from "../bank.ts";
export const esc = (x: unknown) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const input = (name: string, label: string, value: unknown = "", max = 500) =>
  `<label>${label}<input name="${name}" maxlength="${max}" value="${esc(value)}"></label>`;
const number = (
  name: string,
  label: string,
  value: number,
  min: number,
  max: number,
) =>
  `<label>${label}<input type="number" name="${name}" required min="${min}" max="${max}" value="${value}"></label>`;
const area = (name: string, label: string, value: unknown, max: number) =>
  `<label class="wide">${label}<textarea name="${name}" rows="2" maxlength="${max}">${esc(value)}</textarea></label>`;
const select = (name: string, label: string, options: object, value: unknown) =>
  `<label>${label}<select name="${name}">${Object.entries(options)
    .map(
      ([k, v]) =>
        `<option value="${k}" ${String(value) === k ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("")}</select></label>`;
function modal(title: string, body: string, action: string) {
  const d = document.createElement("dialog");
  d.className = "library";
  document.body.append(d);
  d.innerHTML = `<form><div class="bar"><h2>${title}</h2><button type="button" class="thin" id="cancel">Đóng ×</button></div>${body}<footer><span role="alert"></span><button class="primary">${action}</button></footer></form>`;
  d.onclose = () => d.remove();
  d.querySelector<HTMLButtonElement>("#cancel")!.onclick = () => d.close();
  d.showModal();
  return d;
}
export function configure(config: Config, save: (c: Config) => void) {
  const names = {
    hp: "HP thủ công",
    damage: "Sát thương",
    loss: "Mất đốt lần sai thứ 1",
    bonus: "Thưởng",
    seconds: "Giây / câu",
  };
  const d = modal(
    "Cấu hình trận đấu",
    `<div class="grid4">${number("initial", "Đốt ban đầu", config.initial, 1, 100)}${stations.map((s, i) => number("m" + i, s + " · phút", config.minutes[i], 1, 120)).join("")}</div><h3>Điểm cá nhân</h3><p>Nhập số đốt thưởng và số đốt phạt từ 0 đến 20. Bỏ trống bài làm không mất đốt.</p>
 ${Object.entries(config.points)
   .map(
     ([k, p]) =>
       `<div class="scoreline"><b>${roles[k as keyof typeof roles]}</b>${number(k + "0", "Đúng · cộng", p[0], 0, 20)}${number(k + "1", "Sai · trừ", p[1], 0, 20)}</div>`,
   )
   .join("")}
 <details><summary>Cài đặt Boss từng trạm (nâng cao)</summary><p>HP tự động được tính theo số học sinh và kết quả trước Boss, rồi khóa khi bắt đầu trận. Lần sai thứ 1, 2, 3 mất tương ứng 1×, 2×, 3× mức phạt đầu tiên, mặc định tổng 6 đốt. Sai đủ 3 lần bị hạ, trở lại ở trạm tiếp theo với số đốt còn lại. Thân tối thiểu 1 đốt.</p>${stations.map((s, i) => `<h4>${s}</h4>${select(i + "autoHP", "Cách tính HP", { 1: "Tự động theo kết quả của lớp", 0: "Đặt HP thủ công" }, config.boss[i].autoHP === false ? 0 : 1)}<div class="grid5">${(Object.keys(bounds) as (keyof typeof bounds)[]).map((k) => number(i + k, names[k], config.boss[i][k], ...bounds[k])).join("")}</div>`).join("")}</details>`,
    "Áp dụng",
  );
  const f = d.querySelector("form")!;
  f.onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(f),
      n = (key: string) => Number(data.get(key));
    const c = structuredClone(config);
    c.initial = n("initial");
    c.minutes = stations.map((_, i) => n("m" + i));
    for (const k of Object.keys(c.points) as (keyof Config["points"])[])
      c.points[k] = [n(k + "0"), n(k + "1")];
    c.boss.forEach((b, i) => {
      for (const k of Object.keys(bounds) as (keyof typeof bounds)[])
        b[k] = n(i + k);
      b.autoHP = n(i + "autoHP") === 1;
    });
    save(c);
    d.close();
  };
}
export function edit(c: Item, save: (item: Item) => void, preview = false) {
  const d = modal(
    "Biên soạn câu hỏi",
    `<div class="editor"><div class="fields">
 ${select("subject", "Môn học", stations, c.subject)}${select("grade", "Khối lớp", { 6: 6, 7: 7, 8: 8, 9: 9 }, c.grade)}
 ${input("topic", "Chủ đề kiến thức", c.topic, 120)}${number("seconds", "Gợi ý (giây)", c.seconds, 1, 7200)}
 ${select("kind", "Loại câu hỏi", kinds, c.kind)}${select("role", "Vai trò", roles, c.role)}
 ${area("text", "Nội dung", c.text, 3000)}
 <div class="wide">${input("image", "Liên kết ảnh HTTPS hoặc tải tệp bên dưới", c.image?.startsWith("data:") ? "" : c.image, 2048)}
 <input type="file" aria-label="Tải ảnh" accept="image/jpeg,image/png,image/gif,image/webp"><button type="button" class="thin" id="removeImg">Bỏ ảnh</button></div>
 ${input("alt", "Mô tả ảnh", c.alt)}
 <div class="wide fields" id="options">${["A", "B", "C", "D"].map((v, i) => input("o" + i, "Phương án " + v, c.options?.[i])).join("")}</div>
 <div class="wide" id="answer"></div>
 ${area("explanation", "Lời giải thích", c.explanation, 3000)}${area("focus", "Kiến thức cần ghi nhớ", c.focus, 1500)}
 </div><div class="phoneBox"><small>XEM TRƯỚC · HỌC SINH</small><div id="phone"></div></div></div>`,
    "Áp dụng câu hỏi",
  );
  const f = d.querySelector("form")!,
    status = f.querySelector("footer span")!;
  const field = (name: string) =>
    f.elements.namedItem(name) as HTMLInputElement;
  const get = (name: string) => field(name)?.value.trim() || "";
  let embedded = c.image?.startsWith("data:") ? c.image : "";
  function adjust() {
    const kind = get("kind");
    f.querySelector<HTMLElement>("#options")!.hidden = kind !== "choice";
    const last = kind === c.kind ? c.answer : "";
    const opts = kind === "choice" ? ["A", "B", "C", "D"] : ["Đúng", "Sai"];
    f.querySelector("#answer")!.innerHTML =
      kind === "choice" || kind === "boolean"
        ? select(
            "answer",
            "Đáp án đúng",
            opts,
            Math.max(0, c.options?.indexOf(last) ?? 0),
          )
        : area(
            "answer",
            kind === "essay" ? "Tiêu chí chấm" : "Đáp án chính xác",
            last,
            1200,
          ) +
          (kind === "short"
            ? input(
                "accepted",
                "Chấp nhận thêm, ngăn cách bằng |",
                c.accepted?.join(" | "),
                1500,
              )
            : "");
  }
  function collect(): Item {
    const kind = get("kind") as Item["kind"];
    const options =
      kind === "choice"
        ? [0, 1, 2, 3].map((i) => get("o" + i))
        : kind === "boolean"
          ? ["Đúng", "Sai"]
          : undefined;
    const answer = options ? options[Number(get("answer"))] : get("answer");
    const accepted = get("accepted")
      .split("|")
      .map((x) => x.trim().toLocaleLowerCase("vi"))
      .filter(Boolean);
    return {
      subject: Number(get("subject")),
      grade: Number(get("grade")),
      topic: get("topic"),
      seconds: Number(get("seconds")),
      kind,
      role: get("role") as Item["role"],
      text: get("text"),
      image: embedded || get("image") || undefined,
      alt: get("alt"),
      options,
      answer,
      accepted: accepted.length ? accepted : undefined,
      explanation: get("explanation"),
      focus: get("focus"),
    };
  }
  function paint() {
    const item = collect();
    const img = item.image;
    f.querySelector("#phone")!.innerHTML =
      `<small>${stations[item.subject]} · ${roles[item.role]}</small><h3>${esc(item.text) || "Nội dung câu hỏi"}</h3>
 ${img && /^(https:\/\/|data:image\/|\/forces.svg)/.test(img) ? `<img src="${esc(img)}" alt="${esc(item.alt)}">` : ""}
 <p>${kinds[item.kind]} · Đang nhận bài</p>
 ${item.options?.map((v, i) => `<div class="opt"><b>${"ABCD"[i]}</b> ${esc(v)}</div>`).join("") || '<textarea disabled placeholder="Nhập câu trả lời…"></textarea>'}
 <button disabled class="primary">Nộp bài</button>`;
  }
  adjust();
  paint();
  f.oninput = (e) => {
    if (e.target === field("kind")) adjust();
    if (e.target === field("image")) embedded = "";
    paint();
  };
  const file = f.querySelector<HTMLInputElement>("[type=file]")!;
  file.onchange = () => {
    const image = file.files?.[0];
    if (!image) return;
    if (
      image.size > 1048576 ||
      !/^image\/(png|jpeg|gif|webp)$/.test(image.type)
    ) {
      status.textContent = "Chọn ảnh tối đa 1 MB.";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      embedded = String(reader.result);
      field("image").value = "";
      paint();
      status.textContent = "Đã nhúng ảnh.";
    };
    reader.readAsDataURL(image);
  };
  f.querySelector<HTMLButtonElement>("#removeImg")!.onclick = () => {
    file.value = "";
    embedded = "";
    field("image").value = "";
    paint();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const item = collect(),
      err = issue(item);
    if (err) {
      status.textContent = err;
      return;
    }
    save(item);
    d.close();
  };
  if (preview) {
    d.classList.add("preview");
    d.querySelector("h2")!.textContent = "Giao diện học sinh";
  }
}
