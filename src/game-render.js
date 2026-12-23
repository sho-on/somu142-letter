// 画面の描画（ゲームの状態を読むだけで、変えない）
//
// scene に必要なもの:
//   map, layer（マップの動かない層）, npcs, items（ひみつの場所の光）, player, follower, hidePlayer, busy, clock,
//   talkedToday（今日もう話した登場人物の id。吹き出しを出さない）
// opts: { day（何日目）, elapsed（経過ミリ秒。ゆれ・点滅に使う） }
import { T, personSprite, drawObject, drawDecor, drawClosedTent } from './game-sprites.js';
import { stageStatus, toMin } from './game-timetable.js';

// ゲーム内の横幅を約 12 マスに固定し、端末のピクセルに整数倍で合わせる
const TARGET_W = 12 * T;
const SPRITE_OFFSET_Y = 8; // 人の絵（16×24）は足もとをマスに合わせ、頭を上にはみ出させる
const ANIMATED = new Set(['tent', 'stage', 'info']);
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

  // 上の表示（目的・時刻）の下端。ゲームの内部の座標で
  function hudBottom() {
    if (hud.hidden) return 0;
    return Math.max(0, ((hud.getBoundingClientRect().bottom - 8) * view.dpr) / view.scale);
  }

  function camera(scene) {
    const { player: p, map } = scene;
    const mw = map.w * T, mh = map.h * T;
    let cx = p.px + T / 2 - view.W / 2;
    let cy = p.py + T / 2 - view.H / 2;
    cx = mw <= view.W ? (mw - view.W) / 2 : Math.max(0, Math.min(mw - view.W, cx));
    if (mh <= view.H) {
      // 画面に収まる部屋は、上の表示の下の空いているところのまん中に置く
      const top = Math.min(hudBottom(), view.H - mh);
      cy = -(top + (view.H - top - mh) / 2);
    } else {
      cy = Math.max(0, Math.min(mh - view.H, cy));
    }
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

  // 時刻で空の色を補間する。昼は色なし → 午後に暖色 → 夕焼け → 紫の夕暮れ → 夜の紺
  const SKY_KEYS = [
    // 10 月末の東京は 16:50 ごろに日が沈む
    [12 * 60, [255, 200, 120, 0]],
    [13 * 60, [255, 200, 120, .05]],
    [14 * 60 + 30, [255, 170, 90, .12]],
    [15 * 60 + 45, [255, 150, 70, .2]],
    [16 * 60 + 20, [240, 110, 70, .3]],
    [16 * 60 + 50, [130, 70, 140, .36]],
    [17 * 60 + 20, [30, 34, 100, .45]],
  ];
  function skyColor(clock) {
    const m = toMin(clock);
    if (m <= SKY_KEYS[0][0]) return null;
    const last = SKY_KEYS[SKY_KEYS.length - 1];
    let c = last[1];
    for (let i = 1; i < SKY_KEYS.length; i++) {
      const [m1, c1] = SKY_KEYS[i];
      if (m <= m1) {
        const [m0, c0] = SKY_KEYS[i - 1];
        const k = (m - m0) / (m1 - m0);
        c = c0.map((v, j) => v + (c1[j] - v) * k);
        break;
      }
    }
    return c[3] > 0.005 ? c : null;
  }
  // ちょうちんの明かり（16:00 から灯りはじめ、17:00 にいちばん明るい）
  const LIT_FROM = 16 * 60, LIT_FULL = 17 * 60;
  const lanternLit = (clock) => Math.max(0, Math.min(1, (toMin(clock) - LIT_FROM) / (LIT_FULL - LIT_FROM)));
  const CLOSE = 18 * 60; // 一般公開の終わり。模擬店を閉める
  const LIT_R = 22; // 明かりの広がり（ドット）
  // 並木のイルミネーション（16:30 から灯りはじめ、17:00 にいちばん明るい）
  const ILLUM_FROM = 16 * 60 + 30, ILLUM_FULL = 17 * 60;
  const illumLit = (clock) => Math.max(0, Math.min(1, (toMin(clock) - ILLUM_FROM) / (ILLUM_FULL - ILLUM_FROM)));
  // ステージの照明（夕方からは暗くならないように、空の色の上に明るく重ねる）
  const STAGE_FROM = 16 * 60, STAGE_FULL = 16 * 60 + 45;
  const stageLit = (clock) => Math.max(0, Math.min(1, (toMin(clock) - STAGE_FROM) / (STAGE_FULL - STAGE_FROM)));

  // 屋外はそのまま、屋内は窓ごしの光として弱めて重ねる
  function skyTint(clock, outdoor) {
    const c = skyColor(clock);
    if (!c) return null;
    const a = outdoor ? c[3] : c[3] * 0.35;
    return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a.toFixed(3)})`;
  }

  function draw(scene, { day, elapsed }) {
    const { map } = scene;
    if (!map) return;
    const ctx = bctx;
    const [cx, cy] = camera(scene);
    if (map.outdoor) {
      ctx.fillStyle = '#a9d9a0';
      ctx.fillRect(0, 0, view.W, view.H);
      ctx.drawImage(scene.layer, -cx, -cy);
    } else {
      drawRoomFrame(ctx, map, cx, cy);
      ctx.drawImage(scene.layer, -cx, -cy);
    }
    drawTapFx(ctx, scene, cx, cy, elapsed);

    // 奥（上）から順に描く
    const items = [];
    for (const o of map.objects) {
      // 一般公開が終わったら、模擬店（1 マスのテント）に布をかけて閉める
      const closed = map.outdoor && o.type === 'tent' && o.no && toMin(scene.clock) >= CLOSE;
      if (ANIMATED.has(o.type)) items.push({ y: o.y + (o.h ?? 1) - 1, draw: () => { drawObject(ctx, o, cx, cy, elapsed); if (closed) drawClosedTent(ctx, o, cx, cy); } });
    }
    const lit = map.outdoor ? lanternLit(scene.clock) : 0;
    const ilit = map.outdoor ? illumLit(scene.clock) : 0;
    for (const d of map.decor) items.push({ y: d.y - 0.5, draw: () => drawDecor(ctx, d, cx, cy, elapsed, d.type === 'illum' ? ilit : lit) });
    for (const it of scene.items ?? []) items.push({ y: it.y - 0.5, draw: () => drawSparkle(ctx, it, cx, cy, elapsed) });
    const actors = [...scene.npcs, ...(scene.hidePlayer ? [] : [scene.player]), ...(scene.follower ? [scene.follower] : [])];
    for (const a of actors) {
      items.push({ y: a.py / T + 0.01, draw: () => ctx.drawImage(personSprite(a.look, a.dir, a.frame), Math.round(a.px - cx), Math.round(a.py - cy - SPRITE_OFFSET_Y)) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    // 話せる登場人物の頭の上に「…」
    if (!scene.busy) {
      for (const a of scene.npcs) {
        if (a.story && !scene.talkedToday?.has(a.story.id)) drawBubble(ctx, Math.round(a.px - cx + T / 2), Math.round(a.py - cy - SPRITE_OFFSET_Y) - 2, false);
      }
      // 道案内の来場者: ついてきている間は頭の上にミント色の印、はぐれたら「！」
      const f = scene.follower;
      if (f) {
        const fx = Math.round(f.px - cx + T / 2), fy = Math.round(f.py - cy - SPRITE_OFFSET_Y) - 2;
        if (f.lost) drawBubble(ctx, fx, fy, true);
        else drawFollowMark(ctx, fx, fy, elapsed);
      }
    }

    const tint = skyTint(scene.clock, map.outdoor);
    if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, view.W, view.H); }
    // 夕暮れの中で、ちょうちん・イルミネーション・ステージの照明が明るく見える（空の色の上に重ねる）
    if (map.outdoor && (lit > 0 || ilit > 0)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const d of map.decor) {
        const k = d.type === 'lantern' ? lit : d.type === 'illum' ? ilit : 0;
        if (!k) continue;
        const gx = d.x * T - cx + 8, gy = d.y * T - cy + 5;
        if (gx < -LIT_R || gy < -LIT_R || gx > view.W + LIT_R || gy > view.H + LIT_R) continue;
        const g = ctx.createRadialGradient(gx, gy, 1, gx, gy, LIT_R);
        if (d.type === 'lantern') { g.addColorStop(0, `rgba(255, 190, 110, ${(0.42 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(255, 150, 80, 0)'); }
        else { g.addColorStop(0, `rgba(255, 240, 190, ${(0.38 * k).toFixed(3)})`); g.addColorStop(1, 'rgba(255, 230, 170, 0)'); }
        ctx.fillStyle = g;
        ctx.fillRect(gx - LIT_R, gy - LIT_R, LIT_R * 2, LIT_R * 2);
      }
      ctx.restore();
    }
    const slit = map.outdoor ? stageLit(scene.clock) : 0;
    if (slit > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const o of map.objects) {
        if (o.type !== 'stage' || !stageStatus(day, o.id, toMin(scene.clock)).now) continue;
        const sx = o.x * T - cx, sy = o.y * T - cy, w = o.w * T, h = o.h * T;
        const r = Math.max(w, h) * 1.1;
        const g = ctx.createRadialGradient(sx + w / 2, sy + h / 2, 2, sx + w / 2, sy + h / 2, r);
        g.addColorStop(0, `rgba(255, 236, 200, ${(0.5 * slit).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 220, 180, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx + w / 2 - r, sy + h / 2 - r, r * 2, r * 2);
      }
      ctx.restore();
      // 照明の電球は、暗さに負けないように上から描き直す
      const on = Math.floor(elapsed / 400) % 2;
      for (const o of map.objects) {
        if (o.type !== 'stage' || !stageStatus(day, o.id, toMin(scene.clock)).now) continue;
        const sx = o.x * T - cx, sy = o.y * T - cy, w = o.w * T;
        ctx.fillStyle = on ? '#fff3c4' : '#ffc7d2';
        for (let i = 6; i < w - 4; i += 10) ctx.fillRect(sx + i, sy + 4, 3, 3);
      }
    }

    out.drawImage(buf, 0, 0, view.W * view.scale, view.H * view.scale);
    drawLabels(scene, cx, cy, day);
  }

  // 屋内: 部屋のまわりを建物の壁の色と薄い格子で埋め、部屋に影と枠をつける
  function drawRoomFrame(ctx, map, cx, cy) {
    ctx.fillStyle = '#4a4358';
    ctx.fillRect(0, 0, view.W, view.H);
    ctx.fillStyle = '#524a62';
    const ox = ((-cx % T) + T) % T, oy = ((-cy % T) + T) % T;
    for (let x = ox; x < view.W; x += T) ctx.fillRect(x, 0, 1, view.H);
    for (let y = oy; y < view.H; y += T) ctx.fillRect(0, y, view.W, 1);
    const mw = map.w * T, mh = map.h * T;
    ctx.fillStyle = 'rgba(20, 16, 28, .45)';
    ctx.fillRect(-cx + 3, -cy + 3, mw, mh);
    ctx.fillStyle = '#2f2a3a';
    ctx.fillRect(-cx - 1, -cy - 1, mw + 2, mh + 2);
  }

  // ひみつの場所の、きらっと光る印（ゆっくり明滅する）
  function drawSparkle(ctx, it, cx, cy, elapsed) {
    const x = Math.round(it.x * T - cx + T / 2), y = Math.round(it.y * T - cy + T / 2);
    const k = (Math.sin(elapsed / 260 + it.x) + 1) / 2;
    const r = 2 + Math.round(k * 3);
    ctx.fillStyle = 'rgba(60, 40, 80, .28)';
    ctx.fillRect(x - 3, y + 3, 7, 2);
    ctx.fillStyle = '#7b5aa6';
    ctx.fillRect(x - 2, y - 1, 5, 4); // 物（小さな包み）
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(x - 1, y, 3, 2);
    ctx.fillStyle = `rgba(255, 240, 160, ${0.55 + k * 0.45})`;
    ctx.fillRect(x, y - 3 - r, 1, r * 2 + 1);
    ctx.fillRect(x - r, y - 3, r * 2 + 1, 1);
  }

  // 話しかけられる人の頭上の吹き出し。goal なら白地に紫の「！」、そうでなければ小さな「…」
  // ついてくる来場者の目印（下向きの小さな三角が、ゆっくり上下する）
  function drawFollowMark(ctx, sx, sy, elapsed) {
    const y = sy - 7 + (Math.floor(elapsed / 300) % 2);
    for (let i = 0; i < 5; i++) {
      const w = 9 - 2 * i;
      ctx.fillStyle = '#2f6f5f';
      ctx.fillRect(sx - 4 + i, y + i, w, 1);
      if (i > 0 && w > 2) { ctx.fillStyle = '#8fdcc2'; ctx.fillRect(sx - 3 + i, y + i, w - 2, 1); }
    }
  }

  function drawBubble(ctx, sx, sy, goal) {
    const w = 9, h = goal ? 10 : 6;
    const x = sx - Math.floor(w / 2), y = sy - h - 3;
    ctx.fillStyle = '#7b5aa6';
    ctx.fillRect(x - 1, y, w + 2, h);
    ctx.fillRect(x, y - 1, w, h + 2);
    ctx.fillStyle = goal ? '#fffdf8' : '#efeaf6';
    ctx.fillRect(x, y, w, h);
    // しっぽ
    ctx.fillStyle = '#7b5aa6';
    ctx.fillRect(sx - 1, y + h, 3, 1);
    ctx.fillRect(sx, y + h + 1, 1, 2);
    ctx.fillStyle = goal ? '#fffdf8' : '#efeaf6';
    ctx.fillRect(sx, y + h, 1, 1);
    ctx.fillStyle = '#7b5aa6';
    if (goal) {
      ctx.fillRect(sx, y + 2, 1, 4);
      ctx.fillRect(sx - 1, y + 2, 1, 4);
      ctx.fillRect(sx - 1, y + 7, 2, 1);
    } else {
      for (const dx of [-3, 0, 3]) ctx.fillRect(sx + dx - 1, y + 3, 2, 1);
    }
  }

  // タップした場所に広がる輪と、歩いている間の行き先の印
  const TAP_FX_MS = 350;
  function drawTapFx(ctx, scene, cx, cy, elapsed) {
    const p = scene.player;
    const dest = p?.path?.at(-1);
    if (dest && !scene.hidePlayer) {
      const dx = dest[0] * T + T / 2 - cx, dy = dest[1] * T + T / 2 - cy;
      ctx.fillStyle = 'rgba(123, 90, 166, .55)';
      ctx.beginPath(); ctx.moveTo(dx, dy - 4); ctx.lineTo(dx + 6, dy); ctx.lineTo(dx, dy + 4); ctx.lineTo(dx - 6, dy); ctx.closePath(); ctx.fill();
    }
    const fx = scene.tapFx;
    if (!fx) return;
    const t = (elapsed - fx.t0) / TAP_FX_MS;
    if (t < 0 || t > 1) return;
    const x = fx.x * T + T / 2 - cx, y = fx.y * T + T / 2 - cy;
    ctx.save();
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = fx.ok ? '#e98ea4' : '#8a8494';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + t * 7, 2 + t * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (!fx.ok) {
      ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke();
    }
    ctx.restore();
  }

  // 文字はゲーム内の小さな解像度ではつぶれるので、拡大したあとに端末の解像度で描く
  // min は CSS ピクセルでの最小の文字の大きさ（拡大率が小さい端末でも読めるように）
  function label(text, ix, iy, { bg = 'rgba(255,253,248,.92)', fg = '#3b3b44', size = 5.6, min = 11, bold = true, border = null } = {}) {
    const s = view.scale;
    const fs = Math.round(Math.max(size * s, min * view.dpr));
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

  // プレイヤーから 2 マス以内で、いちばん近い小さいテント
  function nearestSmallTent(map, pl) {
    if (!pl) return null;
    let best = null, bd = 2.5;
    for (const o of map.objects) {
      if (o.type !== 'tent' || !o.no) continue;
      const d = Math.hypot(pl.px / T - (o.x + (o.w - 1) / 2), pl.py / T - (o.y + (o.h - 1) / 2));
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  function drawLabels(scene, cx, cy, day) {
    const { map } = scene;
    const m = toMin(scene.clock);
    for (const b of map.buildings) {
      if (b.name) label(b.name, b.x * T + (b.w * T) / 2 - cx, b.y * T + Math.min(b.h * T * 0.45, 30) - cy, { bg: 'rgba(47,125,111,.9)', fg: '#fff', min: 12 });
    }
    const nearTent = nearestSmallTent(map, scene.player);
    for (const o of map.objects) {
      const ox = o.x * T + ((o.w ?? 1) * T) / 2 - cx;
      const oy = o.y * T - cy;
      switch (o.type) {
        case 'tent': // 並んだ小さいテントは、いちばん近い 1 つだけ札を出す（札だらけにならないように）
          if (!o.no || o === nearTent) label(o.label, ox, oy + 4, { size: 4.6 });
          break;
        case 'info': label('総合インフォメーション', ox, oy + 4, { bg: '#7b5aa6', fg: '#fff', min: 11 }); break;
        case 'gate': label('第142回明大祭', ox, oy, { bg: '#f3b6c2', size: 6, min: 13, border: '#7b5aa6' }); break;
        case 'place-sign': label(o.name, ox, oy + 2, { size: 4.4, bold: false }); break;
        case 'room-door': if (o.label && o.sign !== false && !o.toilet) label(o.label, ox, oy + 2, { size: 4.6, bg: '#fffdf8', border: '#beaecc' }); break;
        case 'counter-sign': if (o.label) label(o.label, ox, oy + 2, { size: 4.6, bg: 'rgba(47,125,111,.9)', fg: '#fff' }); break;
        case 'note': if (o.label) label(o.label, ox, oy + 2, { size: 4.4 }); break;
        case 'hanger': label('着替え', ox, oy + 2, { size: 4.4, bg: '#7b5aa6', fg: '#fff' }); break;
        case 'stage': {
          const { now, next } = stageStatus(day, o.id, m);
          const text = now ? `♪ ${now.title}` : next ? `次 ${next.start} ${next.title}` : '本日終了';
          label(o.name, ox, oy - 8, { size: 4.6, min: 12, bg: 'rgba(47,42,58,.88)', fg: '#fff' });
          label(text, ox, oy + 4, { size: 4.6, bg: now ? '#f3b6c2' : '#fffdf8', border: '#7b5aa6' });
          break;
        }
        default: break;
      }
    }
  }



  resize();
  return { resize, draw, screenToTile, tileToScreen };
}
