import { bounds, defaults, stations, type Rules } from "./shared.ts";
import type { Card } from "./questions.ts";
import { validBossRules } from "./boss.ts";
export const roles = {
  common: "Chung",
  challenge: "Thử thách",
  recovery: "Phục hồi",
  boss: "Boss",
};
export const kinds = {
  choice: "Trắc nghiệm",
  boolean: "Đúng/sai",
  short: "Trả lời ngắn",
  number: "Tính toán",
  essay: "Tự luận",
};
export type Role = keyof typeof roles;
export type Item = Card & {
  subject: number;
  grade: number;
  topic: string;
  role: Role;
  seconds: number;
};
export type Config = {
  minutes: number[];
  initial: number;
  points: Record<Exclude<Role, "boss">, [number, number]>;
  boss: Rules[];
};
export type Stage = {
  id: string;
  title: string;
  subject: number;
  minutes: number;
  boss: Rules;
  items: Item[];
};
export type Game = {
  name: string;
  config: Config;
  items: Item[];
  stages?: Stage[];
};
export function standard(): Config {
  return {
    minutes: [15, 15, 15],
    initial: 5,
    points: { common: [1, 0], challenge: [2, 0], recovery: [1, 0] },
    boss: stations.map(() => ({ ...defaults, autoHP: true, maxLoss: 2 })),
  };
}
const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;
const num = (v: number, min: number, max: number) =>
  Number.isInteger(v) && v >= min && v <= max;
export function issue(c: Item) {
  if (
    !c ||
    !num(c.subject, 0, 2) ||
    !num(c.grade, 6, 9) ||
    !text(c.topic, 120) ||
    !num(c.seconds, 1, 7200)
  )
    return "Kiểm tra môn, khối 6–9, chủ đề và thời gian 1–7200 giây.";
  if (
    typeof c.role !== "string" ||
    typeof c.kind !== "string" ||
    !Object.hasOwn(roles, c.role) ||
    !Object.hasOwn(kinds, c.kind) ||
    !text(c.text, 3000) ||
    !text(c.answer, 1200) ||
    !text(c.explanation, 3000) ||
    !text(c.focus, 1500)
  )
    return "Thiếu loại, vai trò, nội dung, đáp án, giải thích hoặc ghi nhớ.";
  if (
    c.image !== undefined &&
    (typeof c.image !== "string" ||
      c.image.length > 1500000 ||
      !/^(?:https:\/\/[^\s"<>]+|\/forces\.svg|data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/]+=*)$/.test(
        c.image,
      ))
  )
    return "Ảnh cần là liên kết HTTPS hoặc ảnh PNG, JPEG, GIF, WebP dưới 1 MB.";
  if (c.alt !== undefined && typeof c.alt !== "string")
    return "Mô tả ảnh không hợp lệ.";
  if (c.kind === "choice" || c.kind === "boolean") {
    if (
      !Array.isArray(c.options) ||
      c.options.length !== (c.kind === "choice" ? 4 : 2) ||
      !c.options.every((s) => text(s, 500)) ||
      new Set(c.options.map((s) => s.trim())).size !== c.options.length ||
      !c.options.includes(c.answer)
    )
      return "Phương án phải đầy đủ, khác nhau và có đáp án đúng.";
    if (c.kind === "boolean" && c.options.join("|") !== "Đúng|Sai")
      return "Hai lựa chọn phải là Đúng và Sai.";
  } else if (c.options !== undefined)
    return "Loại câu này không dùng phương án.";
  if (
    c.kind === "number" &&
    (!/^[+-]?\d+(?:[.,]\d+)?$/.test(c.answer) ||
      !Number.isFinite(Number(c.answer.replace(",", "."))))
  )
    return "Đáp án tính toán cần là một số.";
  if (
    c.accepted !== undefined &&
    (c.kind !== "short" ||
      !Array.isArray(c.accepted) ||
      !c.accepted.every((s) => text(s, 1200)))
  )
    return "Kiểm tra các đáp án thay thế.";
  return "";
}
export function validate(g: Game, play = false): string {
  if (
    !g ||
    !text(g.name, 100) ||
    !Array.isArray(g.items) ||
    g.items.length > 300
  )
    return "Cần tên bộ game và tối đa 300 câu.";
  const c = g.config;
  if (
    !c ||
    !num(c.initial, 1, 100) ||
    !Array.isArray(c.minutes) ||
    c.minutes.length !== 3 ||
    !c.minutes.every((m) => num(m, 1, 120))
  )
    return "Kiểm tra thời gian và số đốt ban đầu.";
  if (!c.points || Object.keys(c.points).length !== 3)
    return "Thiếu cấu hình điểm.";
  for (const role of ["common", "challenge", "recovery"] as const) {
    const pair = c.points?.[role];
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every((n) => num(n, 0, 20))
    )
      return "Thưởng và phạt cần từ 0 đến 20 đốt.";
  }
  if (
    !Array.isArray(c.boss) ||
    c.boss.length !== 3 ||
    c.boss.some(
      (r) =>
        !r ||
        !(Object.keys(bounds) as (keyof typeof bounds)[]).every((k) =>
          num(r[k], ...bounds[k]),
        ) ||
        (r.autoHP !== undefined && typeof r.autoHP !== "boolean") ||
        (r.maxLoss !== undefined && !num(r.maxLoss, 0, 20)),
    )
  )
    return "Thông số Boss không hợp lệ.";
  for (const [i, item] of g.items.entries()) {
    const e = issue(item);
    if (e) return "Câu " + (i + 1) + " · " + e;
  }
  if (g.stages !== undefined) {
    if (
      !Array.isArray(g.stages) ||
      !g.stages.length ||
      g.stages.length > 14 ||
      new Set(g.stages.map((s) => s.id)).size !== g.stages.length
    )
      return "Bản đồ cần từ 1 đến 14 trạm có mã riêng.";
    for (const stage of g.stages) {
      if (
        !stage ||
        !text(stage.id, 60) ||
        !/^[a-zA-Z0-9_-]+$/.test(stage.id) ||
        !text(stage.title, 100) ||
        !num(stage.subject, 0, 2) ||
        !num(stage.minutes, 1, 120) ||
        !validBossRules(stage.boss) ||
        !Array.isArray(stage.items) ||
        stage.items.length > 100
      )
        return "Cấu hình trạm không hợp lệ.";
      for (const item of stage.items) {
        const error = issue(item);
        if (error || item.subject !== stage.subject)
          return (
            stage.title + " · " + (error || "Câu hỏi không đúng môn của trạm.")
          );
      }
      if (play) {
        const first = stage.items.findIndex((c) => c.role === "boss");
        if (
          first < 1 ||
          stage.items.slice(first).length !== 3 ||
          stage.items.slice(first).some((c) => c.role !== "boss")
        )
          return stage.title + " cần đúng 3 câu Boss đặt sau phần cá nhân.";
        const recovery = stage.items.findIndex((c) => c.role === "recovery");
        if (
          recovery >= 0 &&
          stage.items.slice(recovery).some((c) => c.role === "common")
        )
          return stage.title + " cần đặt phục hồi sau các câu chung.";
      }
    }
    return "";
  }
  if (play)
    for (let i = 0; i < 3; i++) {
      const rows = g.items.filter((item) => item.subject === i);
      const boss = rows.findIndex((r) => r.role === "boss");
      if (boss < 1 || rows.slice(boss).some((r) => r.role !== "boss"))
        return stations[i] + " cần câu cá nhân trước, sau đó đến các câu Boss.";
      const recovery = rows.findIndex((r) => r.role === "recovery");
      if (
        recovery >= 0 &&
        (!rows.some((r) => r.role === "common") ||
          rows.slice(recovery).some((r) => r.role === "common"))
      )
        return stations[i] + " cần đặt câu phục hồi sau các câu chung.";
    }
  return "";
}
