import { colors, type Player, type State } from "../shared.ts";

// Reserved for playback of a generated sound asset. The arena itself is silent.
export function enableAudio() {}

const tau = 2 * Math.PI;
const world = { width: 1000, height: 560 };
type Point = { x: number; y: number; distance: number };
type Effect = { from: number; to: number; hit: number };
type Swimmer = {
  fallenAt?: number;
  id: string;
  name: string;
  color: string;
  pattern: number;
  queue: Effect[];
  target: number;
  route: Point[];
  perimeter: number;
  offset: number;
  speed: number;
  online: boolean;
};

function seed(id: string) {
  let value = 0;
  for (const letter of id)
    value = (Math.imul(value, 31) + letter.charCodeAt(0)) >>> 0;
  return value;
}

export function appearance(players: Player[], index: number) {
  const player = players[index];
  const repeats = players
    .slice(0, index)
    .filter((p) => p.skin === player.skin).length;
  const base = colors[player.skin] || colors[0];
  // Preserve the chosen colour; give repeated choices their own shade and pattern.
  let color = base;
  if (repeats) {
    const rgb = [1, 3, 5].map(
      (at) => parseInt(base.slice(at, at + 2), 16) / 255,
    );
    const highest = Math.max(...rgb),
      lowest = Math.min(...rgb),
      delta = highest - lowest;
    let hue = !delta
      ? 0
      : highest === rgb[0]
        ? ((rgb[1] - rgb[2]) / delta) % 6
        : highest === rgb[1]
          ? (rgb[2] - rgb[0]) / delta + 2
          : (rgb[0] - rgb[1]) / delta + 4;
    hue = (((hue * 60 + repeats * 19) % 360) + 360) % 360;
    color = `hsl(${hue} 88% ${59 + (repeats % 3) * 6}%)`;
  }
  return { color, pattern: (seed(player.id) + repeats) % 4 };
}

function routeFor(id: string) {
  const phase = ((seed(id) % 1000) / 1000) * tau;
  const route: Point[] = [];
  let perimeter = 0;
  for (let i = 0; i <= 720; i++) {
    const a = (i / 720) * tau;
    const p = {
      x: 500 + 385 * Math.sin(a + phase) + 28 * Math.sin(3 * a + phase),
      y: 300 + 162 * Math.sin(2 * a + phase) + 23 * Math.cos(3 * a - phase),
      distance: 0,
    };
    const before = route.at(-1);
    if (before) perimeter += Math.hypot(p.x - before.x, p.y - before.y);
    p.distance = perimeter;
    route.push(p);
  }
  return { route, perimeter };
}

function pointAt(snake: Swimmer, distance: number) {
  const d = ((distance % snake.perimeter) + snake.perimeter) % snake.perimeter;
  let left = 0,
    right = snake.route.length - 1;
  while (right - left > 1) {
    const middle = (left + right) >>> 1;
    if (snake.route[middle].distance < d) left = middle;
    else right = middle;
  }
  const a = snake.route[left],
    b = snake.route[right];
  const blend = (d - a.distance) / Math.max(0.001, b.distance - a.distance);
  return { x: a.x + (b.x - a.x) * blend, y: a.y + (b.y - a.y) * blend };
}

export class Arena {
  private snakes = new Map<string, Swimmer>();
  private canvas?: HTMLCanvasElement;
  private ctx?: CanvasRenderingContext2D;
  private frame = 0;
  private epoch?: number;
  private width = 0;
  private height = 0;
  private resize = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target !== this.canvas) continue;
      this.width = entry.contentRect.width;
      this.height = entry.contentRect.height;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(this.width * ratio);
      this.canvas.height = Math.round(this.height * ratio);
      this.ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
  });

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.resize.disconnect();
    this.snakes.clear();
    this.canvas = undefined;
    this.ctx = undefined;
    this.epoch = undefined;
  }

  update(state: State, _host: boolean) {
    const now = performance.now();
    this.epoch ??= now - (state.now - (state.started ?? state.now));
    const canvas = document.querySelector<HTMLCanvasElement>("#shared-arena");
    if (!canvas) return;
    if (this.canvas !== canvas) {
      this.resize.disconnect();
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d") || undefined;
      this.resize.observe(canvas);
    }
    const current = new Set(state.players.map((p) => p.id));
    for (const id of this.snakes.keys())
      if (!current.has(id)) this.snakes.delete(id);
    state.players.forEach((player, index) => {
      const { color, pattern } = appearance(state.players, index);
      let snake = this.snakes.get(player.id);
      if (!snake) {
        snake = {
          ...routeFor(player.id),
          id: player.id,
          name: player.name,
          color,
          pattern,
          queue: [],
          target: Math.max(1, player.length),
          offset: (seed(player.id) % 1000) * 2,
          speed: 0.088 + (seed(player.id) % 7) * 0.003,
          online: player.online,
        };
        this.snakes.set(player.id, snake);
      } else {
        snake.name = player.name;
        snake.online = player.online;
        snake.color = color;
        snake.pattern = pattern;
        const target = Math.max(1, player.length);
        if (snake.target !== target) {
          const start = Math.max(now, (snake.queue.at(-1)?.hit ?? -460) + 460);
          snake.queue.push({
            from: snake.target,
            to: target,
            hit: start + (target > snake.target ? 950 : 0),
          });
          snake.target = target;
        }
      }
      if (player.defeated) snake.fallenAt ??= now - (this.epoch ?? now);
      else delete snake.fallenAt;
    });
    this.canvas.dataset.snakes = String(this.snakes.size);
    if (!this.frame) this.frame = requestAnimationFrame(this.draw);
  }

  private draw = (now: number) => {
    const time = now - (this.epoch ?? now);
    const c = this.ctx;
    const bodies: Record<string, number> = {},
      stages: Record<string, string> = {};
    if (c && this.width > 0 && this.height > 0) {
      c.clearRect(0, 0, this.width, this.height);
      c.save();
      const scale = Math.min(
        this.width / world.width,
        this.height / world.height,
      );
      c.translate(
        (this.width - world.width * scale) / 2,
        (this.height - world.height * scale) / 2,
      );
      c.scale(scale, scale);
      this.paintGround(c, time);
    }
    const snakes = [...this.snakes.values()].sort(
      (a, b) =>
        pointAt(a, (a.fallenAt ?? time) * a.speed + a.offset).y -
        pointAt(b, (b.fallenAt ?? time) * b.speed + b.offset).y,
    );
    for (const snake of snakes) {
      while (snake.queue.length && now > snake.queue[0].hit + 460)
        snake.queue.shift();
      const effect = snake.queue[0];
      const eating = !!effect && now < effect.hit && effect.to > effect.from;
      const length = effect
        ? now < effect.hit
          ? effect.from
          : effect.to
        : snake.target;
      const stage =
        snake.fallenAt !== undefined
          ? "defeated"
          : eating
            ? "food"
            : effect
              ? effect.to > effect.from
                ? "grow"
                : "loss"
              : "swim";
      bodies[snake.id] = length;
      stages[snake.id] = stage;
      const card = document.getElementById("card-" + snake.id);
      if (card) {
        card.dataset.body = String(length);
        card.dataset.stage = stage;
      }
      if (c && this.width > 0 && this.height > 0)
        paintSnake(c, snake, snake.fallenAt ?? time, now, length, effect);
    }
    if (c && this.width > 0 && this.height > 0) {
      paintLabels(c, snakes, time);
      c.restore();
    }
    if (this.canvas) {
      this.canvas.dataset.bodies = JSON.stringify(bodies);
      this.canvas.dataset.stages = JSON.stringify(stages);
      this.canvas.dataset.time = String(Math.round(time));
    }
    this.frame = requestAnimationFrame(this.draw);
  };

  private paintGround(c: CanvasRenderingContext2D, time: number) {
    const gradient = c.createRadialGradient(500, 270, 40, 500, 270, 620);
    gradient.addColorStop(0, "#163d55");
    gradient.addColorStop(1, "#091730");
    c.fillStyle = gradient;
    c.fillRect(0, 0, world.width, world.height);
    c.strokeStyle = "#74b4c213";
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 20; x < world.width; x += 40) {
      c.moveTo(x, 0);
      c.lineTo(x, world.height);
    }
    for (let y = 20; y < world.height; y += 40) {
      c.moveTo(0, y);
      c.lineTo(world.width, y);
    }
    c.stroke();
    for (let i = 0; i < 18; i++) {
      c.fillStyle = `rgba(117,255,201,${0.08 + (Math.sin(time / 900 + i) + 1) * 0.06})`;
      c.beginPath();
      c.arc(
        40 + ((i * 193) % 920),
        35 + ((i * 137) % 485),
        2 + (i % 3),
        0,
        tau,
      );
      c.fill();
    }
    c.strokeStyle = "#62e6c92e";
    c.lineWidth = 4;
    c.strokeRect(10, 10, world.width - 20, world.height - 20);
    c.fillStyle = "#a5e3dc35";
    c.font = "900 17px Arial";
    c.textAlign = "center";
    c.fillText("SE SNAKE QUEST", world.width / 2, 42);
  }
}

function paintSnake(
  c: CanvasRenderingContext2D,
  snake: Swimmer,
  time: number,
  now: number,
  length: number,
  effect?: Effect,
) {
  const distance = time * snake.speed + snake.offset;
  const head = pointAt(snake, distance),
    next = pointAt(snake, distance + 1);
  const gap = Math.min(20, (snake.perimeter * 0.8) / Math.max(1, length));
  const radius = Math.min(12, gap * 0.6);
  const segment = (i: number) => pointAt(snake, distance - 14 - i * gap);
  const eating = !!effect && effect.to > effect.from && now < effect.hit;
  function dot(x: number, y: number, size: number, fill: string) {
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, Math.max(0.1, size), 0, tau);
    c.fill();
  }
  if (eating) {
    const food = pointAt(snake, distance + (effect.hit - now) * snake.speed);
    c.save();
    c.shadowColor = snake.color;
    c.shadowBlur = 22;
    dot(food.x, food.y, 13 + Math.sin(time / 90), "#ffce4a");
    c.shadowBlur = 0;
    dot(food.x - 4, food.y - 4, 3.5, "#fff6bc");
    c.strokeStyle = snake.color;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(food.x, food.y, 19, 0, tau);
    c.stroke();
    c.fillStyle = "#fff6bc";
    c.font = "900 19px Arial";
    c.textAlign = "center";
    c.fillText("+" + (effect.to - effect.from), food.x, food.y + 38);
    c.restore();
  }
  c.save();
  c.globalAlpha = snake.fallenAt !== undefined ? 0.4 : snake.online ? 1 : 0.65;
  for (let i = length; i >= 1; i--) {
    const p = segment(i - 0.5);
    dot(p.x, p.y + 4, radius + 2, "#030c2377");
    dot(p.x, p.y, radius + 1.7, "#061527");
    dot(p.x, p.y, radius, snake.color);
    dot(p.x, p.y + radius * 0.28, radius * 0.69, "#091e3933");
    c.save();
    c.translate(p.x, p.y);
    c.fillStyle = "#ffffffbb";
    if (snake.pattern === 0) dot(0, 0, radius * 0.31, "#ffffffbb");
    else if (snake.pattern === 1)
      c.fillRect(-radius * 0.22, -radius * 0.7, radius * 0.44, radius * 1.4);
    else if (snake.pattern === 2) {
      c.rotate(Math.PI / 4);
      c.fillRect(-radius * 0.34, -radius * 0.34, radius * 0.68, radius * 0.68);
    } else {
      dot(-radius * 0.35, 0, radius * 0.2, "#ffffffbb");
      dot(radius * 0.35, 0, radius * 0.2, "#ffffffbb");
    }
    c.restore();
    dot(p.x - radius * 0.3, p.y - radius * 0.4, radius * 0.16, "#ffffffcc");
  }
  c.save();
  c.translate(head.x, head.y);
  c.rotate(Math.atan2(next.y - head.y, next.x - head.x));
  c.shadowColor = snake.color;
  c.shadowBlur = 17;
  dot(0, 0, 17, snake.color);
  c.shadowBlur = 0;
  for (const side of [-1, 1]) {
    dot(5, side * 7, 6, "white");
    dot(7, side * 7, 3.4, "#081a31");
    dot(8, side * 7 - 1.2, 1.2, "white");
  }
  if (Math.sin(time / 185) > 0 || eating) {
    c.strokeStyle = "#ff789d";
    c.lineWidth = 2.7;
    c.beginPath();
    c.moveTo(16, 0);
    c.lineTo(25, 0);
    c.lineTo(28, -4);
    c.moveTo(25, 0);
    c.lineTo(28, 4);
    c.stroke();
  }
  c.restore();
  c.restore();
  if (effect && now >= effect.hit) {
    const t = Math.min(1, (now - effect.hit) / 460);
    const gain = effect.to > effect.from,
      amount = effect.to - effect.from;
    const burst = gain ? "#ffe578" : "#ff809d";
    c.save();
    c.globalAlpha = 1 - t * t;
    for (let i = 0; i < (gain ? 1 : -amount); i++) {
      const p = gain ? head : segment(effect.from - i);
      c.strokeStyle = burst;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(p.x, p.y, 14 + t * 25, 0, tau);
      c.stroke();
      for (let j = 0; j < 8; j++) {
        const a = (j * tau) / 8;
        dot(
          p.x + Math.cos(a) * t * 45,
          p.y + Math.sin(a) * t * 45,
          4 * (1 - t),
          burst,
        );
      }
    }
    c.font = "900 25px Arial";
    c.fillStyle = burst;
    c.textAlign = "center";
    c.fillText(
      (gain ? "+" : "") + amount + " đốt",
      head.x,
      head.y - 70 - t * 25,
    );
    c.restore();
  }
}

function paintLabels(
  c: CanvasRenderingContext2D,
  snakes: Swimmer[],
  time: number,
) {
  const used: { x: number; y: number; width: number }[] = [];
  c.save();
  c.font = "800 18px Arial";
  for (const snake of snakes) {
    const head = pointAt(
      snake,
      (snake.fallenAt ?? time) * snake.speed + snake.offset,
    );
    const text =
      snake.name +
      (snake.fallenAt !== undefined
        ? " · ✕ Bị hạ gục"
        : snake.online
          ? ""
          : " · vắng");
    const width = Math.min(260, c.measureText(text).width + 24);
    const x = Math.max(
      8,
      Math.min(world.width - width - 8, head.x - width / 2),
    );
    let y = head.y - 58;
    // Draw labels last and lift nearby names so crossing snakes stay identifiable.
    for (let attempts = 0; attempts < snakes.length; attempts++) {
      if (
        !used.some(
          (other) =>
            x < other.x + other.width + 4 &&
            x + width + 4 > other.x &&
            y < other.y + 33 &&
            y + 33 > other.y,
        )
      )
        break;
      if (y < 49) break;
      y -= 33;
    }
    used.push({ x, y, width });
    c.strokeStyle = snake.color;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(head.x, head.y - 19);
    c.lineTo(x + width / 2, y + 29);
    c.stroke();
    c.fillStyle = "#061229ed";
    c.beginPath();
    c.roundRect(x, y, width, 29, 11);
    c.fill();
    c.stroke();
    c.fillStyle = "white";
    c.textAlign = "center";
    c.fillText(text, x + width / 2, y + 21, width - 16);
  }
  c.restore();
}
