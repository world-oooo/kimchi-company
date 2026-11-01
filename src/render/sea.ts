// Ship routes. The simulation only knows how long a voyage takes; this finds a path around the
// continents so a ship never sails across Africa. Routes are found on first use and then cached.
import { latToY } from '../data/projection';

const GW = 360;
const GH = 225;

let blocked: Uint8Array | null = null;

/** Canals and straits too narrow for the coarse grid, as lon/lat polylines. */
const CHANNELS: [number, number][][] = [
  [[32.5, 29.5], [32.4, 31.6]], // Suez
  [[-79.9, 9.5], [-79.5, 8.6]], // Panama
  [[-6.5, 35.95], [-4.5, 36.05]], // Gibraltar
  [[99, 6.5], [101, 3], [104, 1.2]], // Malacca
  [[26, 40.1], [29, 41.2]], // Dardanelles and Bosphorus
  [[43.2, 12.6], [44, 12]], // Bab-el-Mandeb
  [[56.3, 26.6], [57, 25.5]], // Hormuz
  [[10.8, 57.9], [12, 55.5], [13, 54.8]], // Danish straits
  [[1.5, 51], [2.5, 51.4]], // Dover
  [[-5.5, 50.2], [-1, 50.4]],
  [[120.5, 25], [120.5, 23]], // Taiwan strait
  [[129, 34.8], [130.2, 33.8]], // Korea strait
];

export function buildSeaGrid(ids: Uint8Array, mapW: number, mapH: number) {
  const grid = new Uint8Array(GW * GH);
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      let land = 0;
      let total = 0;
      const x0 = Math.floor((gx / GW) * mapW);
      const x1 = Math.floor(((gx + 1) / GW) * mapW);
      const y0 = Math.floor((gy / GH) * mapH);
      const y1 = Math.floor(((gy + 1) / GH) * mapH);
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          total++;
          if (ids[y * mapW + x]) land++;
        }
      }
      grid[gy * GW + gx] = land / total > 0.18 ? 1 : 0;
    }
  }
  for (const line of CHANNELS) {
    for (let i = 0; i + 1 < line.length; i++) {
      const [lonA, latA] = line[i];
      const [lonB, latB] = line[i + 1];
      for (let t = 0; t <= 1; t += 0.05) {
        const lon = lonA + (lonB - lonA) * t;
        const lat = latA + (latB - latA) * t;
        const gx = Math.floor(((lon + 180) / 360) * GW);
        const gy = Math.floor((latToY(lat) / mapH) * GH);
        if (gy >= 0 && gy < GH) grid[gy * GW + ((gx + GW) % GW)] = 0;
      }
    }
  }
  blocked = grid;
}

const open = (gx: number, gy: number) => gy >= 0 && gy < GH && blocked![gy * GW + ((gx + GW) % GW)] === 0;

function nearestOpen(gx: number, gy: number): [number, number] | null {
  if (open(gx, gy)) return [gx, gy];
  for (let r = 1; r < 24; r++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (open(gx + dx, gy + dy)) {
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = [((gx + dx + GW) % GW), gy + dy];
          }
        }
      }
    }
    if (best) return best;
  }
  return null;
}

// A plain binary heap keyed by f score.
class Heap {
  private items: number[] = [];
  private scores: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, score: number) {
    let i = this.items.length;
    this.items.push(item);
    this.scores.push(score);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.scores[p] <= score) break;
      this.items[i] = this.items[p];
      this.scores[i] = this.scores[p];
      i = p;
    }
    this.items[i] = item;
    this.scores[i] = score;
  }
  pop(): number {
    const top = this.items[0];
    const item = this.items.pop()!;
    const score = this.scores.pop()!;
    const n = this.items.length;
    if (n > 0) {
      let i = 0;
      while (true) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && this.scores[c + 1] < this.scores[c]) c++;
        if (this.scores[c] >= score) break;
        this.items[i] = this.items[c];
        this.scores[i] = this.scores[c];
        i = c;
      }
      this.items[i] = item;
      this.scores[i] = score;
    }
    return top;
  }
}

// Float64: with Float32, rounding made equal paths look like improvements and the heap exploded.
const gScore = new Float64Array(GW * GH);
const closed = new Uint8Array(GW * GH);
const cameFrom = new Int32Array(GW * GH);

function search(ax: number, ay: number, bx: number, by: number): number[] | null {
  gScore.fill(Infinity);
  closed.fill(0);
  const start = ay * GW + ax;
  const goal = by * GW + bx;
  const h = (x: number, y: number) => {
    let dx = Math.abs(x - bx);
    if (dx > GW / 2) dx = GW - dx;
    const dy = Math.abs(y - by);
    return Math.max(dx, dy) + 0.41 * Math.min(dx, dy);
  };
  const heap = new Heap();
  gScore[start] = 0;
  cameFrom[start] = -1;
  heap.push(start, h(ax, ay));
  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) {
      const path: number[] = [];
      for (let n = cur; n !== -1; n = cameFrom[n]) path.push(n);
      return path.reverse();
    }
    const cx = cur % GW;
    const cy = (cur - cx) / GW;
    const g = gScore[cur];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const ny = cy + dy;
        if (ny < 0 || ny >= GH) continue;
        const nx = (cx + dx + GW) % GW;
        if (blocked![ny * GW + nx]) continue;
        // Keep a little distance from coasts so routes look like shipping lanes.
        const coastal = (open(nx + 1, ny) ? 0 : 1) + (open(nx - 1, ny) ? 0 : 1) + (open(nx, ny + 1) ? 0 : 1) + (open(nx, ny - 1) ? 0 : 1);
        const step = (dx && dy ? 1.41 : 1) + coastal * 0.35;
        const ng = g + step;
        const n = ny * GW + nx;
        if (ng < gScore[n]) {
          gScore[n] = ng;
          cameFrom[n] = cur;
          heap.push(n, ng + h(nx, ny));
        }
      }
    }
  }
  return null;
}

const cache = new Map<string, Float32Array>();

/**
 * Route between two map points as a flat [u, v, u, v...] list. u stays continuous across the date
 * line, so a caller must wrap it when placing a sprite. Falls back to a straight line.
 */
export function seaRoute(key: string, a: [number, number], b: [number, number]): Float32Array {
  const hit = cache.get(key);
  if (hit) return hit;
  const straight = () => Float32Array.from([a[0], a[1], b[0], b[1]]);
  if (!blocked) return straight();
  const na = nearestOpen(Math.floor(a[0] * GW), Math.floor(a[1] * GH));
  const nb = nearestOpen(Math.floor(b[0] * GW), Math.floor(b[1] * GH));
  const path = na && nb ? search(na[0], na[1], nb[0], nb[1]) : null;
  if (!path) {
    const line = straight();
    cache.set(key, line);
    return line;
  }
  // Grid path to continuous map coordinates, keeping u continuous over the seam.
  const points: [number, number][] = [[a[0], a[1]]];
  let lastU = a[0];
  for (let i = 0; i < path.length; i += 2) {
    const gx = path[i] % GW;
    const gy = (path[i] - gx) / GW;
    let u = (gx + 0.5) / GW;
    while (u - lastU > 0.5) u -= 1;
    while (u - lastU < -0.5) u += 1;
    lastU = u;
    points.push([u, (gy + 0.5) / GH]);
  }
  let endU = b[0];
  while (endU - lastU > 0.5) endU -= 1;
  while (endU - lastU < -0.5) endU += 1;
  points.push([endU, b[1]]);

  // Two passes of corner cutting turn grid stairs into a curve.
  let smooth = points;
  for (let pass = 0; pass < 2; pass++) {
    const next: [number, number][] = [smooth[0]];
    for (let i = 0; i + 1 < smooth.length; i++) {
      const [x0, y0] = smooth[i];
      const [x1, y1] = smooth[i + 1];
      next.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25]);
      next.push([x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
    }
    next.push(smooth[smooth.length - 1]);
    smooth = next;
  }
  const out = new Float32Array(smooth.length * 2);
  smooth.forEach(([u, v], i) => {
    out[i * 2] = u;
    out[i * 2 + 1] = v;
  });
  cache.set(key, out);
  return out;
}

/** Distance along a polyline in map-proportional units. */
export function routeLengths(route: Float32Array, aspect: number): Float32Array {
  const n = route.length / 2;
  const lengths = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const dx = (route[i * 2] - route[i * 2 - 2]) * aspect;
    const dy = route[i * 2 + 1] - route[i * 2 - 1];
    lengths[i] = lengths[i - 1] + Math.hypot(dx, dy);
  }
  return lengths;
}
