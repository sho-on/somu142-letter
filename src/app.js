(() => {
  'use strict';

  const SITE = window.SITE;
  const $ = (id) => document.getElementById(id);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
  const isLine = /\bLine\//i.test(navigator.userAgent);

  const els = {
    top: $('top'), letter: $('letter'), envelope: $('envelope'), seal: $('seal'), hint: $('hint'),
    form: $('form'), pw: $('pw'), error: $('error'), openBtn: $('open-btn'), closed: $('closed'),
    to: $('to'), pages: $('pages'), saveAll: $('save-all'), lineTip: $('line-tip'), back: $('back'),
    lb: $('lightbox'), lbStage: $('lb-stage'), lbImg: $('lb-img'), lbSave: $('lb-save'), lbClose: $('lb-close'),
  };

  let opened = null; // { to, files: File[], urls: string[] }

  // ---------- 公開期間 ----------
  // closeDate の日本時間 23:59:59 を過ぎたらフォームを隠す
  const closeAt = new Date(`${SITE.closeDate}T23:59:59+09:00`);
  if (Date.now() > closeAt.getTime()) {
    els.form.hidden = true;
    els.closed.hidden = false;
  }

  // ---------- 届く演出（タップでスキップ） ----------
  const skipDrop = () => els.envelope.classList.remove('drop');
  els.envelope.addEventListener('animationend', (e) => { if (e.animationName === 'drop') skipDrop(); });
  document.addEventListener('pointerdown', skipDrop, { once: true });

  // ---------- 暗号（build.mjs と同じ手順） ----------
  const enc = new TextEncoder();
  const fromHex = (h) => new Uint8Array(h.match(/../g).map((b) => parseInt(b, 16)));
  const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const normalize = (s) => s.normalize('NFKC').replace(/\s+/gu, '');

  async function derive(password) {
    const base = await crypto.subtle.importKey('raw', enc.encode(normalize(password)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(SITE.salt), iterations: SITE.iterations }, base, 384);
    return { id: toHex(bits.slice(0, 16)), keyBytes: bits.slice(16) };
  }

  async function unlock(password) {
    const { id, keyBytes } = await derive(password);
    const res = await fetch(`data/${id}.bin`, { cache: 'no-store' });
    if (res.status === 404) return null; // その ID の手紙がない＝パスワード違い
    if (!res.ok) throw new Error(`HTTP ${res.status}`); // 通信・サーバー側の問題
    const buf = new Uint8Array(await res.arrayBuffer());
    const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12)));
    const headerLen = new DataView(plain.buffer).getUint32(0);
    const header = JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + headerLen)));
    let offset = 4 + headerLen;
    const files = header.images.map((img, i) => {
      const bytes = plain.slice(offset, offset + img.size);
      offset += img.size;
      return Object.assign(new File([bytes], `somu142-letter-${i + 1}.jpg`, { type: img.type }), { w: img.w, h: img.h });
    });
    return { to: header.to, files, urls: files.map((f) => URL.createObjectURL(f)) };
  }

  // ---------- パスワード送信 ----------
  function showError(msg) {
    els.error.textContent = msg;
    els.envelope.classList.remove('drop', 'shake');
    void els.envelope.offsetWidth; // アニメーションをやり直す
    els.envelope.classList.add('shake');
  }

  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = els.pw.value;
    if (!normalize(value)) { showError('パスワードを入力してください。'); return; }
    els.error.textContent = '';
    els.openBtn.disabled = true;
    els.openBtn.textContent = '確認しています…';
    try {
      const result = await unlock(value);
      if (!result) { showError('パスワードが違うようです。'); return; }
      opened = result;
      els.pw.blur();
      els.top.classList.add('unlocked');
      els.envelope.classList.remove('drop', 'shake');
      els.envelope.classList.add('ready');
      els.seal.tabIndex = 0;
      els.hint.textContent = '封蝋をタップしてください';
      els.envelope.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    } catch (err) {
      console.error(err);
      showError('読み込みに失敗しました。通信環境を確かめて、もう一度お試しください。');
    } finally {
      els.openBtn.disabled = false;
      els.openBtn.textContent = '手紙を開く';
    }
  });

  // ---------- 開封演出（封蝋タップ → 蓋が開く → 便箋が出る） ----------
  let opening = false;
  els.seal.addEventListener('click', async () => {
    if (!opened || opening) return;
    opening = true;
    els.hint.textContent = '';
    const env = els.envelope;

    // 演出中はどこをタップしてもスキップ（演出が終わったらリスナーを外す）
    const ac = new AbortController();
    const skip = new Promise((resolve) => {
      setTimeout(() => document.addEventListener('pointerdown', resolve, { once: true, signal: ac.signal }), 0);
    });
    const step = (ms) => Promise.race([wait(ms), skip]);

    els.top.classList.add('focus');
    env.classList.remove('ready');
    env.classList.add('opening');
    await step(520);
    env.classList.add('flap-back');
    await step(900);
    ac.abort();
    showLetter();
  });

  function showLetter() {
    const { to, files, urls } = opened;
    els.to.textContent = to;
    els.pages.replaceChildren(...files.map((f, i) => {
      const fig = document.createElement('figure');
      fig.className = 'page';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', `${i + 1}枚目を拡大する`);
      const img = new Image(f.w, f.h);
      img.src = urls[i];
      img.alt = `手紙 ${i + 1}枚目`;
      btn.append(img);
      btn.addEventListener('click', () => openLightbox(i));
      fig.append(btn);
      if (files.length > 1) {
        const cap = document.createElement('figcaption');
        cap.textContent = `${i + 1} / ${files.length}`;
        fig.append(cap);
      }
      return fig;
    }));
    els.saveAll.textContent = files.length > 1 ? `この手紙を保存する（${files.length}枚）` : 'この手紙を保存する';
    els.lineTip.hidden = !isLine;
    els.top.hidden = true;
    els.letter.hidden = false;
    window.scrollTo(0, 0);
    els.to.focus({ preventScroll: true }); // 読み上げ・キーボード操作の起点を手紙の見出しへ
  }

  els.back.addEventListener('click', () => location.reload());

  // ---------- 保存 ----------
  async function save(files) {
    // iPhone / Android: 共有シート（「画像を保存」）
    if (navigator.canShare && navigator.canShare({ files })) {
      try { await navigator.share({ files }); return; }
      catch (err) { if (err.name === 'AbortError') return; }
    }
    // それ以外: ダウンロード
    for (const f of files) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  els.saveAll.addEventListener('click', () => save(opened.files));

  // ---------- 拡大表示（ピンチ・ダブルタップ・ドラッグ） ----------
  let lbIndex = 0;
  const z = { scale: 1, x: 0, y: 0 };
  const pointers = new Map();
  let pinchStart = null;
  let lastTap = 0;

  const MIN_SCALE = 1;
  const MAX_SCALE = 5;
  const DOUBLE_TAP_SCALE = 2.5;
  const DOUBLE_TAP_MS = 300;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  let returnFocusTo = null;

  // 変形前（scale=1, 移動なし）の画像の位置と大きさ。transform-origin は左上。
  // offset* は transform の影響を受けないので、z を書き換えた直後でも正しい値になる。
  function baseRect() {
    const img = els.lbImg;
    const lb = els.lb.getBoundingClientRect(); // offsetParent は fixed の .lightbox
    return { left: lb.left + img.offsetLeft, top: lb.top + img.offsetTop, width: img.offsetWidth, height: img.offsetHeight };
  }

  // 画像が画面外へ逃げないように移動量を制限する。
  // 画面より大きいときは端が画面の内側に入らない範囲、小さいときは画面の内側に収まる範囲。
  function clampPan() {
    const st = els.lbStage.getBoundingClientRect();
    const b = baseRect();
    const w = b.width * z.scale, h = b.height * z.scale;
    const xA = st.left - b.left, xB = st.right - w - b.left;
    const yA = st.top - b.top, yB = st.bottom - h - b.top;
    z.x = clamp(z.x, Math.min(xA, xB), Math.max(xA, xB));
    z.y = clamp(z.y, Math.min(yA, yB), Math.max(yA, yB));
  }

  function applyZoom() {
    if (z.scale === MIN_SCALE) { z.x = 0; z.y = 0; } else clampPan();
    els.lbImg.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.scale})`;
    els.lb.classList.toggle('zoomed', z.scale > MIN_SCALE);
  }
  function resetZoom() { z.scale = MIN_SCALE; applyZoom(); }

  // 画面上の点 (px, py) が指す画像上の位置を固定したまま、拡大率を変える
  function zoomAt(newScale, px, py) {
    newScale = clamp(newScale, MIN_SCALE, MAX_SCALE);
    const b = baseRect();
    const ox = px - b.left, oy = py - b.top;
    z.x = ox - (ox - z.x) * (newScale / z.scale);
    z.y = oy - (oy - z.y) * (newScale / z.scale);
    z.scale = newScale;
    applyZoom();
  }

  function openLightbox(i) {
    lbIndex = i;
    returnFocusTo = document.activeElement;
    els.lbImg.src = opened.urls[i];
    els.lbImg.alt = `手紙 ${i + 1}枚目`;
    resetZoom();
    els.lb.hidden = false;
    document.body.style.overflow = 'hidden';
    els.lbClose.focus();
  }
  function closeLightbox() {
    els.lb.hidden = true;
    document.body.style.overflow = '';
    pointers.clear();
    pinchStart = null;
    returnFocusTo?.focus();
  }
  els.lbClose.addEventListener('click', closeLightbox);
  els.lbSave.addEventListener('click', () => save([opened.files[lbIndex]]));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !els.lb.hidden) closeLightbox(); });

  els.lbStage.addEventListener('pointerdown', (e) => {
    els.lbStage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: z.scale };
    } else if (pointers.size === 1) {
      const now = Date.now();
      if (now - lastTap < DOUBLE_TAP_MS) {
        zoomAt(z.scale > MIN_SCALE ? MIN_SCALE : DOUBLE_TAP_SCALE, e.clientX, e.clientY);
        lastTap = 0;
      }
      else lastTap = now;
    }
  });
  els.lbStage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchStart) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(pinchStart.scale * dist / pinchStart.dist, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (pointers.size === 1 && z.scale > MIN_SCALE) {
      z.x += e.clientX - prev.x;
      z.y += e.clientY - prev.y;
      applyZoom();
    }
  });
  const endPointer = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchStart = null; };
  els.lbStage.addEventListener('pointerup', endPointer);
  els.lbStage.addEventListener('pointercancel', endPointer);
})();
