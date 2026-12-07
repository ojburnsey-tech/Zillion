type Colour = readonly [red: number, green: number, blue: number];

const WATER: readonly [depth: number, colour: Colour][] = [
  [0, [30, 89, 129]],
  [160, [27, 78, 115]],
  [380, [21, 57, 83]],
  [680, [15, 39, 61]],
  [960, [11, 22, 39]],
  [1_750, [14, 29, 46]],
  [2_700, [10, 21, 35]],
  [3_900, [7, 15, 27]],
  [5_400, [7, 12, 23]],
  [7_000, [12, 19, 31]],
];

const unit = (value: number) => Math.min(1, Math.max(0, value));

export function waterColourAt(depth: number): string {
  const next = WATER.findIndex(([metres]) => metres >= depth);
  if (next <= 0) {
    const colour = WATER[next === 0 ? 0 : WATER.length - 1][1];
    return 'rgb(' + colour.join(',') + ')';
  }

  const [start, from] = WATER[next - 1];
  const [end, to] = WATER[next];
  const blend = (depth - start) / (end - start);
  const channels = from.map((channel, index) => Math.round(channel + (to[index] - channel) * blend));
  return 'rgb(' + channels.join(',') + ')';
}

export function waterGradient(
  ctx: CanvasRenderingContext2D,
  height: number,
  waterline: number,
  pixelsPerMetre: number,
  docked: boolean,
) {
  const top = Math.max(0, waterline);
  const gradient = ctx.createLinearGradient(0, top, 0, height);
  if (docked) {
    gradient.addColorStop(0, '#205477');
    gradient.addColorStop(0.49, '#16384f');
    gradient.addColorStop(1, '#091422');
    return gradient;
  }

  for (let i = 0; i <= 8; i++) {
    const stop = i / 8;
    const y = top + (height - top) * stop;
    gradient.addColorStop(stop, waterColourAt((y - waterline) / pixelsPerMetre));
  }
  return gradient;
}

export function drawSunbeams(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sea: number,
  scale: number,
  tick: number,
) {
  const upperDepth = Math.max(0, -sea / scale);
  if (upperDepth > 650) return;

  const visibleTop = Math.max(0, sea);
  const lower = Math.min(height, sea + 650 * scale);
  if (lower <= visibleTop) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, visibleTop, width, lower - visibleTop);
  ctx.clip();
  const illuminated = ctx.createLinearGradient(0, visibleTop, 0, lower);
  illuminated.addColorStop(0, '#a1e4ff');
  illuminated.addColorStop(1, '#65abfb00');
  ctx.fillStyle = illuminated;
  for (let i = 0; i < 7; i++) {
    const x = width * (0.18 + i * 0.135) + Math.sin(tick * 0.26 + i) * width * 0.012;
    const widthAtTop = width * (0.021 + i % 3 * 0.009);
    const angle = lower * (0.13 + i % 4 * 0.047);
    ctx.globalAlpha = unit(1 - upperDepth / 650) * (0.055 + (i % 3) * 0.012);
    ctx.beginPath();
    ctx.moveTo(x - widthAtTop, visibleTop);
    ctx.lineTo(x + widthAtTop * 0.24, visibleTop);
    ctx.lineTo(x - angle + widthAtTop * 1.1, lower);
    ctx.lineTo(x - angle - widthAtTop * 2, lower);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

const STRATUM = 155;
const FAR_STRATUM = 300;
const FAR_SPEED = 0.55;

type Rgb = readonly [number, number, number];

interface RockPalette {
  outline: Rgb;
  base: Rgb;
  shade: Rgb;
  lit: Rgb;
  rim: Rgb;
  crack: Rgb;
}

const NEAR_ROCK: RockPalette = {
  outline: [6, 11, 21],
  base: [17, 28, 43],
  shade: [11, 19, 32],
  lit: [27, 41, 60],
  rim: [40, 57, 79],
  crack: [33, 50, 71],
};

const DEEP_ROCK: RockPalette = {
  outline: [7, 8, 20],
  base: [22, 24, 43],
  shade: [13, 14, 30],
  lit: [32, 34, 58],
  rim: [47, 49, 78],
  crack: [39, 41, 68],
};

const FAR_ROCK: RockPalette = {
  outline: [9, 16, 28],
  base: [14, 24, 38],
  shade: [11, 19, 31],
  lit: [17, 29, 45],
  rim: [20, 33, 50],
  crack: [18, 30, 47],
};

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ridgeWidth(depth: number, side: number, screen: number): number {
  const emerging = unit((depth - 980) / 1_650);
  const closing = unit((depth - 3_350) / 2_400);
  const bend = Math.sin(depth / 320 + side * 1.1) * 0.03 + Math.cos(depth / 570 - side) * 0.035;
  return screen * emerging * (0.15 + closing * 0.08 + bend);
}

interface Boulder {
  points: [number, number][];
  crack: [number, number][];
}

function boulder(random: () => number, cx: number, cy: number, rx: number, ry: number): Boulder {
  const corners = 7 + Math.floor(random() * 3);
  const turn = random() * Math.PI * 2;
  const points: [number, number][] = [];
  for (let i = 0; i < corners; i++) {
    const angle = turn + (i / corners) * Math.PI * 2 + (random() - 0.5) * 0.5;
    const reach = 0.78 + random() * 0.3;
    points.push([cx + Math.cos(angle) * rx * reach, cy + Math.sin(angle) * ry * reach]);
  }
  const from = points[Math.floor(random() * corners)];
  const bend: [number, number] = [cx + (random() - 0.5) * rx * 0.5, cy + (random() - 0.5) * ry * 0.5];
  const to: [number, number] = [cx + (bend[0] - from[0]) * 0.6, cy + (bend[1] - from[1]) * 0.6];
  return { points, crack: [[from[0] * 0.88 + cx * 0.12, from[1] * 0.88 + cy * 0.12], bend, to] };
}

function inside(points: [number, number][], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function paintTile(width: number, height: number, boulders: Boulder[], palette: RockPalette, sparks: number, random: () => number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || width < 1 || height < 1) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const image = ctx.createImageData(width, height);
  const owner = new Int16Array(width * height).fill(-1);
  boulders.forEach((rock, index) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (inside(rock.points, x + 0.5, y + 0.5)) owner[y * width + x] = index;
      }
    }
  });
  const put = (x: number, y: number, [r, g, b]: Rgb) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const at = (y * width + x) * 4;
    image.data[at] = r;
    image.data[at + 1] = g;
    image.data[at + 2] = b;
    image.data[at + 3] = 255;
  };
  const bounds = boulders.map(({ points }) => {
    const xs = points.map(([px]) => px);
    const ys = points.map(([, py]) => py);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  });
  const same = (x: number, y: number, index: number) => x >= 0 && y >= 0 && x < width && y < height && owner[y * width + x] === index;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = owner[y * width + x];
      if (index < 0) {
        const touching = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          return nx >= 0 && ny >= 0 && nx < width && ny < height && owner[ny * width + nx] >= 0;
        });
        if (touching) put(x, y, palette.outline);
        continue;
      }
      const open = (dx: number, dy: number) => !same(x + dx, y + dy, index);
      const { left, right, top, bottom } = bounds[index];
      const u = (x - left) / Math.max(1, right - left);
      const v = (y - top) / Math.max(1, bottom - top);
      if (open(0, 1) || open(1, 0)) put(x, y, palette.outline);
      else if (open(0, -1) || open(-1, 0)) put(x, y, palette.rim);
      else if (u + v < 0.75) put(x, y, palette.lit);
      else if (u + v > 1.25) put(x, y, (x + y) % 2 === 0 ? palette.shade : palette.base);
      else if (u + v > 1.05 && (x + y * 3) % 4 === 0) put(x, y, palette.shade);
      else put(x, y, palette.base);
    }
  }
  for (const [index, rock] of boulders.entries()) {
    const [[ax, ay], [bx, by], [cx, cy]] = rock.crack;
    for (const [[x0, y0], [x1, y1]] of [[[ax, ay], [bx, by]], [[bx, by], [cx, cy]]] as [[number, number], [number, number]][]) {
      const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
      for (let i = 0; i <= steps; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / Math.max(1, steps));
        const y = Math.round(y0 + ((y1 - y0) * i) / Math.max(1, steps));
        if (same(x, y, index) && same(x + 1, y, index) && same(x, y + 1, index)) put(x, y, palette.crack);
      }
    }
  }
  for (let i = 0; i < sparks; i++) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * height);
    if (owner[y * width + x] >= 0 && same(x + 1, y, owner[y * width + x])) put(x, y, random() < 0.5 ? [92, 203, 212] : [239, 115, 152]);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

const tiles = new Map<string, HTMLCanvasElement | null>();

function cachedTile(key: string, build: () => HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (tiles.has(key)) {
    const tile = tiles.get(key)!;
    tiles.delete(key);
    tiles.set(key, tile);
    return tile;
  }
  const tile = build();
  tiles.set(key, tile);
  if (tiles.size > 160) tiles.delete(tiles.keys().next().value!);
  return tile;
}

function nearTile(band: number, side: number, reach: number, blockHeight: number, depth: number): HTMLCanvasElement | null {
  const width = Math.ceil(reach * 1.35) + 3;
  const height = Math.ceil(blockHeight * 1.9) + 3;
  const deep = depth > 3_600;
  return cachedTile(`n:${band}:${side}:${width}:${height}:${deep}`, () => {
    const random = seeded(band * 7_919 + side * 104_729 + 17);
    const boulders: Boulder[] = [];
    const count = 2 + Math.floor(random() * 2);
    for (let i = 0; i < count; i++) {
      const rx = reach * (0.42 + random() * 0.25);
      const ry = blockHeight * (0.42 + random() * 0.22);
      const cx = Math.min(width - rx - 2, reach * (0.15 + random() * 0.55));
      const cy = height * (0.3 + (i / Math.max(1, count - 1)) * 0.4) + (random() - 0.5) * blockHeight * 0.3;
      boulders.push(boulder(random, cx, cy, rx, ry));
    }
    const sparks = depth > 2_780 && (band + side) % 3 !== 0 ? 3 : 0;
    return paintTile(width, height, boulders, deep ? DEEP_ROCK : NEAR_ROCK, sparks, random);
  });
}

function farTile(band: number, screen: number, blockHeight: number): HTMLCanvasElement | null {
  const width = Math.ceil(screen);
  const height = Math.ceil(blockHeight * 1.7) + 3;
  return cachedTile(`f:${band}:${width}:${height}`, () => {
    const random = seeded(band * 6_053 + 911);
    const boulders: Boulder[] = [];
    const count = 1 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const tall = random() < 0.35;
      const rx = screen * (tall ? 0.07 + random() * 0.05 : 0.12 + random() * 0.12);
      const ry = blockHeight * (tall ? 0.75 + random() * 0.1 : 0.32 + random() * 0.2);
      const cx = screen * (random() < 0.5 ? 0.05 + random() * 0.3 : 0.65 + random() * 0.3);
      boulders.push(boulder(random, cx, height * (0.35 + random() * 0.3), rx, ry));
    }
    return paintTile(width, height, boulders, FAR_ROCK, 0, random);
  });
}

const snap = (value: number) => Math.round(value * 3) / 3;

export function drawRockWalls(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  depthAtTop: number,
  pixelsPerMetre: number,
) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  const farTop = depthAtTop * FAR_SPEED;
  const farHeight = FAR_STRATUM * pixelsPerMetre;
  const farFirst = Math.floor(farTop / FAR_STRATUM) - 1;
  const farLast = Math.ceil((farTop + height / pixelsPerMetre) / FAR_STRATUM) + 1;
  for (let band = farFirst; band <= farLast; band++) {
    const depth = band * FAR_STRATUM / FAR_SPEED;
    const fade = unit((depth - 1_150) / 1_400);
    if (fade <= 0) continue;
    const tile = farTile(band, width, farHeight);
    if (!tile) continue;
    ctx.globalAlpha = fade * 0.85;
    ctx.drawImage(tile, 0, snap((band * FAR_STRATUM - farTop) * pixelsPerMetre - farHeight * 0.35));
  }

  const first = Math.floor(depthAtTop / STRATUM) - 1;
  const last = Math.ceil((depthAtTop + height / pixelsPerMetre) / STRATUM) + 1;
  const blockHeight = STRATUM * pixelsPerMetre;
  for (const side of [-1, 1]) {
    for (let band = first; band <= last; band++) {
      const depth = band * STRATUM;
      const reach = ridgeWidth(depth, side, width);
      if (reach < 2) continue;
      const tile = nearTile(band, side, reach, blockHeight, depth);
      if (!tile) continue;
      const y = snap((depth - depthAtTop) * pixelsPerMetre - blockHeight * 0.45);
      const offset = Math.round(reach * 0.18);
      ctx.globalAlpha = unit((depth - 1_020) / 1_250);
      if (side === -1) {
        ctx.drawImage(tile, -offset, y);
      } else {
        ctx.save();
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(tile, -offset, y);
        ctx.restore();
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
