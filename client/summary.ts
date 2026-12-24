import { colors, stations } from "../shared.ts";
import { roles } from "../bank.ts";
import type {
  GameReport,
  Metrics,
  PlayerResult,
  QuestionResult,
  AnswerResult,
} from "../report-types.ts";
import Papa from "papaparse";
import { download } from "./sheets.ts";
import "./summary.css";
const esc = (x: unknown) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const percent = (m: Metrics) =>
  m.firstTotal
    ? ((100 * m.firstCorrect) / m.firstTotal).toLocaleString("vi-VN", {
        maximumFractionDigits: 1,
      }) + "%"
    : "—";
const labels = {
  correct: "Đúng lần đầu",
  wrong: "Sai",
  missed: "Bỏ lỡ",
  technical: "Lỗi kỹ thuật · Miễn phạt",
  pending: "Chờ chấm",
};
function status(a: AnswerResult, recovery: boolean) {
  return (
    '<span class="answer-status ' +
    a.status +
    '">' +
    (a.status === "correct" && recovery
      ? "Đúng ở câu phục hồi"
      : labels[a.status]) +
    "</span>"
  );
}
function table(headers: string[], rows: string[][], cls = "") {
  return (
    '<div class="table-scroll"><table class="' +
    cls +
    '"><thead><tr>' +
    headers.map((h) => '<th scope="col">' + esc(h) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) => "<tr>" + r.map((s) => "<td>" + s + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function stats(m: Metrics) {
  const entries = [
    [m.firstCorrect + "/" + m.firstTotal, "Đúng lần đầu · " + percent(m)],
    [m.wrong, "Câu sai"],
    [m.missed, "Câu bỏ lỡ"],
    [m.recoveryEarned, "Phục hồi đủ điều kiện"],
    [m.challengeCorrect + "/" + m.challengeTotal, "Thử thách đúng"],
    [m.bossDamage, "Sát thương Boss"],
    [m.reviewCorrect + "/" + m.reviewTotal, "Đúng trong lượt củng cố"],
  ];
  return (
    '<div class="stats">' +
    entries
      .map(
        ([n, label]) =>
          '<div class="stat"><b>' + n + "</b><span>" + label + "</span></div>",
      )
      .join("") +
    "</div>"
  );
}
function personal(p: PlayerResult, open = false) {
  if (!p.metrics || !p.stations) return "";
  const rows = p.stations.map((s) => [
    stations[s.station],
    s.firstCorrect + "/" + s.firstTotal + " · " + percent(s),
    String(s.wrong),
    String(s.missed),
    s.recoveryEarned + " / " + s.recoveryCorrect,
    s.challengeCorrect + "/" + s.challengeTotal,
    String(s.bossDamage),
    (s.points >= 0 ? "+" : "") + s.points,
    s.finalLength === undefined ? "—" : String(s.finalLength),
  ]);
  return (
    '<details class="student-history" ' +
    (open ? "open" : "") +
    "><summary>" +
    esc(p.name) +
    " <small>· " +
    p.length +
    " đốt · hạng " +
    p.rank +
    "</small></summary><h3>Kết quả học tập</h3>" +
    stats(p.metrics) +
    "<h3>Từng trạm</h3>" +
    table(
      [
        "Trạm",
        "Đúng lần đầu",
        "Sai",
        "Bỏ lỡ",
        "Phục hồi đủ điều kiện / đúng",
        "Thử thách",
        "Sát thương",
        "Đốt thay đổi",
        "Đốt cuối trạm",
      ],
      rows,
    ) +
    "</details>"
  );
}
function historyRows(questions: QuestionResult[], id: string) {
  return questions.flatMap((q) =>
    q.answers
      .filter((a) => a.id === id)
      .flatMap((a) => {
        const row = [
          esc(stations[q.station]),
          esc(roles[q.item.role]),
          esc(q.item.text),
          esc(a.value ?? "—"),
          status(a, q.item.role === "recovery"),
          String(a.points),
          q.item.role === "recovery" ? "Phục hồi" : "Lần đầu",
        ];
        return [
          row,
          ...a.reviews.map((r, i) => [
            esc(stations[q.station]),
            esc(roles[q.item.role]),
            esc(q.item.text),
            esc(r.value),
            r.published
              ? r.correct === true
                ? "Đúng sau củng cố"
                : r.correct === false
                  ? "Sai sau củng cố"
                  : "Chờ chấm"
              : "Chưa công bố",
            "0",
            "Củng cố " + (i + 1),
          ]),
        ];
      }),
  );
}
function questionDetails(q: QuestionResult) {
  return (
    '<details class="question-report"><summary><span class="question-description"><b>' +
    esc(q.item.text) +
    "</b><small>" +
    esc(stations[q.station]) +
    " · " +
    esc(roles[q.item.role]) +
    " · " +
    esc(q.item.topic) +
    '</small></span><span class="question-count">' +
    q.wrong +
    " sai · " +
    q.missed +
    " bỏ lỡ / " +
    q.total +
    '</span></summary><div class="question-body"><div class="knowledge"><b>Kiến thức cần củng cố</b><p>' +
    esc(q.item.focus) +
    '</p></div><div class="knowledge"><b>Đáp án hoặc tiêu chí</b><p>' +
    esc(q.item.answer) +
    "</p><p>" +
    esc(q.item.explanation) +
    "</p></div>" +
    table(
      ["Học sinh", "Bài làm gốc", "Kết quả", "Củng cố sau đó"],
      q.answers.map((a) => [
        esc(a.name),
        esc(a.value ?? "Chưa nộp"),
        status(a, q.item.role === "recovery"),
        a.reviews
          .map(
            (r, i) =>
              "Lượt " +
              (i + 1) +
              " · " +
              esc(r.value) +
              " · " +
              (r.published ? (r.correct ? "Đúng" : "Sai") : "Chưa công bố"),
          )
          .join("<br>") || "—",
      ]),
    ) +
    '<button type="button" class="retry-button" data-review="' +
    q.key +
    '">Mở lại để củng cố</button></div></details>'
  );
}
export function summaryHTML(
  report: GameReport,
  host: boolean,
  playerId: string,
) {
  const names = (ids: readonly string[]) =>
    ids.length
      ? ids
          .map((id) => esc(report.players.find((p) => p.id === id)?.name || ""))
          .join(" · ")
      : "Chưa có";
  const wins = report.bosses.filter((b) => b.won).length,
    own = report.players.find((p) => p.id === playerId);
  const awards = [
    ["👑", "Vua săn mồi", report.awards.hunter, "Độ dài cuối cùng cao nhất"],
    [
      "🌱",
      "Bậc thầy tiến bộ",
      report.awards.progress,
      "Nhiều câu phục hồi đúng và đủ điều kiện nhất",
    ],
    [
      "🔬",
      "Nhà khoa học chính xác",
      report.awards.accuracy,
      "Tỷ lệ đúng lần đầu cao nhất",
    ],
  ] as const;
  const rankRows = report.players.map((p) => [
    String(p.rank),
    '<span class="swatch" style="background:' +
      colors[p.skin] +
      '"></span>' +
      esc(p.name) +
      (p.id === playerId ? " (em)" : ""),
    String(p.length),
    p.metrics
      ? p.metrics.firstCorrect +
        "/" +
        p.metrics.firstTotal +
        " · " +
        percent(p.metrics)
      : "—",
  ]);
  if (!host) rankRows.forEach((row) => row.pop());
  let html =
    '<div class="results"><div class="finish"><small>SE SNAKE QUEST · HOÀN THÀNH</small><h2>Hành trình khoa học của lớp</h2><p>Mã phòng ' +
    esc(report.code) +
    ' · Ba trạm kiến thức</p><span class="boss-total">★ ' +
    wins +
    "/" +
    report.bosses.length +
    " Boss đã đánh bại</span></div>";
  html +=
    "<h3>Bảng xếp hạng</h3>" +
    table(
      host
        ? ["Hạng", "Nhà thám hiểm", "Đốt thân cuối", "Đúng lần đầu"]
        : ["Hạng", "Nhà thám hiểm", "Đốt thân cuối"],
      rankRows,
      "ranking",
    ) +
    '<p class="subheading">Xếp theo độ dài cuối cùng. Cùng độ dài được đồng hạng.</p>';
  html +=
    '<h3>Danh hiệu của lớp</h3><div class="awards">' +
    awards
      .map(
        ([icon, name, ids, note]) =>
          '<div class="award"><span class="award-icon">' +
          icon +
          "</span><h4>" +
          name +
          "</h4><p>" +
          names(ids) +
          "</p><small>" +
          note +
          "</small></div>",
      )
      .join("") +
    "</div>";
  html +=
    '<h3>Kết quả Boss</h3><div class="bosses">' +
    report.bosses
      .map(
        (b) =>
          '<div class="boss-card"><b>' +
          esc(stations[b.station]) +
          "</b><span>" +
          (b.won ? "Đã đánh bại" : b.hp + "/" + b.maxHp + " HP") +
          "</span><small>" +
          b.damage +
          " sát thương</small></div>",
      )
      .join("") +
    "</div>";
  if (own?.metrics || host)
    html +=
      "<h3>" +
      (own && !host ? "Kết quả của em" : "Kết quả từng học sinh") +
      "</h3>" +
      (own && !host
        ? personal(own, true)
        : report.players.map((p) => personal(p)).join(""));
  html +=
    '<details class="definitions"><summary>Cách đọc kết quả</summary><p>Đúng lần đầu tính trên các câu gốc, gồm câu chung, thử thách và Boss. Mẫu số gồm cả câu bỏ lỡ. Câu phục hồi và lượt củng cố được thống kê riêng.</p><p>Câu sai và bỏ lỡ tính trên toàn bộ đề gốc, gồm phục hồi. Phục hồi đủ điều kiện là câu phục hồi đúng khi học sinh đã sai hoặc bỏ lỡ câu chung trong trạm. Kết quả này không thay đổi kết quả câu gốc và chưa khẳng định từng câu gốc đã được sửa đúng.</p><p>Sát thương tính đủ cho các đòn kết thúc khi HP Boss đã bằng 0. Đốt thay đổi từng trạm gồm thưởng, phạt và thưởng thắng Boss. Các danh hiệu đồng mức được trao cho tất cả học sinh đạt mức đó.</p></details>';
  if (host && report.questions) {
    const weak = report.questions.filter((q) => q.wrong + q.missed > 0);
    html +=
      '<div class="report-tools"><b>Báo cáo giáo viên</b><button type="button" data-export="xlsx">Xuất Excel</button><button type="button" data-export="csv">Xuất CSV</button><button type="button" data-export="json">Xuất JSON</button><label>Giây củng cố<input id="reviewSeconds" type="number" min="5" max="300" value="60" required aria-label="Thời gian lượt củng cố"></label></div><p class="report-error" role="status"></p><h3>' +
      weak.length +
      ' câu cần củng cố</h3><p class="subheading">Ưu tiên theo số học sinh sai hoặc bỏ lỡ. Mở một câu để xem bài gốc và bắt đầu lượt củng cố không tính điểm.</p>' +
      (weak.map(questionDetails).join("") ||
        '<p class="neutral">Cả lớp đã trả lời đúng tất cả câu gốc.</p>');
    html +=
      "<h3>Lịch sử trả lời từng học sinh</h3>" +
      report.players
        .map(
          (p) =>
            '<details class="student-history"><summary>' +
            esc(p.name) +
            " <small>· bài gốc và lượt củng cố</small></summary>" +
            table(
              [
                "Trạm",
                "Vai trò",
                "Câu hỏi",
                "Bài làm",
                "Kết quả",
                "Đốt",
                "Lượt",
              ],
              historyRows(report.questions!, p.id),
            ) +
            "</details>",
        )
        .join("");
  }
  return html + "</div>";
}
function reportTables(report: GameReport) {
  const tables: { name: string; rows: (string | number)[][] }[] = [];
  tables.push({
    name: "Boss",
    rows: [
      ["Trạm", "HP ban đầu", "HP còn", "Đánh bại", "Tổng sát thương"],
      ...report.bosses.map((b) => [
        stations[b.station],
        b.maxHp,
        b.hp,
        b.won ? "Có" : "Không",
        b.damage,
      ]),
    ],
  });
  tables.push({
    name: "Xếp hạng",
    rows: [
      [
        "Mã phòng",
        "Hạng",
        "Học sinh",
        "Đốt cuối",
        "Điểm",
        "Đúng lần đầu",
        "Tổng câu lần đầu",
        "Tỷ lệ đúng",
        "Sai",
        "Bỏ lỡ",
        "Phục hồi đúng",
        "Phục hồi đủ điều kiện",
        "Thử thách đúng",
        "Tổng thử thách",
        "Sát thương Boss",
        "Đúng củng cố",
        "Lượt củng cố",
      ],
      ...report.players.map((p) => {
        const m = p.metrics!;
        return [
          report.code,
          p.rank,
          p.name,
          p.length,
          p.score,
          m.firstCorrect,
          m.firstTotal,
          percent(m),
          m.wrong,
          m.missed,
          m.recoveryCorrect,
          m.recoveryEarned,
          m.challengeCorrect,
          m.challengeTotal,
          m.bossDamage,
          m.reviewCorrect,
          m.reviewTotal,
        ];
      }),
    ],
  });
  tables.push({
    name: "Từng trạm",
    rows: [
      [
        "Học sinh",
        "Trạm",
        "Đốt thay đổi",
        "Boss thắng",
        "Đúng lần đầu",
        "Tổng câu lần đầu",
        "Sai",
        "Bỏ lỡ",
        "Phục hồi đúng",
        "Phục hồi đủ điều kiện",
        "Thử thách đúng",
        "Sát thương Boss",
        "Đốt cuối trạm",
      ],
      ...report.players.flatMap((p) =>
        (p.stations ?? []).map((s) => [
          p.name,
          stations[s.station],
          s.points,
          s.bossWon ? "Có" : "Không",
          s.firstCorrect,
          s.firstTotal,
          s.wrong,
          s.missed,
          s.recoveryCorrect,
          s.recoveryEarned,
          s.challengeCorrect,
          s.bossDamage,
          s.finalLength ?? "",
        ]),
      ),
    ],
  });
  tables.push({
    name: "Câu hỏi",
    rows: [
      [
        "Mã câu",
        "Trạm",
        "Vai trò",
        "Chủ đề",
        "Nội dung",
        "Đáp án hoặc tiêu chí",
        "Giải thích",
        "Ghi nhớ",
        "Đúng",
        "Sai",
        "Bỏ lỡ",
      ],
      ...(report.questions ?? []).map((q) => [
        q.key,
        stations[q.station],
        roles[q.item.role],
        q.item.topic,
        q.item.text,
        q.item.answer,
        q.item.explanation,
        q.item.focus,
        q.correct,
        q.wrong,
        q.missed,
      ]),
    ],
  });
  tables.push({
    name: "Lịch sử",
    rows: [
      [
        "Học sinh",
        "Mã câu",
        "Trạm",
        "Vai trò",
        "Câu hỏi",
        "Lượt",
        "Bài làm",
        "Kết quả",
        "Đốt",
        "Đủ điều kiện phục hồi",
      ],
      ...(report.questions ?? []).flatMap((q) =>
        q.answers.flatMap((a) => [
          [
            a.name,
            q.key,
            stations[q.station],
            roles[q.item.role],
            q.item.text,
            q.item.role === "recovery" ? "Phục hồi" : "Lần đầu",
            a.value ?? "",
            q.item.role === "recovery" && a.status === "correct"
              ? "Đúng ở câu phục hồi"
              : labels[a.status],
            a.points,
            a.recoveryEligible ? "Có" : "Không",
          ],
          ...a.reviews.map((r, i) => [
            a.name,
            q.key,
            stations[q.station],
            roles[q.item.role],
            q.item.text,
            "Củng cố " + (i + 1),
            r.value,
            r.published
              ? r.correct
                ? "Đúng sau củng cố"
                : "Sai sau củng cố"
              : "Chưa công bố",
            0,
            "",
          ]),
        ]),
      ),
    ],
  });
  tables.push({
    name: "Nhật ký chấm",
    rows: [
      [
        "Học sinh",
        "Mã câu",
        "Trạm",
        "Nội dung",
        "Nộp lúc",
        "Chấm lần cuối",
        "Lần đánh giá",
        "Đúng hoặc sai",
        "Thời điểm đánh giá",
      ],
      ...(report.questions ?? []).flatMap((q) =>
        q.answers.flatMap((a) => {
          const times = [
            a.submittedAt ? new Date(a.submittedAt).toISOString() : "",
            a.assessedAt ? new Date(a.assessedAt).toISOString() : "",
          ];
          return a.assessments?.length
            ? a.assessments.map((entry, i) => [
                a.name,
                q.key,
                stations[q.station],
                q.item.text,
                ...times,
                i + 1,
                entry.correct ? "Đúng" : "Sai",
                new Date(entry.at).toISOString(),
              ])
            : [
                [
                  a.name,
                  q.key,
                  stations[q.station],
                  q.item.text,
                  ...times,
                  "",
                  labels[a.status],
                  "",
                ],
              ];
        }),
      ),
    ],
  });
  tables.push({
    name: "Danh hiệu",
    rows: [
      ["Danh hiệu", "Học sinh"],
      ...Object.entries(report.awards).flatMap(([k, ids]) =>
        ids.map((id) => [
          {
            hunter: "Vua săn mồi",
            progress: "Bậc thầy tiến bộ",
            accuracy: "Nhà khoa học chính xác",
          }[k] || k,
          report.players.find((p) => p.id === id)?.name || id,
        ]),
      ),
    ],
  });
  tables.push({
    name: "Cách đọc",
    rows: [
      ["Mục", "Nội dung"],
      ["Phòng", report.code],
      ["Thời điểm xuất", new Date(report.generatedAt).toISOString()],
      [
        "Đúng lần đầu",
        "Câu gốc, gồm chung, thử thách và Boss. Mẫu số gồm câu bỏ lỡ. Loại trừ phục hồi và củng cố.",
      ],
      [
        "Phục hồi",
        "Đúng ở câu phục hồi không sửa kết quả câu gốc. Phục hồi đủ điều kiện khi có câu chung sai hoặc bỏ lỡ tại trạm.",
      ],
      [
        "Củng cố",
        "Lượt trả lời lại sau tổng kết, lưu riêng và không đổi điểm.",
      ],
      ["Sát thương", "Bao gồm đòn kết thúc khi HP đã bằng 0."],
    ],
  });
  return tables;
}
export function bindSummary(
  root: HTMLElement,
  report: GameReport,
  host: boolean,
  send: (data: object) => void,
) {
  if (!host || !report.questions) return;
  const error = root.querySelector<HTMLElement>(".report-error")!;
  root.querySelectorAll<HTMLButtonElement>("[data-review]").forEach(
    (b) =>
      (b.onclick = () => {
        const seconds = root.querySelector<HTMLInputElement>("#reviewSeconds")!;
        if (!seconds.reportValidity()) return;
        send({
          op: "review:start",
          target: Number(b.dataset.review),
          seconds: seconds.valueAsNumber,
        });
      }),
  );
  root.querySelectorAll<HTMLButtonElement>("[data-export]").forEach(
    (b) =>
      (b.onclick = async () => {
        b.disabled = true;
        error.textContent = "";
        try {
          const format = b.dataset.export,
            filename = "SE-ket-qua-" + report.code;
          if (format === "json")
            download(
              filename + ".json",
              new Blob([JSON.stringify(report, null, 2)], {
                type: "application/json",
              }),
            );
          else if (format === "csv") {
            const rows = reportTables(report).flatMap((t) => [
              [t.name],
              ...t.rows,
              [],
            ]);
            download(
              filename + ".csv",
              new Blob(
                [
                  "\ufeff",
                  Papa.unparse(rows, { escapeFormulae: true, quotes: true }),
                ],
                { type: "text/csv;charset=utf-8" },
              ),
            );
          } else {
            const Excel = (await import("exceljs")).default,
              book = new Excel.Workbook();
            book.creator = "SE Snake Quest";
            for (const t of reportTables(report)) {
              const sheet = book.addWorksheet(t.name);
              sheet.addRows(t.rows);
              sheet.views = [{ state: "frozen", ySplit: 1 }];
              sheet.getRow(1).font = {
                bold: true,
                color: { argb: "FFFFFFFF" },
              };
              sheet.getRow(1).fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FF293B68" },
              };
              sheet.columns.forEach((c) => {
                c.width = 24;
                c.alignment = { wrapText: true, vertical: "top" };
              });
              sheet.autoFilter = {
                from: { row: 1, column: 1 },
                to: {
                  row: Math.max(1, t.rows.length),
                  column: t.rows[0].length,
                },
              };
            }
            download(
              filename + ".xlsx",
              new Blob([(await book.xlsx.writeBuffer()) as ArrayBuffer]),
            );
          }
        } catch (e) {
          error.textContent =
            e instanceof Error ? e.message : "Chưa xuất được báo cáo.";
        } finally {
          b.disabled = false;
        }
      }),
  );
}
