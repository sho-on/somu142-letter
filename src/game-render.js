// 画面の描画（ゲームの状態を読むだけで、変えない）
//
// scene に必要なもの:
//   map, layer（マップの動かない層）, npcs, player, follower, hidePlayer, target, busy, clock
// opts: { day（何日目）, elapsed（経過ミリ秒。ゆれ・点滅に使う） }
import { T, personSprite, drawObject, drawDecor } from './game-sprites.js';
import { stageStatus, toMin } from './game-timetable.js';

// ゲーム内の横幅を約 12 マスに固定し、端末のピクセルに整数倍で合わせる
const TARGET_W = 12 * T;
const SPRITE_OFFSET_Y = 8; // 人の絵（16×24）は足もとをマスに合わせ、頭を上にはみ出させる
const ANIMATED = new Set(['tent', 'stage', 'honbu']);
const LABEL_FONT = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif';

export function createRenderer(canvas, { hud }) {
  const out = canvas.getContext('2d');
  const buf = document.createElement('canvas');
  let bctx = buf.getContext('2d');
  const view = { W: TARGET_W, H: 400, scale: 2, dpr: 1 };

  function resize() {
    const vv = window.visualViewport;
    const cssW = vv?.width ?? innerWidth;
    const cssH = vv?.height ?? innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.max(1, Math.floor((cssW * dpr) / TARGET_W));
    Object.assign(view, { dpr, scale, W: Math.ceil((cssW * dpr) / scale), H: Math.ceil((cssH * dpr) / scale) });
    canvas.width = view.W * scale;
    canvas.height = view.H * scale;
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    buf.width = view.W;
    buf.height = view.H;
    bctx = buf.getContext('2d');
    bctx.imageSmoothingEnabled = false;
    out.imageSmoothingEnabled = false;
  }

  function camera(scene) {
    const { player: p, map } = scene;
    const mw = map.w * T, mh = map.h * T;
    let cx = p.px + T / 2 - view.W / 2;
    let cy = p.py + T / 2 - view.H / 2;
    cx = mw <= view.W ? (mw - view.W) / 2 : Math.max(0, Math.min(mw - view.W, cx));
    cy = mh <= view.H ? (mh - view.H) / 2 : Math.max(0, Math.min(mh - view.H, cy));
    return [Math.round(cx), Math.round(cy)];
  }

  // 画面上の位置（CSS ピクセル）→ マス。fy は縦の小数のマス位置（人の頭のあたりの判定に使う）
  function screenToTile(scene, clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const ix = ((clientX - r.left) * view.dpr) / view.scale;
    const iy = ((clientY - r.top) * view.dpr) / view.scale;
    const [cx, cy] = camera(scene);
    return [Math.floor((ix + cx) / T), Math.floor((iy + cy) / T), (iy + cy) / T];
  }

  // マスの中心 → 画面上の位置（CSS ピクセル）
  function tileToScreen(scene, x, y) {
    const [cx, cy] = camera(scene);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + ((x * T + T / 2 - cx) * view.scale) / view.dpr, y: r.top + ((y * T + T / 2 - cy) * view.scale) / view.dpr };
  }

  function skyTint(clock) {
    const m = toMin(clock);
    if (m >= 18 * 60) return 'rgba(40, 40, 110, .28)';
    if (m >= 16 * 60 + 30) return 'rgba(255, 150, 90, .14)';
    return null;
  }

  function draw(scene, { day, elapsed }) {
    const { map } = scene;
    if (!map) return;
    const ctx = bctx;
    const [cx, cy] = camera(scene);
    ctx.fillStyle = map.outdoor ? '#a9d9a0' : '#2f2a3a';
    ctx.fillRect(0, 0, view.W, view.H);
    ctx.drawImage(scene.layer, -cx, -cy);

    // 奥（上）から順に描く
    const items = [];
    for (const o of map.objects) {
      if (ANIMATED.has(o.type)) items.push({ y: o.y + (o.h ?? 1) - 1, draw: () => drawObject(ctx, o, cx, cy, elapsed) });
    }
    for (const d of map.decor) items.push({ y: d.y - 0.5, draw: () => drawDecor(ctx, d, cx, cy, elapsed) });
    const actors = [...scene.npcs, ...(scene.hidePlayer ? [] : [scene.player]), ...(scene.follower ? [scene.follower] : [])];
    for (const a of actors) {
      items.push({ y: a.py / T + 0.01, draw: () => ctx.drawImage(personSprite(a.look, a.dir, a.frame), Math.round(a.px - cx), Math.round(a.py - cy - SPRITE_OFFSET_Y)) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    // 案内: 目的の人の頭上に印
    const tg = scene.target;
    if (tg && !scene.busy) {
      const bob = Math.round(Math.sin(elapsed / 200) * 2);
      const sx = tg.x * T - cx + T / 2, sy = tg.y * T - cy - (tg.npc ? 14 : 2) + bob;
      ctx.fillStyle = '#f3b6c2';
      ctx.beginPath(); ctx.moveTo(sx - 5, sy - 6); ctx.lineTo(sx + 5, sy - 6); ctx.lineTo(sx, sy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7b5aa6'; ctx.fillRect(sx - 1, sy - 5, 2, 2);
    }

    const tint = skyTint(scene.clock);
    if (tint && map.outdoor) { ctx.fillStyle = tint; ctx.fillRect(0, 0, view.W, view.H); }

    out.drawImage(buf, 0, 0, view.W * view.scale, view.H * view.scale);
    drawLabels(scene, cx, cy, day);
    drawArrow(scene, cx, cy, elapsed);
  }

  // 文字はゲーム内の小さな解像度ではつぶれるので、拡大したあとに端末の解像度で描く
  function label(text, ix, iy, { bg = 'rgba(255,253,248,.92)', fg = '#3b3b44', size = 5.6, bold = true, border = null } = {}) {
    const s = view.scale;
    const fs = Math.round(size * s);
    out.font = `${bold ? 700 : 500} ${fs}px ${LABEL_FONT}`;
    const w = out.measureText(text).width + fs * 0.9;
    const h = fs * 1.5;
    const x = Math.round(ix * s - w / 2), y = Math.round(iy * s - h);
    if (x + w < 0 || x > view.W * s || y + h < 0 || y > view.H * s) return;
    out.fillStyle = bg;
    out.beginPath();
    if (out.roundRect) out.roundRect(x, y, w, h, h / 2);
    else out.rect(x, y, w, h);
    out.fill();
    if (border) { out.strokeStyle = border; out.lineWidth = Math.max(1, s / 2); out.stroke(); }
    out.fillStyle = fg;
    out.textAlign = 'center';
    out.textBaseline = 'middle';
    out.fillText(text, x + w / 2, y + h / 2 + 1);
  }

  function drawLabels(scene, cx, cy, day) {
    const { map } = scene;
    const m = toMin(scene.clock);
    for (const b of map.buildings) {
      if (b.name) label(b.name, b.x * T + (b.w * T) / 2 - cx, b.y * T + Math.min(b.h * T * 0.45, 30) - cy, { bg: 'rgba(47,125,111,.88)', fg: '#fff' });
    }
    for (const o of map.objects) {
      const ox = o.x * T + ((o.w ?? 1) * T) / 2 - cx;
      const oy = o.y * T - cy;
      switch (o.type) {
        case 'tent': label(o.label, ox, oy + 4, { size: 4.6 }); break;
        case 'honbu': label('本部', ox, oy + 4, { bg: '#7b5aa6', fg: '#fff' }); break;
        case 'gate': label('第142回明大祭', ox, oy, { bg: '#f3b6c2', size: 6, border: '#7b5aa6' }); break;
        case 'fountain-sign': label('創造の泉', ox, oy + 2, { size: 4.4, bold: false }); break;
        case 'room-door': if (o.label) label(o.label, ox, oy + 2, { size: 4.6, bg: '#fffdf8', border: '#beaecc' }); break;
        case 'counter-sign': if (o.label) label(o.label, ox, oy + 2, { size: 4.6, bg: 'rgba(47,125,111,.9)', fg: '#fff' }); break;
        case 'note': if (o.label) label(o.label, ox, oy + 2, { size: 4.4 }); break;
        case 'stage': {
          const { now, next } = stageStatus(day, o.id, m);
          const text = now ? `♪ ${now.title}` : next ? `次 ${next.start} ${next.title}` : '本日終了';
          label(o.name, ox, oy - 6, { size: 4.6, bg: 'rgba(47,42,58,.88)', fg: '#fff' });
          label(text, ox, oy + 4, { size: 4.6, bg: now ? '#f3b6c2' : '#fffdf8', border: '#7b5aa6' });
          break;
        }
        default: break;
      }
    }
  }

  // 目的地が画面の外にあるときは、画面のふちに矢印を出す
  function drawArrow(scene, cx, cy, elapsed) {
    const tg = scene.target;
    if (!tg || scene.busy) return;
    const tx = tg.x * T + T / 2 - cx, ty = tg.y * T + T / 2 - cy;
    const margin = 14;
    // 上の表示（目的・時刻）にかからないように
    const top = Math.max(margin, ((hud.getBoundingClientRect().bottom - 8) * view.dpr) / view.scale);
    if (tx > margin && tx < view.W - margin && ty > top && ty < view.H - margin) return;
    const px = scene.player.px + T / 2 - cx, py = scene.player.py + T / 2 - cy;
    const dx = tx - px, dy = ty - py;
    const kx = dx > 0 ? (view.W - margin - px) / dx : dx < 0 ? (margin - px) / dx : Infinity;
    const ky = dy > 0 ? (view.H - margin - py) / dy : dy < 0 ? (top - py) / dy : Infinity;
    const k = Math.max(0, Math.min(kx, ky));
    const s = view.scale * 7 * (1 + Math.sin(elapsed / 180) * 0.08);
    out.save();
    out.translate((px + dx * k) * view.scale, (py + dy * k) * view.scale);
    out.rotate(Math.atan2(dy, dx));
    out.fillStyle = '#f3b6c2';
    out.strokeStyle = '#7b5aa6';
    out.lineWidth = view.scale;
    out.beginPath();
    out.moveTo(s, 0); out.lineTo(-s * 0.7, -s * 0.75); out.lineTo(-s * 0.35, 0); out.lineTo(-s * 0.7, s * 0.75);
    out.closePath();
    out.fill(); out.stroke();
    out.restore();
  }

  resize();
  return { resize, draw, screenToTile, tileToScreen };
}
