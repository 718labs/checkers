import "./pwa.js?v=20261223-check01";
import {
  BLACK, WHITE, colorOf, isKing, isDark, rowOf, colOf, squareName,
  legalMoves, countPieces, createGame, playMove, playEndTurn, undo,
  resign, agreeDraw,
} from "./engine.js";

const $ = (id) => document.getElementById(id);
const SAVE_KEY = "checkers-save-v1";
const STATS_KEY = "checkers-stats-v1";
const PREFS_KEY = "checkers-prefs-v1";

let game = createGame();
let selected = null;
let statsCounted = false;
let names = { black: "Black", white: "White" };
let prefs = { theme: "dark", sound: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY) || "{}")); } catch {}
document.documentElement.dataset.theme = prefs.theme;

// --- sound (Web Audio, no assets) ---
let audioCtx = null;
function beep(freq, dur = 0.09, type = "sine", gain = 0.12) {
  if (!prefs.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch {}
}
const snd = {
  select: () => beep(520, 0.05),
  move: () => beep(330, 0.08, "triangle"),
  capture: () => { beep(660, 0.08, "triangle"); setTimeout(() => beep(880, 0.1, "triangle"), 70); },
  king: () => [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.12, "triangle"), i * 90)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.16, "triangle"), i * 120)),
  bad: () => beep(180, 0.1, "square", 0.06),
};

function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._h); toast._h = setTimeout(() => (t.hidden = true), 2600);
}

// --- persistence ---
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ game, names, statsCounted }));
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
}
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (raw && raw.game && raw.game.state && Array.isArray(raw.game.state.board)) {
      game = raw.game; names = { ...names, ...raw.names }; statsCounted = !!raw.statsCounted;
    }
  } catch {}
}
function loadStats() {
  try { return { games: 0, blackWins: 0, whiteWins: 0, draws: 0, ...JSON.parse(localStorage.getItem(STATS_KEY) || "{}") }; }
  catch { return { games: 0, blackWins: 0, whiteWins: 0, draws: 0 }; }
}
function countStats(delta) {
  const s = loadStats(), st = game.state;
  s.games += delta;
  if (st.winner === BLACK) s.blackWins += delta;
  else if (st.winner === WHITE) s.whiteWins += delta;
  else s.draws += delta;
  try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch {}
}

// --- rendering ---
const boardEl = $("board");
const squares = [];
for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
  const b = document.createElement("button");
  b.className = "square " + (isDark(r, c) ? "dark" : "light");
  b.dataset.index = r * 8 + c;
  b.setAttribute("role", "gridcell");
  // Pointer Events unify mouse, trackpad, touch, and pen in one path.
  // pointerdown gives immediate gamey response on every input type;
  // there is no separate click-only or touch-only route.
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); onSquare(r * 8 + c); });
  boardEl.appendChild(b); squares.push(b);
}

function render() {
  const st = game.state;
  const moves = legalMoves(st);
  const movable = new Set(moves.map((m) => m.from));
  const mustCapture = st.forcedCaptures && moves.some((m) => m.capture !== null);
  const dests = selected !== null ? moves.filter((m) => m.from === selected) : [];
  const last = game.history.length ? game.history[game.history.length - 1] : null;

  for (let i = 0; i < 64; i++) {
    const el = squares[i], p = st.board[i];
    el.classList.toggle("selected", i === selected);
    el.classList.toggle("movable", !st.over && movable.has(i) && i !== selected);
    el.classList.toggle("must-capture", !st.over && mustCapture && movable.has(i));
    el.setAttribute("aria-label", squareName(i) + (p ? " " + colorOf(p) + (isKing(p) ? " king" : " piece") : " empty"));
    el.innerHTML = "";
    if (p) {
      const piece = document.createElement("span");
      piece.className = "piece " + colorOf(p);
      piece.textContent = isKing(p) ? "♛" : "";
      el.appendChild(piece);
    }
    const dest = dests.find((m) => m.to === i);
    if (dest) {
      const dot = document.createElement("span");
      dot.className = "dest-dot" + (dest.capture !== null ? " capture" : "");
      el.appendChild(dot);
    }
  }

  const counts = countPieces(st.board);
  $("score-black").textContent = counts.black;
  $("score-white").textContent = counts.white;
  $("card-black").classList.toggle("active", !st.over && st.turn === BLACK);
  $("card-white").classList.toggle("active", !st.over && st.turn === WHITE);
  $("name-black").value = names.black;
  $("name-white").value = names.white;
  $("turn-label").textContent = st.over
    ? "Game over"
    : st.chainFrom !== null
      ? names[st.turn] + " jumps again!"
      : names[st.turn] + " to move" + (mustCapture ? " — capture!" : "");
  $("captures-state").textContent = st.forcedCaptures ? "Forced" : "Free";
  $("captures-btn").setAttribute("aria-pressed", String(st.forcedCaptures));
  $("endturn-btn").hidden = !st.canEndTurn;
  $("undo-btn").disabled = !game.history.length;
  $("move-count").textContent = game.history.length ? "(" + game.history.length + ")" : "";
  $("history").innerHTML = game.history.map((h) => "<li>" + h.notation + "</li>").join("");

  const overlay = $("over-overlay");
  if (st.over) {
    $("over-title").textContent = st.winner ? names[st.winner] + " wins!" : "Draw";
    $("over-detail").textContent =
      st.result === "resign" ? names[st.winner === BLACK ? WHITE : BLACK] + " resigned."
      : st.result === "draw" ? "Draw agreed."
      : st.result === "no-moves" ? names[st.winner === BLACK ? WHITE : BLACK] + " has no legal move."
      : "All pieces captured.";
    overlay.hidden = false;
  } else overlay.hidden = true;
  save();
}

function onSquare(i) {
  const st = game.state;
  if (st.over) return;
  const moves = legalMoves(st);
  if (selected !== null) {
    const move = moves.find((m) => m.from === selected && m.to === i);
    if (move) {
      const res = playMove(game, move);
      game = res.game;
      selected = game.state.chainFrom;
      if (res.crowned) snd.king();
      else if (res.captured) snd.capture();
      else snd.move();
      if (res.chained) toast(names[game.state.turn] + " must jump again!");
      if (game.state.over && !statsCounted) { countStats(1); statsCounted = true; snd.win(); }
      render();
      return;
    }
  }
  if (colorOf(st.board[i]) === st.turn && moves.some((m) => m.from === i)) {
    selected = i; snd.select(); render();
  } else if (selected !== null) {
    selected = st.chainFrom; render();
  }
}

// Buttons: native click is fired for mouse, touch, pen, and keyboard
// alike; squares above use Pointer Events. No input type is second-class.
$("undo-btn").addEventListener("click", () => {
  if (game.state.over && statsCounted) { countStats(-1); statsCounted = false; }
  game = undo(game); selected = game.state.chainFrom; snd.move(); render();
});
$("restart-btn").addEventListener("click", () => {
  if (game.history.length && !game.state.over && !confirm("Restart the game?")) return;
  game = createGame({ forcedCaptures: game.state.forcedCaptures });
  selected = null; statsCounted = false; render();
});
$("rematch-btn").addEventListener("click", () => {
  game = createGame({ forcedCaptures: game.state.forcedCaptures });
  selected = null; statsCounted = false; render();
});
$("review-btn").addEventListener("click", () => ($("over-overlay").hidden = true));
$("captures-btn").addEventListener("click", () => {
  game.state = { ...game.state, forcedCaptures: !game.state.forcedCaptures };
  selected = null;
  toast(game.state.forcedCaptures ? "Captures are forced (standard rules)." : "Free captures — kids mode.");
  render();
});
$("endturn-btn").addEventListener("click", () => {
  game = playEndTurn(game); selected = null; snd.move(); render();
});
$("draw-btn").addEventListener("click", () => {
  if (game.state.over) return;
  if (!confirm("Both players agree to a draw?")) return;
  game = { ...game, state: agreeDraw(game.state) };
  if (!statsCounted) { countStats(1); statsCounted = true; }
  render();
});
$("resign-btn").addEventListener("click", () => {
  if (game.state.over) return;
  if (!confirm(names[game.state.turn] + " resigns?")) return;
  game = { ...game, state: resign(game.state, game.state.turn) };
  if (!statsCounted) { countStats(1); statsCounted = true; }
  snd.win(); render();
});
for (const color of [BLACK, WHITE]) {
  $("name-" + color).addEventListener("input", (e) => {
    names[color] = e.target.value.trim() || (color === BLACK ? "Black" : "White");
    save();
  });
  $("name-" + color).addEventListener("change", render);
}
$("theme-btn").addEventListener("click", () => {
  const order = ["dark", "felt", "light"];
  prefs.theme = order[(order.indexOf(prefs.theme) + 1) % order.length];
  document.documentElement.dataset.theme = prefs.theme; save();
});
$("sound-btn").addEventListener("click", () => {
  prefs.sound = !prefs.sound; $("sound-btn").textContent = prefs.sound ? "♪" : "∅";
  toast(prefs.sound ? "Sound on" : "Sound off"); save();
});
$("rules-btn").addEventListener("click", () => $("rules-dialog").showModal());
$("stats-btn").addEventListener("click", () => {
  const s = loadStats();
  $("stats-body").innerHTML =
    '<div class="stat-grid">' +
    "<span>Games finished</span><b>" + s.games + "</b>" +
    "<span>" + names.black + " (Black) wins</span><b>" + s.blackWins + "</b>" +
    "<span>" + names.white + " (White) wins</span><b>" + s.whiteWins + "</b>" +
    "<span>Draws</span><b>" + s.draws + "</b></div>";
  $("stats-dialog").showModal();
});
document.querySelectorAll("[data-close]").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog").close()));

$("sound-btn").textContent = prefs.sound ? "♪" : "∅";
load();
selected = game.state.chainFrom;
render();
