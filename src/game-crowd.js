// 人の多さと、模擬店の行列（ブラウザと Node の両方から使う。DOM に触れない）
//   朝は少なく、お昼がいちばん多く、夕方から減り、一般公開が終わると少しだけ残る。土曜日（2日目）は多め

// 日ごとの多さ
export const CROWD_BY_DAY = { 1: 0.8, 2: 1.25, 3: 1 };
// 時刻（分）ごとの多さ。あいだは線でつなぐ
const CROWD_KEYS = [
  [10 * 60, 0.65], [11 * 60, 0.9], [11 * 60 + 30, 1.3], [13 * 60 + 30, 1.3], [14 * 60, 1],
  [16 * 60 + 30, 1], [17 * 60 + 30, 0.7], [18 * 60, 0.15],
];

export function crowdFactor(day, minute) {
  let f = CROWD_KEYS[CROWD_KEYS.length - 1][1];
  if (minute <= CROWD_KEYS[0][0]) f = CROWD_KEYS[0][1];
  else {
    for (let i = 1; i < CROWD_KEYS.length; i++) {
      const [m1, f1] = CROWD_KEYS[i];
      if (minute <= m1) {
        const [m0, f0] = CROWD_KEYS[i - 1];
        f = f0 + ((f1 - f0) * (minute - m0)) / (m1 - m0);
        break;
      }
    }
  }
  return f * (CROWD_BY_DAY[day] ?? 1);
}

// その時刻に歩いている人の数（base … ふつうのときの人数）
export const crowdCount = (base, day, minute) => Math.max(1, Math.round(base * crowdFactor(day, minute)));

// 行列の長さ（人）と、行列のできる店の数
export function queueShape(day, minute) {
  const peak = minute >= 11 * 60 + 30 && minute < 13 * 60 + 30;
  const shoulder = (minute >= 11 * 60 && minute < 11 * 60 + 30) || (minute >= 13 * 60 + 30 && minute < 15 * 60);
  const many = { 1: 8, 2: 12, 3: 9 }[day] ?? 8; // キャンパスを広げたぶん多め
  if (peak) return { length: 3, count: many };
  if (shoulder) return { length: 2, count: Math.ceil(many / 2) };
  if (minute >= 15 * 60 && minute < 17 * 60) return { length: 1, count: 2 };
  return { length: 0, count: 0 };
}

// 行列を並べる。walkable(x, y) … 立てるマス／free(x, y) … ほかの人やひみつの場所と重ならないか
//   行列でふさいでも、道がつながったままの所にだけ並べる（通路を切らない。bounds があれば全体で、なければ近くで確かめる）。
//   店の前のほかのマスからも買えるように、1 マスは空ける。テントは 1 マスでも 2×2 でもよい
export function planQueues(tents, { day, minute, walkable, free = () => true, bounds = null }) {
  const { length, count } = queueShape(day, minute);
  if (!length) return [];
  // 30 分ごとに、行列のできる店が入れかわる（同じ時刻なら毎回同じ）
  let sd = day * 977 + Math.floor(minute / 30) * 131 + 7;
  const r = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
  const order = tents.slice();
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const used = new Set();
  const reserved = new Set(); // 行列のできた店の、買いに来るためのマス（ほかの行列で埋めない）
  const out = [];
  const near = (x, y) => [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([a, b]) => used.has(`${a},${b}`));
  const connected = bounds ? globalCheck(walkable, bounds) : staysConnected;
  for (const t of order) {
    if (out.length >= count) break;
    const sides = tentSides(t);
    for (const { x: sx, y: sy, dx, dy, face } of sides) {
      const cells = [];
      for (let k = 0; k < length; k++) cells.push({ x: sx + dx * k, y: sy + dy * k, dir: face });
      const ok = cells.every(({ x, y }) => walkable(x, y) && free(x, y) && !near(x, y) && !reserved.has(`${x},${y}`));
      if (!ok) continue;
      if (!connected(cells, used, walkable)) continue;
      // 店のまわりに、行列のほかにもう 1 マス、買いに来られるマスがあるか
      const front = sides.map((c) => `${c.x},${c.y}`)
        .find((k) => { const [x, y] = k.split(',').map(Number); return k !== `${sx},${sy}` && walkable(x, y) && !used.has(k); });
      if (!front) continue;
      reserved.add(front);
      for (const c of cells) used.add(`${c.x},${c.y}`);
      out.push({ tent: t, cells });
      break;
    }
  }
  return out;
}

// テントのまわりのマス（行列の先頭になれる所）と、そこから離れていく向き・並ぶ人が向く向き
function tentSides(t) {
  const w = t.w ?? 1, h = t.h ?? 1, out = [];
  for (let i = 0; i < w; i++) {
    out.push({ x: t.x + i, y: t.y + h, dx: 0, dy: 1, face: 'up' });
    out.push({ x: t.x + i, y: t.y - 1, dx: 0, dy: -1, face: 'down' });
  }
  for (let j = 0; j < h; j++) {
    out.push({ x: t.x + w, y: t.y + j, dx: 1, dy: 0, face: 'left' });
    out.push({ x: t.x - 1, y: t.y + j, dx: -1, dy: 0, face: 'right' });
  }
  return out;
}

// 行列でふさいでも、行列のまわりのマスどうしが（どれだけ遠回りでも）つながったままか
function globalCheck(walkable, { w, h }) {
  return (cells, used, walk = walkable) => {
    const block = new Set([...used, ...cells.map((c) => `${c.x},${c.y}`)]);
    const ok = (x, y) => x >= 0 && y >= 0 && x < w && y < h && walk(x, y) && !block.has(`${x},${y}`);
    const around = [];
    for (const c of cells) for (const [dx, dy] of STEP) if (ok(c.x + dx, c.y + dy)) around.push(`${c.x + dx},${c.y + dy}`);
    if (!around.length) return true;
    const seen = new Set([around[0]]);
    const q = [around[0].split(',').map(Number)];
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of STEP) {
        const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
        if (seen.has(k) || !ok(nx, ny)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    return around.every((k) => seen.has(k));
  };
}
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// 行列のマスをふさいでも、そのまわりのマスが、近く（REACH_BOX マス以内）でつながったままか
const REACH_BOX = 6;
function staysConnected(cells, used, walkable) {
  const block = new Set([...used, ...cells.map((c) => `${c.x},${c.y}`)]);
  const ok = (x, y) => walkable(x, y) && !block.has(`${x},${y}`);
  const around = [];
  for (const c of cells) for (const [dx, dy] of STEP) if (ok(c.x + dx, c.y + dy)) around.push(`${c.x + dx},${c.y + dy}`);
  if (!around.length) return true;
  const [cx, cy] = [cells[0].x, cells[0].y];
  const seen = new Set([around[0]]);
  const q = [around[0].split(',').map(Number)];
  while (q.length) {
    const [x, y] = q.pop();
    for (const [dx, dy] of STEP) {
      const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
      if (seen.has(k) || Math.abs(nx - cx) > REACH_BOX || Math.abs(ny - cy) > REACH_BOX || !ok(nx, ny)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return around.every((k) => seen.has(k));
}
