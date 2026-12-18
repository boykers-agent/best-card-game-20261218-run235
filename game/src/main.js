// Gilded Pyramid — Pairs to Thirteen.
// A pyramid solitaire duel against the House: click two uncovered ("free")
// cards that add up to 13 to clear them; a King clears alone. Draw from the
// stock when stuck, but every draw feeds the House +15. Clear all 28 pyramid
// cards to win; run out of stock with no pair left and the House takes it.
//
// Every deal is guaranteed winnable. The pyramid is built backwards from a
// legal clearing plan (see clearingPlan below): an ordered list of pairs and
// lone Kings where every card is uncovered at its removal moment. Pair slots
// get ranks summing to 13, so replaying the plan always clears the pyramid —
// a solution exists in every deal and the stock is a safety net, never a
// requirement.

const SUITS = ['♠', '♥', '♣', '♦'];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const ROWS = 7;                       // 1+2+...+7 = 28 pyramid cards
const CARD_W = 88, CARD_H = 124;
const STEP_X = 94, STEP_Y = 57;       // overlap: each card covers the two below it
const PYR_TOP = 118;
const HOUSE_PER_DRAW = 15;

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

// ---------- deterministic RNG (seeded deals + reproducible screenshots) ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(1);
const randInt = (n) => Math.floor(rng() * n);
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------- solvable deal construction ----------
// First find a legal clearing plan for the bare pyramid shape: an ordered
// list of groups (pairs, plus two lone Kings) where every card in a group is
// uncovered at the moment its group is removed. This is a small randomized
// greedy search with restarts — pick a random removable group (two free
// cards, or a free King) until the pyramid is empty; if it dead-ends, start
// over. It succeeds within a couple of attempts. The apex is always a King:
// it only becomes free once both cards below it are gone, and any partner
// left standing that long would still be blocking one of those two cards,
// so the apex can never be half of a pair. The second King sits anywhere
// from the third row down.
const POS = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c <= r; c++) POS.push({ row: r, col: c });
const coverersOf = (id) => {
  const { row, col } = POS[id];
  if (row === ROWS - 1) return [];
  const below = ((row + 1) * (row + 2)) / 2;
  return [below + col, below + col + 1];
};

function clearingPlan(secondKing) {
  const kings = new Set([0, secondKing]);
  for (let attempt = 0; attempt < 500; attempt++) {
    const remaining = new Set(POS.map((_, id) => id));
    const groups = [];
    let stuck = false;
    while (remaining.size && !stuck) {
      const free = [...remaining].filter((id) =>
        coverersOf(id).every((j) => !remaining.has(j)));
      const options = free.filter((id) => kings.has(id)).map((id) => [id]);
      const plain = free.filter((id) => !kings.has(id));
      for (let i = 0; i < plain.length; i++)
        for (let j = i + 1; j < plain.length; j++) options.push([plain[i], plain[j]]);
      if (!options.length) { stuck = true; break; }
      const group = options[randInt(options.length)];
      groups.push(group);
      for (const id of group) remaining.delete(id);
    }
    if (!stuck) return groups;
  }
  throw new Error('no clearing plan found'); // unreachable in practice
}

// Rank pairs assigned to the plan's pair-groups: 13 pairs summing to 13.
// Rank counts stay <= 3, inside one real 52-card deck.
function rankPairs() {
  const pairs = [[1, 12], [1, 12], [2, 11], [2, 11], [3, 10], [3, 10],
                 [4, 9], [4, 9], [5, 8], [5, 8], [6, 7], [6, 7], [6, 7]];
  shuffle(pairs);
  return pairs.map(([a, b]) => (rng() < 0.5 ? [a, b] : [b, a]));
}

function buildDeal(seed) {
  rng = mulberry32(seed);
  const secondKing = 3 + randInt(25); // any slot from the third row down
  const plan = clearingPlan(secondKing);
  const pairs = rankPairs();
  const used = new Set();             // "rank-suit" already dealt
  const takeSuit = (rank) => {
    const free = [0, 1, 2, 3].filter((s) => !used.has(rank + '-' + s));
    const suit = free[randInt(free.length)];
    used.add(rank + '-' + suit);
    return suit;
  };
  const pyramid = [];                 // index = row*(row+1)/2 + col
  const solution = plan;              // groups of pyramid indices, in order
  let pairIdx = 0;
  for (const group of plan) {
    const ranks = group.length === 1 ? [13] : pairs[pairIdx++];
    group.forEach((id, k) => {
      const { row, col } = POS[id];
      pyramid[id] = { id, row, col, rank: ranks[k], suit: takeSuit(ranks[k]), gone: false, where: 'pyramid' };
    });
  }
  // Whatever is left of the 52-card deck becomes the 24-card stock.
  const stock = [];
  for (let rank = 1; rank <= 13; rank++)
    for (let suit = 0; suit < 4; suit++)
      if (!used.has(rank + '-' + suit))
        stock.push({ id: 100 + stock.length, rank, suit, gone: false, where: 'stock' });
  shuffle(stock);
  return { pyramid, stock, solution };
}

// A pyramid card is free when both cards overlapping it from the row below
// (col and col+1 of row+1) are gone. Bottom-row cards are always free.
function isFree(state, card) {
  if (card.gone || card.where !== 'pyramid') return false;
  if (card.row === ROWS - 1) return true;
  const below = ((card.row + 1) * (card.row + 2)) / 2;
  return state.pyramid[below + card.col].gone && state.pyramid[below + card.col + 1].gone;
}
const wasteTop = (state) => (state.waste.length ? state.waste[state.waste.length - 1] : null);
const cardName = (c) => RANKS[c.rank] + SUITS[c.suit];

// All currently playable removals: King singles and pairs among free pyramid
// cards plus the waste top. Used for hints and loss detection.
function findMoves(state) {
  const free = state.pyramid.filter((c) => isFree(state, c));
  const top = wasteTop(state);
  const pool = top ? [...free, top] : free;
  const moves = [];
  for (const c of pool) if (c.rank === 13) moves.push([c]);
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++)
      if (pool[i].rank + pool[j].rank === 13) moves.push([pool[i], pool[j]]);
  return moves;
}

// ---------- game state ----------
let S = null;          // live state
let seedCounter = Number(params.get('seed') || 7);
let selected = null;   // currently selected card object
let undoStack = [];
let timerId = null, startedAt = 0, elapsedBefore = 0, playing = false;
let soundOn = true, audioCtx = null;

function newState(seed) {
  const { pyramid, stock, solution } = buildDeal(seed);
  return {
    seed, pyramid, stock, waste: [], solution,
    score: 0, house: 0, combo: 1, bestCombo: 1, draws: 0, pairs: 0,
    over: false, won: false,
  };
}
const cardsLeft = () => S.pyramid.filter((c) => !c.gone).length;
const fmtTime = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const elapsed = () => elapsedBefore + (playing ? (Date.now() - startedAt) / 1000 : 0);

function snapshot() {
  undoStack.push(JSON.stringify({
    gone: S.pyramid.map((c) => c.gone),
    stock: S.stock.map((c) => c.id), waste: S.waste.map((c) => c.id),
    score: S.score, house: S.house, combo: S.combo, draws: S.draws, pairs: S.pairs,
  }));
  if (undoStack.length > 60) undoStack.shift();
}
function restore(json) {
  const d = JSON.parse(json);
  const byId = new Map([...S.pyramid, ...S.stock, ...S.waste].map((c) => [c.id, c]));
  S.pyramid.forEach((c, i) => { c.gone = d.gone[i]; c.where = 'pyramid'; });
  S.stock = d.stock.map((id) => { const c = byId.get(id); c.where = 'stock'; c.gone = false; return c; });
  S.waste = d.waste.map((id) => { const c = byId.get(id); c.where = 'waste'; c.gone = false; return c; });
  S.score = d.score; S.house = d.house; S.combo = d.combo; S.draws = d.draws; S.pairs = d.pairs;
  S.over = false; S.won = false; selected = null;
}

// ---------- audio: tiny WebAudio synth, created on first interaction ----------
function beep(freq, dur = 0.12, type = 'sine', gain = 0.16, when = 0) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (e) { /* audio is decoration; never break the game */ }
}
const sfx = {
  pick: () => beep(660, 0.07, 'triangle', 0.10),
  pair: (combo) => { const base = 523 * Math.pow(1.059, Math.min(combo - 1, 8));
                     beep(base, 0.14, 'triangle', 0.16); beep(base * 1.335, 0.18, 'triangle', 0.16, 0.07); },
  king: () => { beep(784, 0.16, 'triangle', 0.18); beep(1047, 0.24, 'triangle', 0.18, 0.09); },
  draw: () => beep(330, 0.08, 'sine', 0.10),
  bad: () => beep(160, 0.16, 'sawtooth', 0.06),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.3, 'triangle', 0.18, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => beep(f, 0.32, 'sine', 0.15, i * 0.16)),
};

// ---------- rendering ----------
function cardEl(card, extraClass = '') {
  const el = document.createElement('div');
  const red = card.suit === 1 || card.suit === 3;
  el.className = 'card ' + (red ? 'red' : 'black') + (card.rank >= 11 ? ' face' : '') + ' ' + extraClass;
  el.dataset.id = card.id;
  const face = card.rank === 13 ? '♛' : card.rank === 12 ? '♕' : card.rank === 11 ? '♞' : SUITS[card.suit];
  el.innerHTML =
    `<div class="corner">${RANKS[card.rank]}<span class="s">${SUITS[card.suit]}</span></div>` +
    `<div class="pip">${face}</div>` +
    `<div class="val">${card.rank === 13 ? 'CLEARS ALONE' : 'NEEDS ' + RANKS[13 - card.rank]}</div>` +
    `<div class="corner br">${RANKS[card.rank]}<span class="s">${SUITS[card.suit]}</span></div>`;
  el.title = cardName(card);
  return el;
}
const pyrX = (row, col) => 640 - ((row + 1) * STEP_X - (STEP_X - CARD_W)) / 2 + col * STEP_X;
const pyrY = (row) => PYR_TOP + row * STEP_Y;

function render(dealAnim = false) {
  const board = $('pyramid');
  board.innerHTML = '';
  for (const card of S.pyramid) {
    if (card.gone) continue;
    const free = isFree(S, card);
    const el = cardEl(card, (free ? 'free' : 'covered') + (dealAnim ? ' dealIn' : ''));
    el.style.left = pyrX(card.row, card.col) + 'px';
    el.style.top = pyrY(card.row) + 'px';
    el.style.zIndex = 10 + card.row;
    if (dealAnim) el.style.animationDelay = (card.row * 0.07 + card.col * 0.03) + 's';
    if (selected === card) el.classList.add('selected');
    el.addEventListener('click', () => onCardClick(card, el));
    board.appendChild(el);
  }
  // stock + waste (your hand)
  const stockSlot = $('stockSlot'), wasteSlot = $('wasteSlot');
  stockSlot.innerHTML = ''; wasteSlot.innerHTML = '';
  if (S.stock.length) {
    const back = document.createElement('div');
    back.className = 'card back';
    back.innerHTML = '<div class="pip">◆</div>';
    back.title = 'Draw a card (House +15)';
    back.addEventListener('click', drawStock);
    stockSlot.appendChild(back);
  } else {
    const empty = document.createElement('div');
    empty.className = 'card emptySlot';
    empty.innerHTML = '<div class="pip" style="font-size:20px">EMPTY</div>';
    stockSlot.appendChild(empty);
  }
  const top = wasteTop(S);
  if (top) {
    const el = cardEl(top, 'free');
    if (selected === top) el.classList.add('selected');
    el.addEventListener('click', () => onCardClick(top, el));
    wasteSlot.appendChild(el);
  } else {
    const empty = document.createElement('div');
    empty.className = 'card emptySlot';
    empty.innerHTML = '<div class="pip" style="font-size:34px">13</div>';
    wasteSlot.appendChild(empty);
  }
  // house hand: five face-down cards that thin out as you clear rows
  const hand = $('houseHand');
  hand.innerHTML = '';
  const houseCards = Math.max(1, Math.ceil(cardsLeft() / 6));
  for (let i = 0; i < houseCards; i++) {
    const m = document.createElement('div');
    m.className = 'mini';
    m.style.left = (18 + i * 30) + 'px';
    m.style.transform = `rotate(${(i - (houseCards - 1) / 2) * 7}deg)`;
    hand.appendChild(m);
  }
  // HUD
  $('score').textContent = S.score;
  $('combo').textContent = '×' + S.combo;
  $('comboStat').classList.toggle('hot', S.combo > 1);
  $('left').textContent = cardsLeft();
  $('houseScore').textContent = S.house;
  $('houseBig').textContent = S.house;
  $('stockN').textContent = S.stock.length;
  const cleared = 28 - cardsLeft();
  $('progress').style.width = (cleared / 28 * 100) + '%';
  $('progressTxt').textContent = cleared + ' / 28 cards';
  $('timer').textContent = fmtTime(elapsed());
}
function say(html) { $('msg').innerHTML = html; $('status').textContent = $('msg').textContent; }

// ---------- effects ----------
function burst(x, y, colors = ['#ffd977', '#fff3d6', '#7be3b0', '#ff7b86']) {
  const stage = $('stage');
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.background = colors[i % colors.length];
    p.style.left = x + 'px'; p.style.top = y + 'px';
    stage.appendChild(p);
    const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 55 + Math.random() * 75;
    p.animate([
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
      { transform: `translate(${Math.cos(ang) * dist - 4}px, ${Math.sin(ang) * dist + 46}px) scale(.25)`, opacity: 0 },
    ], { duration: 620 + Math.random() * 260, easing: 'cubic-bezier(.2,.8,.4,1)' })
      .onfinish = () => p.remove();
  }
}
function floatText(x, y, text) {
  const el = document.createElement('div');
  el.className = 'floatScore';
  el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  $('stage').appendChild(el);
  el.animate([
    { transform: 'translate(-50%,-50%)', opacity: 1 },
    { transform: 'translate(-50%,-190%)', opacity: 0 },
  ], { duration: 950, easing: 'ease-out' }).onfinish = () => el.remove();
}
function cardCenter(card) {
  if (card.where === 'pyramid') return [pyrX(card.row, card.col) + CARD_W / 2, pyrY(card.row) + CARD_H / 2];
  return [196, 632]; // waste slot centre in stage coordinates
}

// ---------- actions ----------
function removeCards(cards, points, label) {
  snapshot();
  for (const c of cards) {
    const [x, y] = cardCenter(c);
    burst(x, y);
    if (c.where === 'waste') S.waste = S.waste.filter((w) => w !== c);
    c.gone = true;
  }
  const gained = points * S.combo;
  S.score += gained;
  S.pairs++;
  const [fx, fy] = cardCenter(cards[0]);
  floatText(fx, fy - 30, '+' + gained);
  S.combo = Math.min(S.combo + 1, 9);
  S.bestCombo = Math.max(S.bestCombo, S.combo);
  selected = null;
  say(label + ' <b>+' + gained + '</b>' + (S.combo > 2 ? ' — combo ×' + S.combo + ' building!' : ''));
  render();
  checkEnd();
}

function onCardClick(card, el) {
  if (!playing || S.over) return;
  const playable = card.where === 'waste' || isFree(S, card);
  if (!playable) {
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    sfx.bad();
    say(cardName(card) + ' is covered — clear the two cards below it first.');
    return;
  }
  if (card.rank === 13) { sfx.king(); removeCards([card], 150, '♛ King ' + cardName(card) + ' clears alone!'); return; }
  if (selected === card) { selected = null; render(); return; }
  if (!selected) {
    selected = card; sfx.pick(); render();
    say('<b>' + cardName(card) + '</b> selected — find a <b>' + RANKS[13 - card.rank] + '</b> to make 13.');
    return;
  }
  if (selected.rank + card.rank === 13) {
    sfx.pair(S.combo);
    removeCards([selected, card], 100,
      cardName(selected) + ' + ' + cardName(card) + ' = 13. Pair cleared!');
  } else {
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    sfx.bad();
    say(cardName(selected) + ' + ' + cardName(card) + ' = ' + (selected.rank + card.rank) +
        ', not 13. <b>' + cardName(card) + '</b> selected instead — it needs a <b>' +
        RANKS[13 - card.rank] + '</b>.');
    selected = card;
    render();
  }
}

function drawStock() {
  if (!playing || S.over) return;
  if (!S.stock.length) { sfx.bad(); say('The stock is empty — no more draws.'); return; }
  snapshot();
  const card = S.stock.pop();
  card.where = 'waste';
  S.waste.push(card);
  S.draws++;
  S.house += HOUSE_PER_DRAW;
  S.combo = 1;
  selected = null;
  sfx.draw();
  say('Drew <b>' + cardName(card) + '</b> into your hand. House +' + HOUSE_PER_DRAW +
      (card.rank === 13 ? ' — a King! Click it to clear it alone.' :
       ' — pair it with a <b>' + RANKS[13 - card.rank] + '</b>.'));
  render();
  checkEnd();
}

function hint() {
  if (!playing || S.over) return;
  const moves = findMoves(S);
  if (!moves.length) {
    say(S.stock.length ? 'No pair on the table — <b>draw from the stock</b>.'
                       : 'No moves left and the stock is empty…');
    if (S.stock.length) {
      const back = $('stockSlot').querySelector('.card');
      if (back) { back.classList.add('hintGlow'); setTimeout(() => back.classList.remove('hintGlow'), 1400); }
    }
    return;
  }
  // Prefer a pyramid-only move so the hint teaches the clearing line.
  moves.sort((a, b) => (a.some((c) => c.where === 'waste') ? 1 : 0) -
                       (b.some((c) => c.where === 'waste') ? 1 : 0));
  const move = moves[0];
  for (const c of move) {
    const el = document.querySelector(`.card[data-id="${c.id}"]`);
    if (el) { el.classList.add('hintGlow'); setTimeout(() => el.classList.remove('hintGlow'), 1500); }
  }
  sfx.pick();
  say(move.length === 1
    ? 'Hint: the <b>King ' + cardName(move[0]) + '</b> clears alone.'
    : 'Hint: <b>' + cardName(move[0]) + ' + ' + cardName(move[1]) + ' = 13</b>.');
}

function undo() {
  if (!playing || !undoStack.length) { if (playing) say('Nothing to undo yet.'); return; }
  restore(undoStack.pop());
  sfx.draw();
  say('Undone. The pyramid remembers nothing.');
  render();
}

function checkEnd() {
  if (cardsLeft() === 0) return endGame(true);
  if (!S.stock.length && findMoves(S).length === 0) return endGame(false);
}

function endGame(won) {
  S.over = true; S.won = won; playing = false;
  clearInterval(timerId);
  if (won) {
    const timeBonus = Math.max(0, 600 - Math.floor(elapsed()) * 2);
    const stockBonus = S.stock.length * 25;
    S.score += timeBonus + stockBonus;
    sfx.win();
    for (let i = 0; i < 5; i++)
      setTimeout(() => burst(320 + i * 160, 240 + (i % 2) * 90), i * 140);
    $('endTitle').textContent = 'PYRAMID CLEARED!';
    $('endSub').textContent = S.score > S.house ? 'YOU WIN — HOUSE BEATEN' : 'YOU WIN';
    $('endText').innerHTML = 'Every card cleared in <b>' + fmtTime(elapsed()) + '</b> with ' +
      S.stock.length + ' stock cards to spare. Time bonus +' + timeBonus +
      ', stock bonus +' + stockBonus + '.';
  } else {
    sfx.lose();
    $('endTitle').textContent = 'THE HOUSE WINS';
    $('endSub').textContent = 'NO PAIRS LEFT';
    $('endText').innerHTML = 'The stock is dry and no free cards add up to 13. ' +
      cardsLeft() + ' pyramid cards still stand — but every deal can be won. Deal again?';
  }
  $('endScore').textContent = S.score;
  $('endHouse').textContent = S.house;
  $('endTime').textContent = fmtTime(elapsed());
  $('endCombo').textContent = '×' + S.bestCombo;
  render();
  setTimeout(() => $('endOverlay').classList.remove('hidden'), won ? 900 : 500);
}

// ---------- flow ----------
function startGame(seed, { dealAnim = true } = {}) {
  S = newState(seed);
  selected = null;
  undoStack = [];
  elapsedBefore = 0;
  startedAt = Date.now();
  playing = true;
  $('titleOverlay').classList.add('hidden');
  $('endOverlay').classList.add('hidden');
  clearInterval(timerId);
  timerId = setInterval(() => { $('timer').textContent = fmtTime(elapsed()); }, 250);
  render(dealAnim);
  say('Find two glowing cards that make <b>13</b> — Kings clear alone.');
}

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  $('stage').style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage);

$('playBtn').addEventListener('click', () => { sfx.pair(1); startGame(seedCounter); });
$('againBtn').addEventListener('click', () => { seedCounter += 101; startGame(seedCounter); });
$('drawBtn').addEventListener('click', drawStock);
$('hintBtn').addEventListener('click', hint);
$('undoBtn').addEventListener('click', undo);
$('newBtn').addEventListener('click', () => { seedCounter += 101; startGame(seedCounter); });
$('soundBtn').addEventListener('click', (e) => {
  soundOn = !soundOn;
  e.target.textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';
  if (soundOn) sfx.pick();
});
addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); playing ? drawStock() : $('playBtn').click(); }
  else if (e.key === 'Enter' && !playing) ($('endOverlay').classList.contains('hidden') ? $('playBtn') : $('againBtn')).click();
  else if (e.key === 'h' || e.key === 'H') hint();
  else if (e.key === 'u' || e.key === 'U') undo();
  else if (e.key === 'n' || e.key === 'N') { seedCounter += 101; startGame(seedCounter); }
  else if (e.key === 'm' || e.key === 'M') $('soundBtn').click();
});

// ---------- boot + screenshot staging (?shot=start|play|end&seed=N) ----------
fitStage();
S = newState(seedCounter);
render(false);

if (SHOT === 'play' || SHOT === 'end') {
  // Stage a believable mid/end game by replaying the deal's own solution:
  // clear the first solution groups, draw twice, select a free card.
  startGame(seedCounter, { dealAnim: false });
  const groupsToClear = SHOT === 'end' ? S.solution.length : 6;
  for (let g = 0; g < groupsToClear; g++) {
    for (const id of S.solution[g]) S.pyramid[id].gone = true;
    S.score += 100 * Math.min(g + 1, 5);
    S.pairs++;
  }
  S.combo = SHOT === 'end' ? 6 : 4;
  S.bestCombo = 6;
  if (SHOT === 'play') {
    for (let i = 0; i < 2; i++) {
      const c = S.stock.pop(); c.where = 'waste'; S.waste.push(c);
      S.house += HOUSE_PER_DRAW; S.draws++;
    }
    const free = S.pyramid.find((c) => isFree(S, c) && c.rank !== 13);
    selected = free || null;
    elapsedBefore = 47; startedAt = Date.now();
    render(false);
    if (free) say('<b>' + cardName(free) + '</b> selected — find a <b>' +
                  RANKS[13 - free.rank] + '</b> to make 13. Combo ×4!');
  } else {
    elapsedBefore = 83; startedAt = Date.now();
    endGame(true);
    $('endOverlay').classList.remove('hidden'); // no wait in a screenshot
  }
} else if (SHOT === 'start') {
  // Title screen over a freshly dealt pyramid (already rendered above).
  say('Press <b>Play</b> — every deal can be won.');
}
