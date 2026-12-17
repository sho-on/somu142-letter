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

export function findPath(map, sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [];
  if (!walkable(map, gx, gy, [gx, gy])) return null;
  const W = map.w;
  const key = (x, y) => y * W + x;
  const g = new Map([[key(sx, sy), 0]]);
  const from = new Map();
  // 小さなマップなので二分ヒープではなく単純な配列で十分
  const open = [[Math.abs(gx - sx) + Math.abs(gy - sy), sx, sy]];
  const closed = new Set();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, x, y] = open.splice(bi, 1)[0];
    const k = key(x, y);
    if (closed.has(k)) continue;
    closed.add(k);
    if (x === gx && y === gy) {
      const path = [];
      let c = k;
      while (c !== key(sx, sy)) { path.push([c % W, Math.floor(c / W)]); c = from.get(c); }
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
    for (const f of maps[map.id].building ? floorsOf(maps, map.building) : []) {
      if (f.id === map.id) continue;
      list.push({ x: s.x, y: s.y, to: { map: f.id, x: f.stairSpawn.x, y: f.stairSpawn.y }, floor: f.floor });
    }
  }
  return list;
}

export function floorsOf(maps, building) {
  return Object.values(maps)
    .filter((m) => m.building === building && m.stairs?.length)
    .sort((a, b) => a.floor - b.floor)
    .map((m) => ({ id: m.id, floor: m.floor, stairSpawn: m.stairs[0].spawn }));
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
