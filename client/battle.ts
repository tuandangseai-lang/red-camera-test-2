import {
  bounds,
  colors,
  type Player,
  type QuizView,
  type Rules,
  type Battle,
} from "../shared.ts";
import "./battle.css";

const bosses = ["Lõi Sấm", "Bọt Độc", "Mầm Gai"];
const fields: Record<keyof typeof bounds, string> = {
  hp: "HP thủ công",
  damage: "Sát thương / câu đúng",
  loss: "Đốt mất lần sai thứ 1",
  bonus: "Đốt thưởng mỗi em",
  seconds: "Giây / câu",
};
const range = Array.from;
const esc = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function penaltySummary(b: Battle) {
  const r = b.rules;
  return b.wrongCounts
    ? `Sai lần 1 −${r.loss}, lần 2 −${r.loss * 2}, lần 3 −${r.loss * 3} đốt · Tổng tối đa ${r.loss * 6} đốt · Bị hạ sau 3 lần sai`
    : `Sai mất ${r.loss} đốt (tối đa ${r.maxLoss ?? 2}/trận)`;
}
const face = `<path fill="#121330" d="M-36 -10 Q0 1 36 -10 L31 12 Q0 23 -31 12Z"/>
<path d="M-26 0l15 5m37-5L11 5" stroke="#fff69e" stroke-width="7" stroke-linecap="round"/>
<path d="M-13 26 Q0 16 13 26" fill="none" stroke="#151534" stroke-width="5" stroke-linecap="round"/>`;
function creature(i: number) {
  if (!i)
    return `<g class="zap" fill="none" stroke="#fff472" stroke-width="4"><path d="M-41 -26L-86 -52L-66 -18L-98 -10M45 11L85 36L72 8L94 2M-9 -50L7 -80L10 -62L30 -79"/></g>
 <g class="rotor" fill="#709aff">${range({ length: 8 }, (_, j) => `<rect x="-10" y="-58" width="20" height="25" rx="4" transform="rotate(${j * 45})"/>`).join("")}</g>
 <path d="M-48 -28L0 -53L48 -28V25L0 53L-48 25Z" fill="#ffa638" stroke="#ffdf55" stroke-width="6"/>
 <path d="M-16 -50L13 -50L2 -36L19 -36L-8 -13L-3 -30L-19 -30Z" fill="white"/>${face}`;
  if (i === 1)
    return `<g fill="none" stroke="#5cf2d1" stroke-width="3">${range({ length: 7 }, (_, j) => `<circle class="bubble" style="animation-delay:-${j * 0.28}s" cx="${(j % 2 ? -1 : 1) * (43 + j * 5)}" cy="35" r="${4 + (j % 4) * 2}"/>`).join("")}</g>
 <g class="brew"><path d="M-19 -55H19V-26L53 23Q69 55 35 55H-35Q-69 55 -53 23L-19 -26Z" fill="#513a97" stroke="#ac9aff" stroke-width="6"/>
 <path d="M-34 2 Q-15 -12 8 0T36 1L49 26Q59 48 34 48H-34Q-59 48 -49 26Z" fill="#46dfb8"/>
 <rect x="-29" y="-66" width="58" height="16" rx="6" fill="#d8baff"/><circle cx="29" cy="29" r="8" fill="#adffe5"/>${face}</g>`;
  return `<g class="petals">${range({ length: 9 }, (_, j) => `<path transform="rotate(${j * 40})" d="M0 -24Q-37 -40 0 -73Q37 -40 0 -24" fill="${j % 2 ? "#ff6797" : "#ff9473"}" stroke="#84295e" stroke-width="3"/>`).join("")}</g>
 <path d="M-38 23 Q-86 0 -91 46 Q-50 62 -38 23M38 23 Q86 0 91 46 Q50 62 38 23" fill="#60db73"/>
 <circle r="40" fill="#b2e864" stroke="#4b9659" stroke-width="6"/>${face}<path d="M-12 25L-6 35L-3 22M12 25L6 35L3 22" fill="white"/>`;
}
export function scene(q: QuizView, players: Player[], animate: boolean) {
  const b = q.battle!,
    r = b.rules,
    hit = b.last;
  const done = q.index === q.total - 1 && q.step === "result";
  const win = done && b.hp === 0;
  const strike = animate && !!hit;
  const maxHp = b.initialHp ?? r.hp;
  const pct = (n: number) => (100 * n) / maxHp + "%";
  const participants = b.roster
    ? players.filter((p) => b.roster!.includes(p.id))
    : players;
  const squad = participants
    .map((p, i) => {
      const y =
        90 +
        (i - (participants.length - 1) / 2) *
          Math.min(53, 146 / Math.max(1, participants.length - 1));
      const attacks = hit?.attackers.includes(p.id),
        lost = hit?.losses[p.id],
        dead = b.defeated?.includes(p.id) ?? false,
        mistakes = b.wrongCounts?.[p.id] ?? 0;
      const label = esc(
        p.name.length > 13 ? p.name.slice(0, 12) + "…" : p.name,
      );
      return `<g class="battle-snake ${dead ? "snake-defeated" : ""}" data-player-id="${p.id}" data-wrong="${mistakes}" transform="translate(0 ${y})" fill="${dead ? "#69718c" : colors[p.skin]}">
 <text x="4" y="5" font-size="16" font-weight="bold">${label}</text>
 ${b.wrongCounts ? `<text class="battle-lives" x="4" y="23" font-size="11" fill="${dead ? "#a8aec3" : "#ff95af"}">${dead ? "✕ Trở lại ở trạm sau" : "Sai " + mistakes + "/3"}</text>` : ""}
 <g class="snake-figure ${strike && attacks ? "lunge" : strike && lost ? "hurt" : ""}" style="--lift:${90 - y}px">
 ${range({ length: Math.min(5, p.length) }, (_, j) => `<circle cx="${189 - j * 12}" cy="${4 * Math.sin(j * 1.4)}" r="7" stroke="#101430" />`).join("")}
 <circle cx="204" r="12"/>${dead ? '<path d="M202 -7l9 9m0 -9l-9 9" stroke="#e3e6f0" stroke-width="2.5"/>' : '<circle cx="208" cy="-3" r="5" fill="white"/><circle cx="210" cy="-3" r="2.5" fill="#101430"/>'}</g>
 <text x="234" y="6" font-weight="bold" font-size="17" fill="${lost ? "#ff8daa" : "#fff395"}">${attacks ? "⚡ " + r.damage : lost ? "−" + lost + " đốt" : ""}</text></g>`;
    })
    .join("");
  return `<div class="battle monster${q.station} ${strike ? "impact" : ""} ${win ? "won" : ""}">
 <div class="health"><b>${bosses[q.station]}</b><span>${b.hp} / ${maxHp} HP</span></div>
 <div class="meter" role="meter" aria-label="Máu Boss" aria-valuemin="0" aria-valuemax="${maxHp}" aria-valuenow="${b.hp}"><div style="--before:${pct(hit?.before ?? b.hp)};width:${pct(b.hp)}"></div></div>
 <svg viewBox="0 0 490 180" role="img" aria-label="${bosses[q.station]} và đội rắn">
 <g transform="translate(387 90)"><g class="${strike && hit.attackers.length ? "hit" : ""}"><g class="float">${creature(q.station)}</g></g></g>
 ${squad}
 ${win && strike ? range({ length: 32 }, (_, j) => `<rect class="confetti" x="${j * 16}" y="-10" width="6" height="11" fill="${colors[j % 6]}" style="animation-delay:${0.6 + (j % 7) * 0.09}s"/>`).join("") : ""}
 </svg>
 ${hit ? `<div class="damage">${hit.before === 0 ? "Đòn kết thúc" : "Sát thương"} · ${hit.attackers.length} × ${r.damage} = ${hit.attackers.length * r.damage}</div>` : ""}
 ${b.roster ? `<small>${b.roster.length} học sinh · Kết quả trước Boss ${Math.round((b.ratio ?? 0) * 100)}% · HP khởi đầu ${maxHp}</small>` : ""}
 </div>
 ${done ? `<h3 class="outcome">${win ? "★ Chiến thắng! Cả đội +" + r.bonus + " đốt mỗi em" : "Chưa hạ được Boss · Còn " + b.hp + " HP"}</h3>` : b.hp === 0 ? "<p>Boss đã hết HP. Hãy hoàn thành các đòn kết thúc!</p>" : ""}`;
}
export function settings(r: Rules) {
  return `<form id="battle-settings"><details><summary>Cài đặt Boss (nâng cao)</summary><label>Cách tính HP<select name="autoHP"><option value="1" ${r.autoHP !== false ? "selected" : ""}>Tự động theo kết quả của lớp</option><option value="0" ${r.autoHP === false ? "selected" : ""}>Đặt HP thủ công</option></select></label><div>${(Object.keys(fields) as (keyof typeof bounds)[]).map((k) => `<label>${fields[k]}<input type="number" name="${k}" min="${bounds[k][0]}" max="${bounds[k][1]}" value="${r[k]}" required></label>`).join("")}</div><p>Mất đốt theo lần sai 1×, 2×, 3× mức phạt đầu tiên, mặc định −1, −2, −3. Sai đủ 3 lần bị hạ và trở lại ở trạm sau với số đốt còn lại. Thân luôn giữ tối thiểu 1 đốt.</p><p>HP khóa khi bắt đầu. HP thủ công không vượt tổng sát thương khi cả lớp đúng đủ 3 câu. R bỏ qua câu phục hồi. Bỏ trống bài không mất đốt và không tăng lượt sai.</p></details><button class="primary">Bắt đầu Boss · Mở câu 1</button></form>`;
}
