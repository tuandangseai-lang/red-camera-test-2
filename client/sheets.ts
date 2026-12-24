import Papa from "papaparse";
import { stations } from "../shared.ts";
import { issue, kinds, roles, type Item } from "../bank.ts";
export const columns = [
  "Môn",
  "Khối",
  "Chủ đề",
  "Loại",
  "Vai trò",
  "Nội dung",
  "Ảnh",
  "Mô tả ảnh",
  "A",
  "B",
  "C",
  "D",
  "Đáp án hoặc tiêu chí",
  "Giải thích",
  "Ghi nhớ",
  "Giây",
  "Đáp án khác (JSON)",
];
export function rows(items: Item[]) {
  return [
    columns,
    ...items.map((c) => [
      stations[c.subject],
      String(c.grade),
      c.topic,
      kinds[c.kind],
      roles[c.role],
      c.text,
      c.image || "",
      c.alt || "",
      ...[0, 1, 2, 3].map((i) => c.options?.[i] || ""),
      c.answer,
      c.explanation,
      c.focus,
      String(c.seconds),
      c.accepted ? JSON.stringify(c.accepted) : "",
    ]),
  ];
}
export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function exportTable(items: Item[], format: string) {
  const data = rows(items);
  if (format === "csv") {
    const csv = Papa.unparse(data, { escapeFormulae: true, quotes: true });
    return download(
      "SE-cau-hoi.csv",
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    );
  }
  if (data.some((r) => r.some((v) => v.length > 32767)))
    throw Error(
      "Ảnh nhúng quá dài cho ô Excel. Hãy dùng sao lưu JSON hoặc CSV.",
    );
  const Excel = (await import("exceljs")).default;
  const wb = new Excel.Workbook(),
    sheet = wb.addWorksheet("Câu hỏi");
  sheet.addRows(data);
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.columns.forEach((c, i) => {
    c.width = [5, 12, 13, 14].includes(i) ? 45 : 20;
    c.alignment = { wrapText: true, vertical: "middle" };
  });
  const head = sheet.getRow(1);
  head.height = 35;
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF273968" },
  };
  sheet.autoFilter = "A1:Q1";
  download(
    "SE-cau-hoi.xlsx",
    new Blob([(await wb.xlsx.writeBuffer()) as ArrayBuffer]),
  );
}
const key = <T extends Record<string, string>>(map: T, s: string) =>
  Object.keys(map).find((k) => map[k] === s) as keyof T;
export async function parseTable(file: File) {
  let data: string[][] = [];
  const csv = /\.csv$/i.test(file.name);
  if (csv) {
    const result = Papa.parse<string[]>(await file.text(), {
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", ";", "\t"],
    });
    if (result.errors.length)
      throw Error(
        "Tệp CSV không đúng mẫu. Kiểm tra dấu phân cách và dấu ngoặc kép.",
      );
    data = result.data.map((r) =>
      r.map((v) => v.replace(/^'(?=[=+@\-\t\r])/, "").trim()),
    );
  } else if (/\.xlsx$/i.test(file.name)) {
    const Excel = (await import("exceljs")).default;
    const wb = new Excel.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheet = wb.worksheets[0];
    if (!sheet) throw Error("Không có trang tính.");
    sheet.eachRow((row) => {
      const list = columns.map((_, i) => {
        const cell = row.getCell(i + 1);
        if (cell.formula)
          throw Error(
            "Dòng " + row.number + " chứa công thức. Hãy dán giá trị.",
          );
        return cell.text.trim();
      });
      if (list.some(Boolean)) data.push(list);
    });
  } else throw Error("Chọn tệp CSV, XLSX hoặc bản sao lưu JSON.");
  if (!data[0] || columns.slice(0, 16).some((v, i) => data[0][i] !== v))
    throw Error("Tiêu đề không khớp. Hãy tải mẫu và giữ nguyên thứ tự cột.");
  if (data.length < 2) throw Error("Tệp chưa có câu hỏi.");
  return data.slice(1).map((r, i) => {
    const [subject, grade, topic, type, role, text, image, alt] = r;
    const kind = key(kinds, type),
      options =
        kind === "boolean"
          ? ["Đúng", "Sai"]
          : kind === "choice"
            ? r.slice(8, 12)
            : undefined;
    let answer = r[12];
    if (options && !options.includes(answer) && /^[ABCD]$/.test(answer))
      answer = options["ABCD".indexOf(answer)];
    const item: Item = {
      subject: stations.indexOf(subject),
      grade: Number(grade),
      topic,
      kind,
      role: key(roles, role),
      text,
      image: image || undefined,
      alt,
      options,
      answer,
      explanation: r[13],
      focus: r[14],
      seconds: Number(r[15]),
    };
    if (r[16])
      try {
        item.accepted = JSON.parse(r[16]);
      } catch {
        throw Error("Dòng " + (i + 2) + " · Sai định dạng đáp án khác.");
      }
    const error = issue(item);
    if (error) throw Error("Dòng " + (i + 2) + " · " + error);
    return item;
  });
}
