// ミニゲーム（客席誘導・無線の聞き取り・ガチャガチャ）
//
// 画面の上に重ねて出す、短い遊び。タップで遊べて、キーボード（矢印キー・Enter）でも遊べる。
// どれも「説明 → 遊ぶ → 結果」の順に進み、結果 { win, score, total } で解決する。
// 失敗しても話は先へ進む（結果で変わるのは、終わりのセリフだけ）。
//
// 遊ぶときの形（game-story.js の GAMES から作る）
//   { game: 'seat', level: 1〜3 }                       … 客席誘導
//   { game: 'radio', rounds: [{ text, choices, answer }], noise?, title? } … 無線の聞き取り（answer は choices の番号）
//     noise: false なら伏せ字なしの「3 つから選ぶ」道案内（来場者にたずねられて答える）になる
//   { game: 'gacha', coins, spin, drawIcon }                 … 公式グッズのガチャガチャ（game-goods.js）

export const MINIGAMES = ['seat', 'radio'];

// ---------------------------------------------------------------- 決めごと
// 客席誘導: 段ごとの、来る組の数・組の人数の割合（1 人・2 人・3 人）・答えのほかに空いている席の数・制限時間（秒）
// 余りの席が少ないので、組を雑に座らせると、あとの組がとなり同士で座れなくなる
const SEAT_COLS = 6;
const SEAT_ROWS = 5;
const SEAT_LEVELS = {
  1: { groups: 8, sizes: [0.4, 0.45, 0.15], spare: 2, seconds: 25 },
  2: { groups: 9, sizes: [0.25, 0.45, 0.3], spare: 1, seconds: 25 },
  3: { groups: 10, sizes: [0.15, 0.45, 0.4], spare: 0, seconds: 25 },
};
// うまっている席を押したときに減る時間（ミリ秒）
const SEAT_MISS_MS = 2000;
const SEAT_MAX_GROUP = 3;
// 無線: はじめに伏せる文字の割合と、聞き直せる回数
const RADIO_MASK = 0.55;
const RADIO_REPLAYS = 2;
const TICK_MS = 100;
// ガチャのハンドルを回してから、カプセルが出るまで
const GACHA_MS = 900;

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
  for (let i = 0; i < cfg.groups; i++) {
    let r = rand(), size = 1;
    while (size < SEAT_MAX_GROUP && r >= cfg.sizes[size - 1]) { r -= cfg.sizes[size - 1]; size++; }
    const options = [];
    for (let c = 0; c < cells; c++) {
      const seats = Array.from({ length: size }, (_, k) => c + k);
      if (c % SEAT_COLS + size <= SEAT_COLS && seats.every((s) => free[s])) options.push(seats);
    }
    const pick = options.length ? options[Math.floor(rand() * options.length)] : null;
    if (!pick) continue;
    for (const c of pick) free[c] = false;
    groups.push(pick.length);
  }
  const rest = shuffle([...free.keys()].filter((c) => free[c]), rand);
  const decoys = new Set(rest.slice(0, cfg.spare));
  // 答えの席とおとりの席は空き、それ以外はもう人が座っている
  const taken = free.map((f, c) => f && !decoys.has(c));
  return { cols: SEAT_COLS, rows: SEAT_ROWS, taken, groups: shuffle(groups, rand), seconds: cfg.seconds };
}

// size 人の組を座らせる席（押した席をふくむ、同じ列の となり合った席）。押した席から右へ並ぶ形を先に選ぶ。座れなければ null
export function groupSeats(taken, cols, c, size) {
  if (taken[c]) return null;
  const col = c % cols;
  for (let shift = 0; shift < size; shift++) {
    const start = col - shift;
    if (start < 0 || start + size > cols) continue;
    const seats = Array.from({ length: size }, (_, k) => c - shift + k);
    if (seats.every((s) => !taken[s])) return seats;
  }
  return null;
}
const groupName = (size) => (size === 1 ? '1 人' : `${size} 人組`);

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
      '2 人組・3 人組は、同じ列のとなり同士に。空席はほとんど余らない。',
      `${plan.seconds} 秒で ${plan.groups.length} 組ぜんぶ案内できたらクリア。まちがえると −2 秒。`,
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
    let penalty = 0; // まちがえて減った時間
    const label = (c) => `${Math.floor(c / plan.cols) + 1}列目 ${(c % plan.cols) + 1}番 ${taken[c] ? 'うまっている' : '空き'}`;
    function paint() {
      seats.forEach((b, c) => {
        b.classList.toggle('taken', taken[c] && !mine.has(c));
        b.classList.toggle('mine', mine.has(c));
        b.setAttribute('aria-label', label(c));
      });
      f.status.textContent = `案内 ${seated}/${total}　のこり ${Math.ceil(timeLeft / 1000)} 秒`;
      const after = queue.slice(1, 3).map(groupName).join('・');
      next.textContent = queue.length ? `つぎ: ${groupName(queue[0])}${queue[0] > 1 ? '（となり同士の席へ）' : ''}${after ? `　そのあと ${after}` : ''}` : '';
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
      const use = groupSeats(taken, plan.cols, c, size);
      if (!use) {
        penalty += SEAT_MISS_MS;
        shake(seats[c], taken[c] ? 'その席はうまっています（−2 秒）' : `となりに ${size} 席並んで空いていません（−2 秒）`);
        return;
      }
      for (const s of use) { taken[s] = true; mine.add(s); }
      queue.shift();
      seated += 1;
      f.say(`${groupName(size)}を案内しました。${seated}/${total}`);
      paint();
      if (!queue.length) finish();
    }
    gridKeys(grid, plan.cols);
    paint();
    seats.find((b, c) => !taken[c])?.focus();
    const stop = timer(timeLeft, (left) => {
      timeLeft = Math.max(0, left - penalty);
      paint();
      if (!timeLeft) finish();
    }, finish);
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
      : ['来場者に行きたい場所をたずねられたら、案内する場所を選ぼう。パンフレットの地図を思い出して。', `${rounds.length} 人のうち ${needed(rounds.length)} 人を案内できたらクリア。`]);
    let score = 0;
    for (const [i, r] of rounds.entries()) {
      const ok = await radioRound(title, r, i, rounds.length, noise);
      if (ok) score += 1;
    }
    const win = score >= needed(rounds.length);
    await result(title, noise ? `${rounds.length} 問のうち ${score} 問正解。` : `${rounds.length} 人のうち ${score} 人を案内できた。`, win);
    return { win, score, total: rounds.length };
  }
  function needed(n) { return Math.ceil((n * 2) / 3); }

  function radioRound(title, round, i, n, noise) {
    return new Promise((resolve) => {
      const f = frame({ title });
      f.status.textContent = noise ? `${i + 1} / ${n} 問め` : `${i + 1} / ${n} 人め`;
      const { chars, hidden } = maskText(round.text, noise ? RADIO_MASK : 0);
      const msg = el('p', noise ? 'mg-radio' : 'mg-radio clear');
      if (!noise) msg.dataset.who = '来場者';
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

  // ---------------------------------------------------------------- グッズガチャ
  // def: { coins, spin() → { id, name, desc, isNew, count, coins }, drawIcon(canvas, id) }
  // コインがあるかぎり、何回でも続けてまわせる。結果は { win: true, score: まわした回数 }
  function gacha(def) {
    return new Promise((resolve) => {
      let spins = 0;
      let coins = def.coins;
      const f = frame({ title: '公式グッズのガチャガチャ' });
      const machine = el('div', 'mg-gacha');
      machine.setAttribute('aria-hidden', 'true');
      machine.append(el('div', 'mg-gacha-dome'), el('div', 'mg-gacha-body'));
      const prize = el('div', 'mg-prize');
      prize.hidden = true;
      const row = el('div', 'mg-gacha-btns');
      const spinBtn = button('btn', '回す（コイン 1 枚）', () => spin());
      const done = button('mg-replay', 'おわる', () => resolve({ win: true, score: spins, total: spins }));
      row.append(spinBtn, done);
      f.body.append(machine, prize, row);
      const showCoins = () => {
        f.status.textContent = `グッズコイン ${coins} 枚`;
        spinBtn.disabled = coins <= 0;
        spinBtn.textContent = coins > 0 ? (spins ? 'もう 1 回' : '回す（コイン 1 枚）') : 'コインがない';
      };
      showCoins();
      spinBtn.focus();

      function spin() {
        if (coins <= 0 || spinBtn.dataset.busy) return;
        spinBtn.dataset.busy = '1';
        spinBtn.disabled = true;
        done.disabled = true;
        prize.hidden = true;
        machine.classList.remove('turn');
        void machine.offsetWidth; // アニメーションをはじめから
        machine.classList.add('turn');
        const g = def.spin();
        coins = g.coins;
        spins++;
        const reveal = () => {
          delete spinBtn.dataset.busy;
          done.disabled = false;
          machine.classList.remove('turn');
          prize.replaceChildren();
          const cv = document.createElement('canvas');
          cv.width = 64; cv.height = 64;
          cv.className = 'mg-prize-icon';
          def.drawIcon(cv, g.id);
          const tag = el('p', 'mg-prize-tag', g.isNew ? 'NEW!' : `もう持ってる（${g.count} 個め）`);
          if (!g.isNew) tag.classList.add('dup');
          prize.append(cv, tag, el('p', 'mg-prize-name', g.name), el('p', 'mg-prize-desc', g.desc));
          prize.hidden = false;
          f.say(`${g.name}が出た。${tag.textContent}`);
          showCoins();
          (coins > 0 ? spinBtn : done).focus();
        };
        if (reduceMotion) reveal();
        else { const id = setTimeout(reveal, GACHA_MS); cleanup.push(() => clearTimeout(id)); }
      }
    });
  }

  const GAMES = { seat, radio, gacha };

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
