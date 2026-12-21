// ミニゲーム（客席誘導・無線の聞き取り・雨対策）
//
// 画面の上に重ねて出す、短い遊び。タップで遊べて、キーボード（矢印キー・Enter）でも遊べる。
// どれも「説明 → 遊ぶ → 結果」の順に進み、結果 { win, score, total } で解決する。
// 失敗しても話は先へ進む（結果で変わるのは、終わりのセリフだけ）。
//
// 使うときの形（game-story.js の goal に書く）
//   { game: 'seat', level: 1〜3 }                       … 客席誘導
//   { game: 'radio', rounds: [{ text, choices, answer }] } … 無線の聞き取り（answer は choices の番号）
//   { game: 'rain' }                                     … 雨対策

export const MINIGAMES = ['seat', 'radio', 'rain'];

// ---------------------------------------------------------------- 決めごと
// 客席誘導: 段ごとの、来る人の数・2 人組の割合・おとりの空席の数・制限時間（秒）
const SEAT_COLS = 6;
const SEAT_ROWS = 5;
const SEAT_LEVELS = {
  1: { visitors: 6, pairRate: 0, decoys: 6, seconds: 30 },
  2: { visitors: 8, pairRate: 0.35, decoys: 4, seconds: 35 },
  3: { visitors: 10, pairRate: 0.5, decoys: 2, seconds: 40 },
};
// 無線: はじめに伏せる文字の割合と、聞き直せる回数
const RADIO_MASK = 0.55;
const RADIO_REPLAYS = 2;
// 雨対策: 遊ぶ時間・雨もりが始まる間隔・押さえるまでの猶予（ミリ秒）・勝ちに要る割合
const RAIN_TENTS = ['焼きそば', 'からあげ', 'クレープ', 'たこ焼き', 'ポテト', 'かき氷', 'フランク', 'ドリンク', 'わたあめ'];
const RAIN_COLS = 3;
const RAIN_MS = 24000;
const RAIN_EVERY_MS = 1600;
const RAIN_GRACE_MS = 2600;
const RAIN_WIN_RATE = 0.7;
const TICK_MS = 100;

const shuffle = (list, rand) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---------------------------------------------------------------- 客席の並び（Node からも使う）
// 必ず全員を座らせられるように、先に「答えの座り方」を決めてから、残りの席をうめる
export function makeSeatPlan(level, rand = Math.random) {
  const cfg = SEAT_LEVELS[level] ?? SEAT_LEVELS[1];
  const cells = SEAT_COLS * SEAT_ROWS;
  const free = new Array(cells).fill(true);
  const groups = [];
  for (let i = 0; i < cfg.visitors; i++) {
    const pair = rand() < cfg.pairRate;
    const options = [];
    for (let c = 0; c < cells; c++) {
      if (!free[c]) continue;
      if (!pair) options.push([c]);
      else if (c % SEAT_COLS < SEAT_COLS - 1 && free[c + 1]) options.push([c, c + 1]);
    }
    const pick = options.length ? options[Math.floor(rand() * options.length)] : null;
    if (!pick) continue;
    for (const c of pick) free[c] = false;
    groups.push(pick.length);
  }
  const rest = shuffle([...free.keys()].filter((c) => free[c]), rand);
  const decoys = new Set(rest.slice(0, cfg.decoys));
  // 答えの席とおとりの席は空き、それ以外はもう人が座っている
  const taken = free.map((f, c) => f && !decoys.has(c));
  return { cols: SEAT_COLS, rows: SEAT_ROWS, taken, groups: shuffle(groups, rand), seconds: cfg.seconds };
}

// 2 人組を座らせる席（押した席と、その右か左のとなり）。座れなければ null
export function pairSeats(taken, cols, c) {
  if (taken[c]) return null;
  const col = c % cols;
  if (col < cols - 1 && !taken[c + 1]) return [c, c + 1];
  if (col > 0 && !taken[c - 1]) return [c - 1, c];
  return null;
}

// 無線の文を伏せ字にする。句読点と空白は伏せない
const KEEP = /[\s、。！？「」（）・…〜ー]/;
export function maskText(text, rate, rand = Math.random) {
  const chars = [...text];
  const hidden = chars.map((ch) => !KEEP.test(ch) && rand() < rate);
  return { chars, hidden };
}

// ---------------------------------------------------------------- 画面
export function createMinigames(root, { reduceMotion = false } = {}) {
  let open = false;
  let cleanup = [];

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const button = (cls, text, onClick) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };

  // 盤面（ボタンの格子）を矢印キーで動けるようにする
  function gridKeys(grid, cols) {
    const onKey = (e) => {
      const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
      if (!(e.key in keys)) return;
      const list = [...grid.querySelectorAll('button')];
      const i = list.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const j = i + keys[e.key];
      if (j >= 0 && j < list.length) list[j].focus();
    };
    grid.addEventListener('keydown', onKey);
  }

  function frame({ title, info }) {
    root.replaceChildren();
    const box = el('div', 'mg-box');
    const h = el('p', 'mg-title', title);
    h.id = 'mg-title';
    const status = el('p', 'mg-status');
    const body = el('div', 'mg-body');
    const live = el('p', 'visually-hidden');
    live.setAttribute('aria-live', 'polite');
    box.append(h, status, body, live);
    if (info) box.insertBefore(el('p', 'mg-info', info), status);
    root.append(box);
    return { box, status, body, say: (t) => { live.textContent = t; } };
  }

  // 説明の画面（「はじめる」で始まる）
  function intro(title, rules) {
    return new Promise((resolve) => {
      const f = frame({ title });
      f.status.hidden = true;
      const ul = el('ul', 'mg-rules');
      for (const r of rules) ul.append(el('li', null, r));
      const go = button('btn', 'はじめる', resolve);
      f.body.append(ul, go);
      go.focus();
    });
  }

  // 結果の画面（「つづける」で閉じる）
  function result(title, text, win) {
    return new Promise((resolve) => {
      const f = frame({ title });
      f.status.textContent = win ? 'クリア！' : 'ざんねん……';
      f.status.classList.add(win ? 'win' : 'lose');
      const p = el('p', 'mg-result', text);
      const go = button('btn', 'つづける', resolve);
      f.body.append(p, go);
      f.say(`${f.status.textContent} ${text}`);
      go.focus();
    });
  }

  function timer(ms, onTick, onEnd) {
    const end = performance.now() + ms;
    const id = setInterval(() => {
      const left = Math.max(0, end - performance.now());
      onTick(left);
      if (left <= 0) { clearInterval(id); onEnd(); }
    }, TICK_MS);
    cleanup.push(() => clearInterval(id));
    return () => clearInterval(id);
  }

  // ------------------------------------------------ 客席誘導
  async function seat({ level = 1 }) {
    const title = '客席誘導';
    const plan = makeSeatPlan(level);
    const rules = [
      '来た人を、空いている席に案内しよう。',
      plan.groups.includes(2) ? '2 人組は、となり同士の席に。' : '空いている席をタップすると案内できる。',
      `${plan.seconds} 秒のうちに、${plan.groups.length} 組ぜんぶ座れたらクリア。`,
    ];
    await intro(title, rules);
    const taken = plan.taken.slice();
    const mine = new Set();
    const queue = plan.groups.slice();
    const total = queue.length;
    let seated = 0;
    const f = frame({ title });
    const stage = el('p', 'mg-stage', 'ステージ');
    const grid = el('div', 'mg-grid mg-seats');
    grid.style.setProperty('--cols', plan.cols);
    const next = el('p', 'mg-next');
    f.body.append(stage, grid, next);
    const seats = plan.taken.map((_, c) => {
      const b = button('mg-seat', '', () => tap(c));
      grid.append(b);
      return b;
    });
    let timeLeft = plan.seconds * 1000;
    const label = (c) => `${Math.floor(c / plan.cols) + 1}列目 ${(c % plan.cols) + 1}番 ${taken[c] ? 'うまっている' : '空き'}`;
    function paint() {
      seats.forEach((b, c) => {
        b.classList.toggle('taken', taken[c] && !mine.has(c));
        b.classList.toggle('mine', mine.has(c));
        b.setAttribute('aria-label', label(c));
      });
      f.status.textContent = `案内 ${seated}/${total}　のこり ${Math.ceil(timeLeft / 1000)} 秒`;
      next.textContent = queue.length ? `つぎ: ${queue[0] === 2 ? '2 人組（となり同士の席へ）' : '1 人'}${queue.length > 1 ? `　あと ${queue.length - 1} 組` : ''}` : '';
    }
    let finish;
    const done = new Promise((r) => { finish = r; });
    function shake(b, text) {
      f.say(text);
      next.textContent = text;
      if (!reduceMotion) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
      setTimeout(paint, 700);
    }
    function tap(c) {
      if (!queue.length) return;
      const size = queue[0];
      const use = size === 2 ? pairSeats(taken, plan.cols, c) : (taken[c] ? null : [c]);
      if (!use) { shake(seats[c], taken[c] ? 'その席はうまっています' : 'となりの席が空いていません'); return; }
      for (const s of use) { taken[s] = true; mine.add(s); }
      queue.shift();
      seated += 1;
      f.say(`${size === 2 ? '2 人組' : '1 人'}を案内しました。${seated}/${total}`);
      paint();
      if (!queue.length) finish();
    }
    gridKeys(grid, plan.cols);
    paint();
    seats.find((b, c) => !taken[c])?.focus();
    const stop = timer(timeLeft, (left) => { timeLeft = left; paint(); }, finish);
    await done;
    stop();
    const win = seated === total;
    await result(title, win ? `${total} 組、ぜんぶ席に案内できた。` : `${total} 組のうち ${seated} 組を案内できた。`, win);
    return { win, score: seated, total };
  }

  // ------------------------------------------------ 無線の聞き取り
  async function radio({ rounds, title = '無線の聞き取り', noise = true }) {
    await intro(title, noise
      ? ['雑音まじりの無線を聞いて、どこへ行けばいいか選ぼう。', `「もう一度聞く」で、聞こえる文字が増える（${RADIO_REPLAYS} 回まで）。`, `${rounds.length} 問のうち ${needed(rounds.length)} 問正解でクリア。`]
      : ['来場者の行きたい場所を聞いて、答えを選ぼう。', `${rounds.length} 問のうち ${needed(rounds.length)} 問正解でクリア。`]);
    let score = 0;
    for (const [i, r] of rounds.entries()) {
      const ok = await radioRound(title, r, i, rounds.length, noise);
      if (ok) score += 1;
    }
    const win = score >= needed(rounds.length);
    await result(title, `${rounds.length} 問のうち ${score} 問正解。`, win);
    return { win, score, total: rounds.length };
  }
  function needed(n) { return Math.ceil((n * 2) / 3); }

  function radioRound(title, round, i, n, noise) {
    return new Promise((resolve) => {
      const f = frame({ title });
      f.status.textContent = `${i + 1} / ${n} 問め`;
      const { chars, hidden } = maskText(round.text, noise ? RADIO_MASK : 0);
      const msg = el('p', noise ? 'mg-radio' : 'mg-radio clear');
      const choices = el('div', 'mg-choices');
      let replays = RADIO_REPLAYS;
      const replay = noise ? button('mg-replay', '', () => {
        if (replays <= 0) return;
        replays -= 1;
        const masked = hidden.map((h, k) => (h ? k : -1)).filter((k) => k >= 0);
        for (const k of masked.slice(0, Math.ceil(masked.length / 2))) hidden[k] = false;
        paint();
        f.say(`もう一度: ${shown()}`);
      }) : null;
      const shown = () => chars.map((ch, k) => (hidden[k] ? '＊' : ch)).join('');
      function paint() {
        msg.textContent = shown();
        if (replay) {
          replay.textContent = `もう一度聞く（あと ${replays} 回）`;
          replay.disabled = replays <= 0;
        }
      }
      const btns = round.choices.map((c, k) => button('mg-choice', c, () => pick(k)));
      choices.append(...btns);
      f.body.append(msg, ...(replay ? [replay] : []), choices);
      paint();
      f.say(shown());
      btns[0].focus();
      let picked = false;
      function pick(k) {
        if (picked) return;
        picked = true;
        const ok = k === round.answer;
        btns.forEach((b, j) => {
          b.disabled = true;
          if (j === round.answer) b.classList.add('right');
          else if (j === k) b.classList.add('wrong');
        });
        if (replay) replay.disabled = true;
        msg.textContent = round.text;
        f.status.textContent = ok ? '正解！' : `正解は「${round.choices[round.answer]}」`;
        f.say(f.status.textContent);
        const go = button('btn mg-go', i + 1 < n ? 'つぎへ' : '結果を見る', () => resolve(ok));
        f.body.append(go);
        go.focus();
      }
    });
  }

  // ------------------------------------------------ 雨対策
  async function rain() {
    const title = '雨対策';
    await intro(title, [
      '雨もりしはじめたテントをタップして、シートと重りで押さえよう。',
      `早く押さえないと、商品がぬれてしまう。${Math.round(RAIN_MS / 1000)} 秒がんばろう。`,
      `雨もりの ${Math.round(RAIN_WIN_RATE * 10)} 割を押さえられたらクリア。`,
    ]);
    const f = frame({ title });
    const grid = el('div', 'mg-grid mg-tents');
    grid.style.setProperty('--cols', RAIN_COLS);
    f.body.append(grid);
    const leak = new Map(); // テントの番号 → 雨もりが始まった時刻
    let fixed = 0, missed = 0, total = 0;
    const tents = RAIN_TENTS.map((name, k) => {
      const b = button('mg-tent', name, () => tap(k));
      grid.append(b);
      return b;
    });
    function paint(left) {
      tents.forEach((b, k) => {
        b.classList.toggle('leak', leak.has(k));
        b.setAttribute('aria-label', `${RAIN_TENTS[k]}のテント${leak.has(k) ? '　雨もり中' : ''}`);
      });
      f.status.textContent = `押さえた ${fixed}　ぬれた ${missed}　のこり ${Math.ceil(left / 1000)} 秒`;
    }
    function tap(k) {
      if (!leak.has(k)) return;
      leak.delete(k);
      fixed += 1;
      f.say(`${RAIN_TENTS[k]}を押さえた`);
      if (!reduceMotion) { tents[k].classList.remove('pop'); void tents[k].offsetWidth; tents[k].classList.add('pop'); }
    }
    gridKeys(grid, RAIN_COLS);
    tents[4].focus();
    let lastSpawn = -Infinity;
    const start = performance.now();
    await new Promise((resolve) => {
      timer(RAIN_MS, (left) => {
        const now = performance.now();
        for (const [k, t0] of leak) {
          if (now - t0 > RAIN_GRACE_MS) { leak.delete(k); missed += 1; f.say(`${RAIN_TENTS[k]}がぬれてしまった`); }
        }
        // 終わり際には新しい雨もりを出さない（押さえる猶予がないので）
        if (now - lastSpawn > RAIN_EVERY_MS && now - start < RAIN_MS - RAIN_GRACE_MS) {
          const dry = [...tents.keys()].filter((k) => !leak.has(k));
          const k = dry[Math.floor(Math.random() * dry.length)];
          leak.set(k, now);
          total += 1;
          lastSpawn = now;
          f.say(`${RAIN_TENTS[k]}が雨もり`);
        }
        paint(left);
      }, resolve);
    });
    missed += leak.size;
    leak.clear();
    const win = total > 0 && fixed / total >= RAIN_WIN_RATE;
    await result(title, `${total} か所の雨もりのうち、${fixed} か所を押さえた。`, win);
    return { win, score: fixed, total };
  }

  const GAMES = { seat, radio, rain };

  // 途中でやめる（確認用の場面移動など）。遊んでいたミニゲームは null で解決する
  let cancel = null;
  function abort() { cancel?.(); }

  async function play(def) {
    const fn = GAMES[def.game];
    if (!fn) throw new Error(`ミニゲーム ${def.game} がありません`);
    open = true;
    root.hidden = false;
    try {
      return await Promise.race([fn(def), new Promise((r) => { cancel = () => r(null); })]);
    } finally {
      cancel = null;
      for (const c of cleanup) c();
      cleanup = [];
      root.hidden = true;
      root.replaceChildren();
      open = false;
    }
  }

  return { play, abort, isOpen: () => open };
}
