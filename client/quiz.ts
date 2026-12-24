import {
  stations,
  type QuizView,
  type Player,
  type Feedback,
} from "../shared.ts";
import type { Socket } from "socket.io-client";
import { scene, settings, penaltySummary } from "./battle.ts";
import { summaryHTML, bindSummary } from "./summary.ts";
import {
  stationHTML,
  stationSignature,
  bindStation,
  tickStation,
} from "./station.ts";
const safe = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const labels: Feedback = {
  answer: "Đáp án",
  explanation: "Giải thích",
  focus: "Kiến thức trọng tâm",
};
const names = {
  choice: "Chọn một đáp án",
  boolean: "Đúng / Sai",
  short: "Trả lời ngắn",
  number: "Tính toán",
  essay: "Tự luận",
};
export function setupQuiz(
  socket: Socket,
  role: string,
  tell: (s: string) => void,
) {
  let players: Player[] = [],
    me = "",
    current: QuizView | undefined,
    offset = 0,
    synced = false,
    signature = "";
  const host = role === "host",
    player = role === "player";
  socket.on("session", (s) => {
    me = s.id;
  });
  function sync() {
    if (!socket.connected) return;
    const before = Date.now();
    socket.timeout(3000).emit("clock", (err: unknown, server: number) => {
      if (!err) {
        offset = server - (before + Date.now()) / 2;
        synced = true;
      }
    });
  }
  socket.on("connect", sync);
  setInterval(sync, 15000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  function sendAction(data: object, q: QuizView) {
    const op = "op" in data ? String(data.op) : "";
    socket.timeout(5000).emit(
      "quiz:action",
      {
        ...data,
        ...(q.reviewing &&
        op &&
        !op.startsWith("station:") &&
        !op.startsWith("review:")
          ? { op: "review:" + op }
          : {}),
        revision: q.revision,
      },
      (err: unknown, msg: string) => {
        if (err || msg)
          tell(err ? "Chưa nhận xác nhận. Kiểm tra kết nối." : msg);
      },
    );
  }
  window.addEventListener("se:station-end", () => {
    if (host && current?.stationTask?.phase === "working")
      sendAction({ op: "station:close" }, current);
  });
  function tick() {
    if (current?.stationTask) return tickStation(current, offset);
    const node = document.querySelector<HTMLElement>("#clock");
    if (!current || !node) return;
    const left = Math.max(
      0,
      Math.ceil(
        (current.expired
          ? 0
          : current.end
            ? Math.min(current.duration, current.end - Date.now() - offset)
            : current.duration) / 1000,
      ),
    );
    const fmt = (n: number) => String(n).padStart(2, "0");
    node.textContent = fmt(Math.floor(left / 60)) + ":" + fmt(left % 60);
    node.classList.toggle("urgent", left <= 60);
  }
  setInterval(tick, 250);
  socket.on("quiz", (q: QuizView) => {
    const root = document.querySelector<HTMLElement>("#quiz");
    if (!root) return;
    if (!synced) offset = q.now - Date.now();
    const strike =
      !!q.battle?.last &&
      q.step === "result" &&
      !!current &&
      (current.step === "locked" || current.step === "open");
    current = q;
    window.dispatchEvent(new CustomEvent("se:quiz", { detail: q }));
    const station =
      q.stationTitle ?? stations[q.station] ?? `Trạm ${q.station + 1}`;
    if (q.stationTask) {
      const key = "station-" + stationSignature(q, role);
      if (signature !== key) {
        const draft = root.querySelector<HTMLFormElement>("#stationResponse");
        const saved = draft
          ? { key: draft.dataset.key, value: new FormData(draft).get("value") }
          : undefined;
        const editing = draft?.contains(document.activeElement);
        const selection =
          editing && document.activeElement instanceof HTMLTextAreaElement
            ? [
                document.activeElement.selectionStart,
                document.activeElement.selectionEnd,
              ]
            : undefined;
        signature = key;
        root.innerHTML = stationHTML(q, role, players, me);
        const next = root.querySelector<HTMLFormElement>("#stationResponse");
        if (
          next &&
          saved &&
          saved.key === next.dataset.key &&
          saved.value !== null
        ) {
          const input = next.querySelector<HTMLTextAreaElement>("textarea");
          if (input) {
            input.value = String(saved.value ?? "");
            if (editing) input.focus({ preventScroll: true });
            if (selection) input.setSelectionRange(selection[0], selection[1]);
          } else
            next
              .querySelectorAll<HTMLInputElement>('input[name="value"]')
              .forEach((i) => {
                i.checked = i.value === saved.value;
                if (editing && i.checked) i.focus({ preventScroll: true });
              });
        }
        bindStation(root, q, (data) => sendAction(data, current ?? q), tell);
        window.dispatchEvent(
          new CustomEvent("se:quiz-rendered", { detail: q }),
        );
      }
      tick();
      return;
    }
    const key = [q.revision, !!q.mine, q.station, q.index].join("-");
    if (signature === key) {
      const counter = root.querySelector("#received");
      if (counter) counter.textContent = String(q.count);
      return;
    }
    signature = key;
    tell("");
    const card = q.question,
      result = q.step === "result",
      review = q.step === "locked" || result;
    function button(op: string, label: string, extra = "") {
      return (
        '<button type="button" data-op="' +
        op +
        '" ' +
        extra +
        ">" +
        label +
        "</button>"
      );
    }
    const fight = q.battle;
    const fighting = !!fight && q.step !== "boss";
    let html =
      '<div class="qtop"><small>' +
      station +
      " • " +
      (q.step === "done"
        ? "Tổng kết"
        : q.reviewing
          ? "Củng cố cuối buổi"
          : q.step === "boss"
            ? "Boss"
            : fighting
              ? "Boss • Câu " +
                (q.index - q.personal + 1) +
                "/" +
                (q.total - q.personal)
              : "Câu " + (q.index + 1) + "/" + q.personal + " • " + q.topic) +
      "</small>" +
      (q.step === "boss" ||
      q.step === "done" ||
      ((fighting || q.reviewing) && review)
        ? ""
        : '<time id="clock"></time>') +
      "</div>";
    if (fight && !q.stationResult) html += scene(q, players, strike);
    if (q.stationResult && !q.reviewing) {
      const ceremony = q.stationResult;
      const winnerNames = (kind: "warrior" | "king") =>
        ceremony.players
          .filter((p) => p[kind])
          .map((p) => safe(p.name))
          .join(", ");
      html += `<section class="station-ceremony ${ceremony.won ? "won" : "lost"}" aria-label="Vinh danh ${safe(ceremony.title)}"><div class="ceremony-heading"><span aria-hidden="true">${ceremony.won ? "🏆" : "🛡️"}</span><div><small>KẾT QUẢ TRẠM</small><h2>${ceremony.won ? "Chiến thắng!" : "Đã hoàn thành trận đấu"}</h2><p>${safe(ceremony.title)} · ${ceremony.won ? "Cả đội đã đánh bại Boss." : "Boss vẫn còn HP. Cùng ôn lại để tiến bộ nhé!"}</p></div></div><div class="ceremony-badges"><article class="ceremony-badge warrior"><span aria-hidden="true">⚔️</span><h3>Dũng sĩ ${safe(ceremony.title)}</h3><p>${winnerNames("warrior") || "Chưa mở khóa trong trận này"}</p><small>Đóng góp sát thương và cùng đội đánh bại Boss</small></article><article class="ceremony-badge king"><span aria-hidden="true">👑</span><h3>Vua rắn ${safe(ceremony.title)}</h3><p>${winnerNames("king") || "Chưa có học sinh được vinh danh"}</p><small>Rắn còn nhiều đốt nhất khi kết thúc trạm · Đồng hạng cùng nhận danh hiệu</small></article></div><h3>Bảng xếp hạng của trạm</h3><div class="ceremony-ranking" role="table" aria-label="Xếp hạng trạm"><div class="ceremony-rank-head" role="row"><span role="columnheader">Hạng</span><span role="columnheader">Học sinh</span><span role="columnheader">Sát thương</span><span role="columnheader">Đốt còn lại</span></div>${ceremony.players.map((p) => `<div data-defeated="${fight?.defeated?.includes(p.id) ?? false}" class="ceremony-rank-row ${p.id === me ? "mine" : ""}" role="row"><b role="cell">${p.rank}</b><span role="cell">${safe(p.name)}${p.id === me ? " (em)" : ""}${p.warrior ? " ⚔️" : ""}${p.king ? " 👑" : ""}${fight?.defeated?.includes(p.id) ? '<small class="ceremony-defeated">✕ Bị hạ · Trở lại ở trạm sau</small>' : ""}</span><span role="cell">${p.damage}</span><b role="cell">${p.length}</b></div>`).join("")}</div><p class="ceremony-saved">Danh hiệu và thành tích trạm được lưu trong phiên chơi này. Số đốt được giữ khi chơi tiếp sang trạm mới.</p>`;
      if (host) {
        html +=
          '<div class="ceremony-actions">' +
          button(
            "advance",
            q.station === (q.stationCount ?? 3) - 1
              ? "Xem tổng kết"
              : "Tiếp tục trạm kế tiếp",
          );
        if (q.station < (q.stationCount ?? 3) - 1)
          html += button("finish-stations", "Khép lại buổi chơi");
        html += "</div>";
      } else
        html +=
          '<p class="ceremony-wait">Chờ cô chọn chơi tiếp hoặc tổng kết buổi học.</p>';
      if (q.feedback && q.shown.length) {
        html +=
          '<details class="ceremony-final-answer"><summary>Ôn lại câu Boss cuối</summary><p>' +
          safe(q.question?.text ?? "") +
          "</p>";
        for (const k of q.shown) {
          const value = q.feedback[k];
          if (value)
            html +=
              '<div class="solution"><b>' +
              labels[k] +
              "</b> · " +
              safe(value) +
              "</div>";
        }
        html += "</details>";
      }
      html += "</section>";
    } else if (q.step === "done") {
      if (q.report) html += summaryHTML(q.report, host, me);
    } else if (q.step === "boss") {
      html +=
        "<h2>Chuẩn bị Boss " +
        station +
        "</h2><p>Đã hoàn tất chấm bài tại trạm.</p>";
      if (host) html += settings(fight!.rules);
      else
        html +=
          "<p>Chờ giáo viên bắt đầu " +
          (q.total - q.personal) +
          " câu chiến đấu.</p>";
    } else {
      if (q.reviewing)
        html +=
          "<p>Ôn lại câu đã sai hoặc bỏ lỡ. Kết quả được lưu riêng, độ dài rắn giữ nguyên.</p>";
      else if (fight) {
        const r = fight.rules;
        html +=
          '<div class="qmeta">Đúng gây ' +
          r.damage +
          " sát thương · " +
          penaltySummary(fight) +
          " · Thắng +" +
          r.bonus +
          " đốt · " +
          r.seconds +
          " giây/câu</div>";
        if (q.expired)
          html += '<p class="warn">Hết giờ câu Boss. Đã khóa nhận bài.</p>';
        if (host && (q.step === "open" || q.step === "result")) {
          html +=
            '<details class="technical-roster"><summary>Hỗ trợ học sinh gặp lỗi kỹ thuật</summary><p class="boss-caption">Chọn học sinh không nộp được vì lỗi kết nối để miễn phạt câu này.</p>';
          for (const p of players.filter(
            (p) => !fight.roster || fight.roster.includes(p.id),
          )) {
            const exempt = fight.exemptIds?.includes(p.id);
            html +=
              '<div class="paper"><b>' +
              safe(p.name) +
              "</b>" +
              button(
                "technical",
                exempt ? "✓ Đã miễn phạt" : "Miễn phạt kỹ thuật",
                'data-id="' +
                  p.id +
                  '" aria-pressed="' +
                  !!exempt +
                  '"' +
                  (exempt ? " disabled" : ""),
              ) +
              "</div>";
          }
          html += "</details>";
        }
      } else if (q.expired)
        html +=
          '<p class="warn">Hết giờ trạm. Đã khóa nhận bài. ' +
          (q.pending
            ? "Chấm xong các bài còn lại trước khi sang Boss."
            : "Chuẩn bị chuyển sang Boss.") +
          "</p>";
      if (q.step === "ready" && !q.expired) {
        html +=
          "<h3>" +
          (q.index === 0 ? "Sẵn sàng vào trạm" : "Chờ mở câu tiếp theo") +
          "</h3>";
        if (!q.end && !fight) html += "<p>Đồng hồ bắt đầu khi mở câu 1.</p>";
        if (host)
          html += button(
            "open",
            "Mở câu " + (fight ? q.index - q.personal + 1 : q.index + 1),
          );
      }
      if (card) {
        html += "<h3>" + safe(card.text) + "</h3>";
        if (host && q.suggested)
          html += "<small>Gợi ý " + q.suggested + " giây</small>";
        if (card.image)
          html +=
            '<img src="' +
            card.image +
            '" alt="' +
            safe(card.alt || "").replaceAll('"', "&quot;") +
            '">';
        if (q.recovery)
          html +=
            "<p>" +
            (q.eligible === false
              ? "Em đã đúng tất cả câu chung. Câu này chỉ để ôn tập."
              : "Chỉ thưởng nếu sai hoặc bỏ lỡ ít nhất 1 câu chung tại trạm này.") +
            "</p>";
        const active = player && q.step === "open" && !q.mine;
        html +=
          '<div class="qmeta">' +
          names[card.kind] +
          " · " +
          (result ? "Đã công bố" : review ? "Đã khóa" : "Đang nhận bài") +
          (player
            ? ""
            : ' · <span id="received">' +
              q.count +
              "</span>/" +
              players.length +
              " đã nộp") +
          "</div>";
        if (active) html += '<form id="response">';
        if (card.options)
          html +=
            '<div class="choices">' +
            card.options
              .map(
                (v, i) =>
                  "<label>" +
                  (active
                    ? '<input type="radio" name="value" value="' +
                      i +
                      '" required>'
                    : "") +
                  "<b>" +
                  "ABCD"[i] +
                  "</b> " +
                  safe(v) +
                  "</label>",
              )
              .join("") +
            "</div>";
        else if (active)
          html +=
            '<textarea name="value" maxlength="1200" required rows="' +
            (card.kind === "essay" ? 5 : 2) +
            '" aria-label="Bài làm" placeholder="Nhập câu trả lời…"></textarea>';
        if (active) html += "<button>Nộp bài</button></form>";
        if (player) {
          if (q.mine)
            html +=
              '<p class="paper">Đã nộp · ' + safe(q.mine.value || "") + "</p>";
          else if (review) html += "<p>Em chưa nộp bài.</p>";
          if (result && fight && q.mine)
            html +=
              "<h3>" +
              (q.mine.exempt
                ? "Đã được miễn phạt do lỗi kỹ thuật"
                : q.mine.correct
                  ? "Đúng · Gây " + fight.rules.damage + " sát thương"
                  : q.mine.points
                    ? "Chưa đúng · Mất " + Math.abs(q.mine.points) + " đốt"
                    : "Chưa đúng · Giữ nguyên số đốt") +
              "</h3>";
          else if (result && q.mine)
            html +=
              "<h3>" +
              (q.mine.correct ? "Chính xác" : "Chưa đúng") +
              (Number(q.mine.points) >= 0 ? " · +" : " · ") +
              q.mine.points +
              " đốt</h3>";
        }
        if (host && q.step === "open")
          html += button("lock", "Khóa nhận đáp án");
        if (host && review && !(result && fight)) {
          html += "<h4>Chấm bài · " + q.pending + " bài chờ</h4>";
          for (const p of players) {
            const a = q.papers?.[p.id];
            html +=
              '<div class="paper"><b>' +
              safe(p.name) +
              "</b> · " +
              (a ? safe(a.value) : "Chưa nộp");
            if (a)
              html +=
                (a.exempt
                  ? '<p class="technical-exempt">Miễn phạt kỹ thuật</p>'
                  : "") +
                '<div class="grading">' +
                [true, false]
                  .map((v) =>
                    button(
                      "grade",
                      v ? "Đúng" : "Sai",
                      'data-id="' +
                        p.id +
                        '" data-correct="' +
                        v +
                        '" aria-pressed="' +
                        (a.correct === v) +
                        '"',
                    ),
                  )
                  .join("") +
                (fight
                  ? button(
                      "technical",
                      a.exempt ? "✓ Đã miễn phạt" : "Miễn phạt kỹ thuật",
                      'data-id="' + p.id + '"' + (a.exempt ? " disabled" : ""),
                    )
                  : "") +
                "</div>";
            else if (fight)
              html += button(
                "technical",
                "Miễn phạt kỹ thuật",
                'data-id="' + p.id + '"',
              );
            html += "</div>";
          }
          if (!result)
            html += button(
              "publish",
              fight ? "Chốt đòn đánh" : "Công bố kết quả",
              q.pending ? "disabled" : "",
            );
        }
        if (q.feedback && review) {
          if (host)
            html +=
              "<h4>" +
              (result ? "Đáp án và lời giải" : "Đáp án và tiêu chí chấm") +
              "</h4>";
          for (const k of Object.keys(labels) as (keyof Feedback)[]) {
            const value = q.feedback[k];
            if (value)
              html +=
                '<div class="solution"><b>' +
                labels[k] +
                "</b> · " +
                safe(value) +
                (host && result
                  ? button(
                      "show",
                      q.shown.includes(k) ? "Ẩn" : "Hiện",
                      'data-field="' + k + '"',
                    )
                  : "") +
                "</div>";
          }
        }
      }
      if (
        host &&
        !q.reviewing &&
        result &&
        (!q.expired || !!fight) &&
        q.index < (fight ? q.total : q.personal) - 1
      )
        html += button(
          "next",
          fight ? "Mở câu Boss tiếp theo" : "Câu tiếp theo",
        );
      if (host && !q.reviewing && fight && result && q.index === q.total - 1)
        html += button(
          "advance",
          q.station === (q.stationCount ?? 3) - 1
            ? "Xem tổng kết"
            : "Trạm tiếp theo · " + stations[q.station + 1],
        );
      if (
        host &&
        !q.reviewing &&
        !fight &&
        ((result && (q.index === q.personal - 1 || q.expired)) ||
          (q.expired && q.step === "ready"))
      )
        html += button("boss", "Chuẩn bị Boss");
    }
    if (host && q.reviewing && result)
      html += button("finish", "Trở về tổng kết");
    root.innerHTML = html;
    if (host && fight && !q.reviewing) {
      const primary = root.querySelector<HTMLButtonElement>(
        '[data-op="next"],[data-op="advance"],[data-op="lock"]',
      );
      if (primary) {
        primary.classList.add("boss-main-action");
        root
          .querySelector(".battle")
          ?.insertAdjacentElement("afterend", primary);
      }
    }
    if (strike && host) root.scrollIntoView({ block: "start" });
    tick();
    const send = (data: object) => sendAction(data, current ?? q);
    root.querySelectorAll<HTMLButtonElement>("[data-op]").forEach(
      (b) =>
        (b.onclick = () => {
          const { op, id, correct, field } = b.dataset;
          send({ op, id, correct: correct === "true", field });
        }),
    );
    if (q.step === "done" && q.report) bindSummary(root, q.report, host, send);
    const config = root.querySelector<HTMLFormElement>("#battle-settings");
    if (config)
      config.onsubmit = (e) => {
        e.preventDefault();
        const rules = Object.fromEntries(
          Array.from(new FormData(config), ([k, v]) => [k, Number(v)]),
        );
        send({ op: "begin", rules: { ...rules, autoHP: rules.autoHP === 1 } });
      };
    const form = root.querySelector<HTMLFormElement>("#response");
    if (form)
      form.onsubmit = (e) => {
        e.preventDefault();
        const raw = String(new FormData(form).get("value") ?? "");
        const value = card?.options ? card.options[Number(raw)] : raw.trim();
        if (!value) return tell("Hãy nhập câu trả lời.");
        send({ op: "submit", value });
      };
    window.dispatchEvent(new CustomEvent("se:quiz-rendered", { detail: q }));
  });
  return (list: Player[]) => {
    players = list;
    const length = document.querySelector("#mySnakeLength");
    const own = list.find((p) => p.id === me);
    if (length && own) length.textContent = String(own.length);
  };
}
