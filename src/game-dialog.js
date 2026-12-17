// 会話の枠（1 文字ずつ表示し、タップ・Enter・スペースで送る）
//
// セリフの形は game-story.js を参照。
//   '文字列' … ナレーション / { who, text } … 人のセリフ / { radio: true, text } … 無線

const TYPE_MS = 28;

export function createDialog({ box, who, line, live }, { reduceMotion = false, onOpenChange = () => {} } = {}) {
  let queue = [];
  let done = null;
  let typing = null;

  function show(item) {
    box.classList.toggle('radio', !!item.radio);
    box.classList.toggle('narration', !item.radio && !item.who);
    who.textContent = item.radio ? '無線' : (item.who ?? '');
    if (live) live.textContent = who.textContent ? `${who.textContent}：${item.text}` : item.text;
    const chars = [...item.text];
    line.textContent = '';
    box.classList.add('typing');
    let i = 0;
    typing = {
      text: item.text,
      id: setInterval(() => {
        i += 1;
        line.textContent = chars.slice(0, i).join('');
        if (i >= chars.length) finishTyping();
      }, reduceMotion ? 0 : TYPE_MS),
    };
  }

  function finishTyping() {
    if (!typing) return;
    clearInterval(typing.id);
    line.textContent = typing.text;
    typing = null;
    box.classList.remove('typing');
  }

  function next() {
    const l = queue.shift();
    if (l === undefined) {
      box.hidden = true;
      if (live) live.textContent = '';
      onOpenChange(false);
      const d = done;
      done = null;
      d?.();
      return;
    }
    show(typeof l === 'string' ? { text: l } : l);
  }

  // セリフを順に流し、最後まで読まれたら解決する
  function say(lines) {
    return new Promise((resolve) => {
      if (!lines?.length) { resolve(); return; }
      if (done) throw new Error('会話の途中で別の会話を始めようとしました');
      queue = lines.slice();
      done = resolve;
      box.hidden = false;
      onOpenChange(true);
      next();
      // キーボードで遊んでいる人がそのまま Enter で送れるように
      if (document.activeElement && document.activeElement !== document.body) box.focus({ preventScroll: true });
    });
  }

  // 表示途中なら全文を出し、出し終わっていれば次へ
  function advance() {
    if (typing) finishTyping();
    else next();
  }

  box.addEventListener('click', advance);

  return { say, advance, isOpen: () => !box.hidden };
}
