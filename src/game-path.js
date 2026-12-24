// 経路探索（ブラウザと Node の両方から使う。DOM に触れない）
//
// - findPath: 1 枚のマップの中を A* で 4 方向に探す
// - planRoute: 出入口・階段のつながりをたどって、別のマップまでの道筋を探す

const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]];

// マップの (x, y) が歩けるか。trigger（出入口・階段）は目的地のときだけ通れる
export function walkable(map, x, y, goal) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return false;
  if (map.solid[y * map.w + x]) return false;
  if (map.trigger[y * map.w + x] && !(goal && goal[0] === x && goal[1] === y)) return false;
  return true;
}

// A* の候補を「一番近そうなもの」から取り出すための二分ヒープ
class MinHeap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }
  push(item) {
    const a = this.items;
    a.push(item);
    for (let i = a.length - 1; i > 0;) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

// maxNodes: 調べるマスの上限（通りすがりの人の短い散歩などで、全体を探さないように）
export function findPath(map, sx, sy, gx, gy, { maxNodes = Infinity } = {}) {
  if (sx === gx && sy === gy) return [];
  if (!walkable(map, gx, gy, [gx, gy])) return null;
  const W = map.w;
  const key = (x, y) => y * W + x;
  const start = key(sx, sy);
  const g = new Map([[start, 0]]);
  const from = new Map();
  const open = new MinHeap();
  open.push([Math.abs(gx - sx) + Math.abs(gy - sy), sx, sy]);
  const closed = new Set();
  while (open.size) {
    const [, x, y] = open.pop();
    const k = key(x, y);
    if (closed.has(k)) continue;
    closed.add(k);
    if (closed.size > maxNodes) return null;
    if (x === gx && y === gy) {
      const path = [];
      for (let c = k; c !== start; c = from.get(c)) path.push([c % W, Math.floor(c / W)]);
      return path.reverse();
    }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!walkable(map, nx, ny, [gx, gy])) continue;
      const nk = key(nx, ny);
      const ng = g.get(k) + 1;
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        from.set(nk, k);
        open.push([ng + Math.abs(gx - nx) + Math.abs(gy - ny), nx, ny]);
      }
    }
  }
  return null;
}

// (sx, sy) から歩いて行けるマスの集合（幅優先で 1 回だけ調べる）
function reachableSet(map, sx, sy) {
  const seen = new Set([sy * map.w + sx]);
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      const k = ny * map.w + nx;
      if (seen.has(k) || !walkable(map, nx, ny)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

// 通れない所をタップしたとき、そこから近い順に広げて、(sx, sy) から行けるマスを探す
export function nearestReachable(map, sx, sy, tx, ty, maxRadius = 3) {
  const reach = reachableSet(map, sx, sy);
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;
  if (!inBounds(tx, ty)) return null;
  const seen = new Set([ty * map.w + tx]);
  const queue = [[tx, ty]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    if (reach.has(y * map.w + x)) return [x, y];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny) || Math.max(Math.abs(nx - tx), Math.abs(ny - ty)) > maxRadius) continue;
      const k = ny * map.w + nx;
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return null;
}

// 目的のマスそのものに立てないとき（人・机など）、隣のマスのうち一番近いものへの道
export function pathToAdjacent(map, sx, sy, tx, ty) {
  let best = null;
  for (const [dx, dy] of DIRS) {
    const nx = tx + dx, ny = ty + dy;
    if (nx === sx && ny === sy) return { path: [], at: [nx, ny] };
    if (!walkable(map, nx, ny)) continue;
    const p = findPath(map, sx, sy, nx, ny);
    if (p && (!best || p.length < best.path.length)) best = { path: p, at: [nx, ny] };
  }
  return best;
}

// マップからの出口の一覧: { x, y, to: { map, x, y } }
export function exitsOf(maps, map) {
  const list = [];
  for (const d of map.links) if (d.to && maps[d.to.map]) list.push(d);
  for (const s of map.stairs ?? []) {
    for (const f of map.building ? floorsOf(maps, map.building) : []) {
      if (f.id === map.id) continue;
      const spawn = arrivalStair(f, s).spawn;
      list.push({ x: s.x, y: s.y, to: { map: f.id, x: spawn.x, y: spawn.y }, floor: f.floor });
    }
  }
  return list;
}

// 階段 from を使って別の階 floorMap へ移ったときに出る階段（同じ id のもの）
//   同じ id がない階（その階まで通じていない階段）では、いちばん近い位置の階段・エレベーターに出る
export function arrivalStair(floorMap, from) {
  const same = floorMap.stairs.find((t) => from?.id && t.id === from.id);
  if (same || !from) return same ?? floorMap.stairs[0];
  const d = (t) => Math.abs(t.x - from.x) + Math.abs(t.y - from.y);
  return floorMap.stairs.reduce((a, b) => (d(b) < d(a) ? b : a));
}

export function floorsOf(maps, building) {
  return Object.values(maps)
    .filter((m) => m.building === building && m.stairs?.length)
    .sort((a, b) => a.floor - b.floor);
}

// from から to（その隣でもよい）まで、マップをまたいだ道筋を探す。
// 返り値: [{ map, x, y, exit }...]（最後の要素の exit は null）または null
export function planRoute(maps, from, to, { adjacent = false } = {}) {
  const reachTarget = (map, x, y) => adjacent
    ? pathToAdjacent(map, x, y, to.x, to.y)
    : (findPath(map, x, y, to.x, to.y) ? { at: [to.x, to.y] } : null);

  const start = { map: from.map, x: from.x, y: from.y, prev: null, exit: null };
  const queue = [start];
  const seen = new Set([`${from.map}:${from.x},${from.y}`]);
  while (queue.length) {
    const node = queue.shift();
    const map = maps[node.map];
    if (node.map === to.map && reachTarget(map, node.x, node.y)) {
      const legs = [];
      for (let n = node, next = null; n; next = n, n = n.prev) legs.unshift({ map: n.map, x: n.x, y: n.y, exit: next ? next.exit : null });
      return legs;
    }
    for (const e of exitsOf(maps, map)) {
      const k = `${e.to.map}:${e.to.x},${e.to.y}`;
      if (seen.has(k)) continue;
      if (!findPath(map, node.x, node.y, e.x, e.y) && !(node.x === e.x && node.y === e.y)) continue;
      seen.add(k);
      queue.push({ map: e.to.map, x: e.to.x, y: e.to.y, prev: node, exit: e });
    }
  }
  return null;
}

// 道案内の行き先（game-story.js の ESCORT_PLACES の 1 つ）の、マップ・着いたとみなす四角・そこへ歩いて行くマス
//   maps … MAPS。to.map と to.label … 建物の中の教室など（札で見分ける）。to.door … 建物の入口（屋外）
//   to.type … 屋外の置き物（id・label・name のどれかで見分ける）
export function escortGoal(maps, place) {
  const to = place.to;
  const mapId = to.map ?? 'outdoor', map = maps[mapId];
  if (!map) return null;
  if (to.door) {
    const l = map.links.find((k) => k.to?.map === to.door);
    return l && { map: mapId, x: l.outside.x, y: l.outside.y, rect: { x: l.outside.x, y: l.outside.y, w: 1, h: 1 } };
  }
  const o = map.objects.find((k) => (!to.type || k.type === to.type) && (!to.id || k.id === to.id) && (!to.label || k.label === to.label) && (!to.name || k.name === to.name));
  if (!o) return null;
  const rect = { x: o.x, y: o.y, w: o.w ?? 1, h: o.h ?? 1 };
  for (let i = -1; i <= rect.w; i++) for (let j = -1; j <= rect.h; j++) {
    const inside = i >= 0 && j >= 0 && i < rect.w && j < rect.h;
    if (!inside && walkable(map, rect.x + i, rect.y + j)) return { map: mapId, x: rect.x + i, y: rect.y + j, rect };
  }
  return null;
}

// (x, y) から四角までのマス数（四角の中なら 0）
export function distToRect(x, y, r) {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w - 1));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.h - 1));
  return dx + dy;
}
