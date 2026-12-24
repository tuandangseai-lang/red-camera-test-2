import { colors, type State } from "../shared.ts";
let audio: AudioContext | undefined;
export function enableAudio() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  void audio.resume().catch(() => {});
}
function chime() {
  if (!audio || audio.state !== "running") return;
  for (const [i, hz] of [740, 1110].entries()) {
    const o = audio.createOscillator(),
      g = audio.createGain(),
      at = audio.currentTime + i * 0.065;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.001, at);
    g.gain.exponentialRampToValueAtTime(0.075, at + 0.009);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.15);
    o.connect(g).connect(audio.destination);
    o.start(at);
    o.stop(at + 0.16);
  }
}
const tau = 2 * Math.PI;
type Effect = {
  from: number;
  to: number;
  hit: number;
};
type Lane = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  queue: Effect[];
  target: number;
  index: number;
  skin: number;
  width: number;
  height: number;
};
export class Arena {
  lanes = new Map<string, Lane>();
  private frame = 0;
  private epoch = 0;
  private silent = true;
  private timers = new Set<number>();
  private resize = new ResizeObserver((entries) => {
    for (const e of entries) {
      const lane = this.lanes.get((e.target as HTMLCanvasElement).dataset.id!);
      if (!lane) continue;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      lane.width = e.contentRect.width;
      lane.height = e.contentRect.height;
      lane.canvas.width = Math.round(lane.width * dpr);
      lane.canvas.height = Math.round(lane.height * dpr);
      lane.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  });
  stop() {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers.clear();
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.lanes.clear();
  }
  update(s: State, host: boolean) {
    const now = performance.now();
    if (!this.lanes.size) this.epoch = now - (s.now - s.started!);
    this.silent = s.muted || !host;
    s.players.forEach((p, index) => {
      let lane = this.lanes.get(p.id);
      if (!lane) {
        const canvas = document.querySelector<HTMLCanvasElement>(
          "#track-" + p.id,
        )!;
        lane = {
          canvas,
          ctx: canvas.getContext("2d")!,
          queue: [],
          index,
          skin: p.skin,
          target: p.length,
          width: 0,
          height: 0,
        };
        this.lanes.set(p.id, lane);
        this.resize.observe(canvas);
      } else if (lane.target !== p.length) {
        const start = Math.max(now, (lane.queue.at(-1)?.hit ?? -430) + 430);
        const hit = start + (p.length > lane.target ? 950 : 0);
        if (host && p.length > lane.target) {
          const timer = window.setTimeout(() => {
            this.timers.delete(timer);
            if (!this.silent) chime();
          }, hit - now);
          this.timers.add(timer);
        }
        lane.queue.push({
          from: lane.target,
          to: p.length,
          hit,
        });
        lane.target = p.length;
      }
    });
    if (!this.frame) this.frame = requestAnimationFrame(this.draw);
  }
  private draw = (now: number) => {
    for (const lane of this.lanes.values()) {
      const q = lane.queue;
      while (q.length && now > q[0].hit + 430) q.shift();
      const effect = q[0];
      if (lane.width > 0) paint(lane, now - this.epoch, now, effect);
    }
    this.frame = requestAnimationFrame(this.draw);
  };
}
function paint(l: Lane, time: number, now: number, fx?: Effect) {
  const { ctx: c, width: w, height: h, index, skin, canvas } = l;
  const color = colors[skin],
    mid = h / 2,
    r = h * 0.24,
    edge = r + 26,
    straight = Math.max(1, w - 2 * edge),
    half = straight + Math.PI * r;
  const speed = 0.092 + (index % 4) * 0.006;
  const distance = (t: number) => t * speed + (index * 0.31 + 0.09) * 2 * half;
  // Two straight stretches joined by semicircles. A small wave eases into both turns.
  function point(d: number) {
    const s = ((d % (2 * half)) + 2 * half) % (2 * half),
      back = s >= half,
      k = s % half;
    let x, y;
    if (k < straight) {
      x = edge + k;
      y =
        mid -
        r +
        8 *
          Math.sin((4 * Math.PI * k) / straight + index) *
          Math.sin((Math.PI * k) / straight) ** 2;
    } else {
      const a = (k - straight) / r - Math.PI / 2;
      x = edge + straight + r * Math.cos(a);
      y = mid + r * Math.sin(a);
    }
    return back ? { x: w - x, y: h - y } : { x, y };
  }
  function dot(x: number, y: number, size: number, fill: string) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, size, 0, tau);
    c.fill();
  }
  const eating = !!fx && now < fx.hit && fx.to > fx.from;
  const length = fx ? (now < fx.hit ? fx.from : fx.to) : l.target;
  const pos = distance(time),
    head = point(pos),
    next = point(pos + 1);
  const gap = (n: number) => Math.min(19, (half * 1.65 - 26) / n);
  const segment = (i: number, n: number) =>
    point(pos - 14 - (i - 0.5) * gap(n));
  c.clearRect(0, 0, w, h);
  c.save();
  c.strokeStyle = color + "38";
  c.lineWidth = 1.5;
  c.setLineDash([3, 8]);
  c.beginPath();
  for (let d = 0; d < 2 * half; d += 5) {
    const p = point(d);
    c.lineTo(p.x, p.y);
  }
  c.closePath();
  c.stroke();
  c.restore();
  if (eating) {
    const food = point(distance(time + fx.hit - now));
    c.save();
    c.translate(food.x, food.y);
    c.shadowColor = "#ffbc32";
    c.shadowBlur = 17;
    dot(0, 0, 10 + Math.sin(time / 90), "#ffca39");
    c.shadowBlur = 0;
    dot(-3, -3, 3, "#fff9af");
    c.fillStyle = "#7fff9c";
    c.beginPath();
    c.ellipse(4, -11, 6, 3, -0.6, 0, tau);
    c.fill();
    c.fillStyle = "white";
    c.font = "bold 13px Arial";
    c.textAlign = "center";
    c.fillText("+" + (fx.to - fx.from), 0, 19);
    c.restore();
  }
  for (let i = length; i >= 1; i--) {
    const { x, y } = segment(i, length),
      size = Math.min(11, gap(length) * 0.53);
    dot(x, y, size + 1, "#060d28");
    dot(x, y, size, color);
    dot(x, y + size * 0.22, size * 0.75, "#08164330");
    if (index % 3 === 0) dot(x, y, size * 0.35, "#ffffff99");
    else if (index % 3 === 1) {
      c.fillStyle = "#ffffff99";
      c.fillRect(x - size * 0.2, y - size * 0.68, size * 0.4, size * 1.36);
    } else {
      c.save();
      c.translate(x, y);
      c.rotate(0.785);
      c.fillStyle = "#ffffffaa";
      c.fillRect(-size * 0.35, -size * 0.35, size * 0.7, size * 0.7);
      c.restore();
    }
    dot(x - size * 0.35, y - size * 0.45, size * 0.18, "#ffffffbb");
  }
  c.save();
  c.translate(head.x, head.y);
  c.rotate(Math.atan2(next.y - head.y, next.x - head.x));
  c.shadowBlur = 13;
  c.shadowColor = color;
  dot(0, 0, 15, color);
  c.shadowBlur = 0;
  for (const side of [-1, 1]) {
    dot(4, side * 6, 5.4, "white");
    dot(6, side * 6, 3.1, "#08132b");
    dot(7, side * 6 - 1, 1, "white");
  }
  if (Math.sin(time / 185) > 0 || eating) {
    c.strokeStyle = "#ff6b95";
    c.lineWidth = 2.3;
    c.beginPath();
    c.moveTo(14, 0);
    c.lineTo(20, 0);
    c.lineTo(23, -3);
    c.moveTo(20, 0);
    c.lineTo(23, 3);
    c.stroke();
  }
  c.restore();
  if (fx && now >= fx.hit) {
    const t = (now - fx.hit) / 430,
      gain = fx.to > fx.from,
      amount = fx.to - fx.from;
    c.save();
    c.globalAlpha = Math.max(0, 1 - t * t);
    const burst = gain ? "#ffdf66" : "#ff6287";
    for (let i = 0; i < (gain ? 1 : -amount); i++) {
      const p = gain ? head : segment(fx.from - i, fx.from);
      c.beginPath();
      c.strokeStyle = burst;
      c.lineWidth = 2;
      c.arc(p.x, p.y, 10 + t * 21, 0, tau);
      c.stroke();
      for (let j = 0; j < 9; j++) {
        const a = (j * tau) / 9;
        dot(
          p.x + Math.cos(a) * t * 40,
          p.y + Math.sin(a) * t * 40,
          3 * (1 - t),
          burst,
        );
      }
    }
    c.fillStyle = burst;
    c.textAlign = "center";
    c.font = "900 22px Arial";
    c.fillText((gain ? "+" : "") + amount + " đốt", w / 2, mid + 8 - 10 * t);
    c.restore();
  }
  const stage = eating
    ? "food"
    : fx
      ? fx.to > fx.from
        ? "grow"
        : "loss"
      : "swim";
  if (canvas.dataset.stage !== stage) canvas.dataset.stage = stage;
  if (canvas.dataset.body !== String(length))
    canvas.dataset.body = String(length);
}
