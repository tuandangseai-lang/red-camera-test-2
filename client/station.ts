import {
  stations,
  type QuizView,
  type Player,
  type Submission,
  type Feedback,
} from "../shared.ts";
import "./station.css";

const esc = (v: unknown) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const roles: Record<string, string> = {
  common: "Câu bắt buộc",
  challenge: "Thử thách",
  recovery: "Phục hồi",
};
const fields: Record<keyof Feedback, string> = {
  answer: "Đáp án",
  explanation: "Giải thích",
  focus: "Ghi nhớ",
};
const action = (op: string, label: string, extra = "", cls = "") =>
  `<button type="button" class="${cls}" data-station="${op}" ${extra}>${label}</button>`;
function status(a?: Partial<Submission>) {
  return !a
    ? "Bỏ lỡ"
    : a.skipped
      ? "Đã bỏ qua"
      : a.correct === null || a.correct === undefined
        ? "Chờ cô chấm"
        : a.correct
          ? "Đúng"
          : "Chưa đúng";
}
function solution(item: Partial<Feedback>, shown: (keyof Feedback)[]) {
  return shown
    .map((k) =>
      item[k]
        ? `<p class="station-solution"><b>${fields[k]}</b><span>${esc(item[k])}</span></p>`
        : "",
    )
    .join("");
}
export function stationSignature(q: QuizView, role: string) {
  const t = q.stationTask!;
  return JSON.stringify([
    q.station,
    q.stationTitle,
    q.stationCount,
    t.phase,
    t.revealed,
    t.active,
    t.activeKey,
    t.taskEnd,
    t.mandatoryDone,
    t.options,
    q.mine,
    q.shown,
    t.items,
    role === "host" ? t.papers : null,
    role === "player" ? null : t.roster,
  ]);
}
export function stationHTML(
  q: QuizView,
  role: string,
  players: Player[],
  me: string,
) {
  const t = q.stationTask!,
    host = role === "host",
    player = role === "player",
    card = q.question,
    title = q.stationTitle ?? stations[q.station] ?? `Trạm ${q.station + 1}`;
  let html = `<div class="station-top"><div><small>TRẠM ${q.station + 1} / ${q.stationCount ?? 3}</small><h2>${["⚡", "⚗️", "🌱"][q.station] ?? "🔬"} ${esc(title)}</h2></div><div class="station-time"><small>Thời gian trạm</small><time id="stationClock">--:--</time></div></div>`;
  if (player) {
    html += `<div class="station-progress" aria-label="Tiến độ câu bắt buộc">${Array.from({ length: t.mandatoryTotal }, (_, i) => `<span class="${i < t.mandatoryDone ? "done" : t.active === i ? "current" : ""}">${i < t.mandatoryDone ? "✓" : i + 1}</span>`).join("")}<p>${Math.min(t.mandatoryDone, t.mandatoryTotal)}/${t.mandatoryTotal} câu bắt buộc</p></div>`;
    if (t.phase === "ready")
      html += `<div class="station-wait"><h3>Sẵn sàng khám phá!</h3><p>Hoàn thành 3 câu bắt buộc, sau đó chọn thử thách hoặc phục hồi. Đáp án sẽ hiện khi kết thúc trạm.</p><p>Chờ cô bắt đầu trạm…</p></div>`;
    if (t.phase === "working") {
      if (card && t.active !== undefined) {
        const optional = t.mandatoryDone >= t.mandatoryTotal;
        html += `<section class="student-question"><div class="station-question-meta"><b>${optional ? roles[t.options.find((o) => o.index === t.active)?.role ?? "challenge"] : `Câu bắt buộc ${t.active + 1}/${t.mandatoryTotal}`}</b>${!optional ? '<time id="taskClock">--:--</time>' : ""}</div><h3>${esc(card.text)}</h3>`;
        if (card.image)
          html += `<img src="${esc(card.image)}" alt="${esc(card.alt || "Hình minh họa câu hỏi")}">`;
        if (!q.mine) {
          html += `<form id="stationResponse" data-key="${t.activeKey ?? t.active}">`;
          if (card.options)
            html += `<div class="choices">${card.options.map((v, i) => `<label><input type="radio" name="value" value="${i}" required><b>${"ABCD"[i]}</b><span>${esc(v)}</span></label>`).join("")}</div>`;
          else
            html += `<textarea name="value" maxlength="1200" rows="${card.kind === "essay" ? 5 : 2}" required aria-label="Bài làm" placeholder="Nhập câu trả lời của em…"></textarea>`;
          html += `<button id="stationSubmit" class="primary">Nộp bài</button></form>`;
          if (optional)
            html += action(
              "skip",
              "Bỏ qua câu này",
              `data-target="${t.active}"`,
              "quiet",
            );
        } else
          html += `<div class="station-receipt"><b>✓ Đã nhận bài</b><p>${esc(q.mine.value)}</p><small>Kết quả hiện khi kết thúc trạm.</small></div>`;
        html += `</section>`;
      } else if (t.mandatoryDone < t.mandatoryTotal)
        html += `<p class="station-wait">Đang chuyển sang câu bắt buộc tiếp theo…</p>`;
      if (t.mandatoryDone >= t.mandatoryTotal) {
        html += `<div class="station-choice-heading"><h3>Chọn nhiệm vụ tiếp theo</h3><p>Em có thể làm theo thứ tự tùy thích hoặc bỏ qua. Câu phục hồi chỉ được thưởng nếu em sai hoặc bỏ lỡ câu bắt buộc.</p></div><div class="station-options">`;
        for (const o of t.options) {
          const available = o.status === "available",
            selected = t.active === o.index;
          const label = {
            available: selected ? "Đang làm" : "Chưa làm",
            submitted: "✓ Đã nộp",
            skipped: "Đã bỏ qua",
            expired: "Hết giờ",
          }[o.status];
          html += `<article class="station-option ${o.role} ${selected ? "selected" : ""}"><span class="station-option-icon">${o.role === "recovery" ? "🌱" : "⚡"}</span><small>${roles[o.role]}</small><h4>${esc(o.text)}</h4><p>${label}</p>${available ? `<div>${action("choose", selected ? "Đang làm câu này" : "Chọn làm", `data-target="${o.index}" ${selected ? "disabled" : ""}`)}${action("skip", "Bỏ qua", `data-target="${o.index}"`, "quiet")}</div>` : ""}</article>`;
        }
        html += `</div>`;
        if (!card && t.options.every((o) => o.status !== "available"))
          html += `<div class="station-wait"><h3>Em đã hoàn thành lượt làm bài!</h3><p>Các bạn vẫn đang làm bài. Rắn của em tiếp tục khám phá trong sân.</p></div>`;
      }
    }
    if (t.phase === "review" || t.phase === "scored") {
      if (!t.revealed)
        html += `<div class="station-wait"><h3>Đã kết thúc trạm</h3><p>Chờ cô mở kết quả và chữa bài.</p></div>`;
      else {
        const p = players.find((p) => p.id === me);
        html += `<div class="station-myresult"><span>🐍</span><div><h3>${t.phase === "scored" ? "Đã chốt điểm" : "Cùng chữa bài"}</h3><p>Rắn của em có <b><span id="mySnakeLength">${p?.length ?? "…"}</span> đốt</b>${t.phase === "review" ? " · Cô đang kiểm tra kết quả." : ""}</p></div></div><div class="station-results">`;
        for (const item of t.items ?? []) {
          const a = item.mine;
          html += `<details class="station-result ${a?.correct ? "correct" : a?.correct === false && !a.skipped ? "wrong" : ""}"><summary><span>${roles[item.role] || item.role} · ${esc(item.text)}</span><b>${status(a)}</b></summary><p><b>Bài của em:</b> ${esc(a?.value || (a?.skipped ? "Đã bỏ qua" : "Chưa nộp"))}</p>${solution(item, q.shown)}${a && a.correct !== null ? `<small>${a.points > 0 ? "+" : ""}${a.points} đốt${item.role === "recovery" && a.correct && !a.points ? " · Ôn tập, không đủ điều kiện nhận thưởng phục hồi" : ""}</small>` : ""}</details>`;
        }
        html += `</div>`;
      }
    }
    return html;
  }
  if (t.phase === "ready") {
    html += `<div class="station-intro"><h3>Chinh phục ${esc(title)}</h3><p>3 câu bắt buộc → 2 thử thách và 1 phục hồi tùy chọn → cùng chữa bài → đấu Boss.</p>${host ? action("start", "▶ Bắt đầu trạm", "", "primary station-main") : "<p>Chờ giáo viên bắt đầu.</p>"}</div>`;
  } else if (t.phase === "working") {
    html += `<div class="station-intro"><h3>Cả lớp đang làm bài</h3><p>Các câu bắt buộc tự chuyển theo đồng hồ. Học sinh tự chọn các nhiệm vụ còn lại. Kết quả được giữ kín đến cuối trạm.</p>${host ? action("close", "Kết thúc trạm & chữa bài", "", "primary station-main") : ""}</div>`;
  }
  if (t.roster?.length && (t.phase === "ready" || t.phase === "working"))
    html += `<div class="station-roster">${t.roster.map((p) => `<div><b>${esc(players.find((person) => person.id === p.id)?.name || p.name)}</b><progress value="${p.completed}" max="${p.total}"></progress><span>${p.completed}/${p.total}</span></div>`).join("")}</div>`;
  if (t.phase === "review" || t.phase === "scored") {
    if (!t.revealed)
      html += host
        ? action("reveal", "Chữa bài", "", "primary station-main")
        : "<p>Chờ giáo viên công bố kết quả.</p>";
    else {
      if (host) {
        html += `<div class="station-review-actions"><div><h3>${t.phase === "scored" ? "Đã hoàn tất chữa bài" : "Cùng chữa bài"}</h3><p>${q.pending ? `${q.pending} bài cần cô tích đúng/sai bên dưới. Rắn cập nhật ngay khi chấm.` : t.phase === "scored" ? "Sẵn sàng cùng cả lớp đấu Boss. Cô vẫn có thể điều chỉnh bài trước khi bắt đầu." : "Các câu có đáp án đã được chấm và cập nhật số đốt. Cô có thể hoàn tất chữa bài."}</p></div>${t.phase === "scored" ? action("boss", "Bắt đầu Boss", "", "primary station-main") : action("score", "Hoàn tất chữa bài", q.pending ? "disabled" : "", "primary station-main")}</div><label class="station-reveal"><input id="stationReveal" type="checkbox" ${q.shown.length ? "checked" : ""}>Hiện đáp án & lời giải cho cả lớp</label>`;
      }
      const papers = t.papers ?? [];
      const manual = (paper: (typeof papers)[number]) =>
        Object.values(paper.answers).some(
          (a) =>
            !a.exempt &&
            !a.skipped &&
            (a.correct === null || !!a.assessments?.length),
        );
      const rows = (paper: (typeof papers)[number], submittedOnly = false) =>
        players
          .filter((p) => !submittedOnly || !!paper.answers[p.id])
          .map((p) => {
            const a = paper.answers[p.id];
            return `<div class="station-paper ${a?.correct === null ? "needs-grade" : ""}"><div><b>${esc(p.name)}</b><p>${esc(a?.value || (a?.skipped ? "Đã bỏ qua" : "Chưa nộp"))}</p><small>${status(a)}${a && a.correct !== null && !a.skipped ? ` · ${a.points > 0 ? "+" : ""}${a.points} đốt đã cập nhật` : ""}</small></div>${a && !a.skipped && !a.exempt ? `<div class="grading" aria-label="Chấm bài ${esc(p.name)}">${[true, false].map((correct) => action("grade", correct ? "✓ Đúng" : "✕ Sai", `data-target="${paper.index}" data-id="${esc(p.id)}" data-correct="${correct}" aria-pressed="${a.correct === correct}"`)).join("")}</div>` : ""}</div>`;
          })
          .join("");
      if (host) {
        const direct = papers.filter(manual);
        if (direct.length)
          html += `<section class="station-direct-grading"><h3>${q.pending ? "Bài cần cô chấm" : "Bài cô đã chấm"}</h3><p>Tích đúng hoặc sai. Số đốt của học sinh và rắn trong sân cập nhật ngay.</p>${direct.map((paper) => `<section class="station-manual-question" data-manual-question="${paper.index}"><header><small>${roles[paper.role] || paper.role}</small><h4>${esc(paper.text)}</h4></header>${solution(paper, q.shown)}${rows(paper, true)}</section>`).join("")}</section>`;
      }
      if (!papers.length && role === "display")
        html += `<p>Cô đang chữa bài cùng cả lớp.</p>`;
      for (const paper of papers) {
        if (host && manual(paper)) continue;
        const pending = Object.values(paper.answers).filter(
          (a) => a.correct === null && !a.skipped,
        ).length;
        html += `<details class="station-teacher-question" ${!host || pending ? "open" : ""}><summary><small>${roles[paper.role] || paper.role}</small><span>${esc(paper.text)}</span></summary>${solution(paper, q.shown)}`;
        if (host) {
          html += `<details class="station-grading" ${pending ? "open" : ""}><summary>${pending ? `${pending} bài cần chấm` : "Xem bài làm & điều chỉnh đặc biệt"}</summary>`;
          html += rows(paper);
          html += `</details>`;
        }
        html += `</details>`;
      }
    }
  }
  return html;
}
export function bindStation(
  root: HTMLElement,
  q: QuizView,
  send: (data: object) => void,
  tell: (s: string) => void,
) {
  root.querySelectorAll<HTMLButtonElement>("[data-station]").forEach(
    (b) =>
      (b.onclick = () => {
        const { station, target, id, correct } = b.dataset;
        send({
          op: "station:" + station,
          ...(target === undefined ? {} : { target: Number(target) }),
          ...(id ? { id } : {}),
          ...(correct === undefined ? {} : { correct: correct === "true" }),
        });
      }),
  );
  const reveal = root.querySelector<HTMLInputElement>("#stationReveal");
  if (reveal)
    reveal.onchange = () => send({ op: "station:show", field: "all" });
  const form = root.querySelector<HTMLFormElement>("#stationResponse");
  if (form)
    form.onsubmit = (e) => {
      e.preventDefault();
      const raw = String(new FormData(form).get("value") ?? "");
      const value = q.question?.options
        ? q.question.options[Number(raw)]
        : raw.trim();
      if (!raw.trim() || !value) return tell("Hãy nhập câu trả lời.");
      const submit = form.querySelector<HTMLButtonElement>("button");
      if (submit) submit.disabled = true;
      send({ op: "station:submit", target: q.stationTask!.active, value });
      // The authoritative receipt arrives over the socket. A retry remains possible after a lost acknowledgement.
      setTimeout(() => {
        if (submit?.isConnected) submit.disabled = false;
      }, 5000);
    };
}
export function tickStation(q: QuizView, offset: number) {
  const t = q.stationTask!;
  const now = Date.now() + offset;
  const timer = (id: string, end: number | undefined, fallback: number) => {
    const el = document.getElementById(id);
    if (!el) return;
    const seconds = Math.max(0, Math.ceil((end ? end - now : fallback) / 1000));
    el.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    el.classList.toggle(
      "urgent",
      !!end && seconds <= (id === "taskClock" ? 10 : 60),
    );
  };
  timer(
    "stationClock",
    t.phase === "working" ? t.end : undefined,
    t.phase === "ready" ? q.duration : 0,
  );
  timer("taskClock", t.taskEnd, 0);
  if (
    t.phase === "working" &&
    ((t.end && now >= t.end) || (t.taskEnd && now >= t.taskEnd))
  ) {
    const submit = document.querySelector<HTMLButtonElement>("#stationSubmit");
    if (submit) submit.disabled = true;
  }
}
