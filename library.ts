import { pack } from "./questions.ts";
import { challenges } from "./boss-questions.ts";
import { standard, type Game, type Item } from "./bank.ts";
export function sample(legacy = false): Game {
  const items: Item[] = [];
  pack.forEach((set, subject) => {
    const topic = [
      "Lực, chuyển động và điện",
      "Chất và phản ứng",
      "Tế bào và thực vật",
    ][subject];
    set.concat(challenges[subject]).forEach((c, i) => {
      if (!legacy && i === 4) return;
      items.push({
        ...c,
        subject,
        grade: 8,
        topic,
        seconds: i >= 6 ? 60 : i >= 3 ? 180 : 90,
        role:
          i >= 6
            ? "boss"
            : i === 5
              ? "recovery"
              : i >= 3
                ? "challenge"
                : "common",
      });
    });
  });
  return {
    name: legacy ? "Ôn tập KHTN · 27 câu" : "Ôn tập KHTN · 24 câu",
    items,
    config: standard(),
  };
}
