// Checkers engine — pure, DOM-free, immutable. AI-ready: a future
// opponent needs only legalMoves(state) + applyMove(state, move).
//
// Board: 64 cells, index = row*8+col. Row 0 is White's back rank (top),
// row 7 is Black's back rank (bottom). Playable squares are dark:
// (row+col) odd. Pieces: "b"/"B" black man/king, "w"/"W" white man/king,
// null empty. Black moves first, toward row 0. American/English rules:
// men move and capture diagonally forward only; kings move/capture one
// square any diagonal; captures mandatory when forcedCaptures is on;
// multi-jumps continue with the same piece; a man reaching the king
// row is crowned and the turn ends (even mid-jump).

export const BLACK = "black";
export const WHITE = "white";

export const idx = (r, c) => r * 8 + c;
export const rowOf = (i) => Math.floor(i / 8);
export const colOf = (i) => i % 8;
export const inBoard = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const isDark = (r, c) => (r + c) % 2 === 1;
export const colorOf = (p) => (!p ? null : p.toLowerCase() === "b" ? BLACK : WHITE);
export const isKing = (p) => p === "B" || p === "W";
export const opponent = (color) => (color === BLACK ? WHITE : BLACK);
export const squareName = (i) => "abcdefgh"[colOf(i)] + (8 - rowOf(i));

export function initialBoard() {
  const board = Array(64).fill(null);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      if (!isDark(r, c)) continue;
      if (r < 3) board[idx(r, c)] = "w";
      else if (r > 4) board[idx(r, c)] = "b";
    }
  return board;
}

function dirsFor(piece) {
  if (isKing(piece)) return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return colorOf(piece) === BLACK ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
}

// Capture moves (single jumps) for the piece at `from`.
export function capturesFrom(board, from) {
  const piece = board[from];
  if (!piece) return [];
  const r = rowOf(from), c = colOf(from), moves = [];
  for (const [dr, dc] of dirsFor(piece)) {
    const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
    if (!inBoard(lr, lc)) continue;
    const mid = board[idx(mr, mc)];
    if (mid && colorOf(mid) !== colorOf(piece) && !board[idx(lr, lc)])
      moves.push({ from, to: idx(lr, lc), capture: idx(mr, mc) });
  }
  return moves;
}

// Quiet (non-capture) moves for the piece at `from`.
export function quietFrom(board, from) {
  const piece = board[from];
  if (!piece) return [];
  const r = rowOf(from), c = colOf(from), moves = [];
  for (const [dr, dc] of dirsFor(piece)) {
    const nr = r + dr, nc = c + dc;
    if (inBoard(nr, nc) && !board[idx(nr, nc)])
      moves.push({ from, to: idx(nr, nc), capture: null });
  }
  return moves;
}

export function createState({ board = initialBoard(), turn = BLACK, forcedCaptures = true, chainFrom = null } = {}) {
  return { board: board.slice(), turn, forcedCaptures, chainFrom, over: false, winner: null, result: null };
}

// All legal moves for the side to move, honoring chain continuation
// (multi-jump) and the forced-capture rule.
export function legalMoves(state) {
  if (state.over) return [];
  if (state.chainFrom !== null) return capturesFrom(state.board, state.chainFrom);
  const captures = [], quiet = [];
  for (let i = 0; i < 64; i++) {
    if (colorOf(state.board[i]) !== state.turn) continue;
    captures.push(...capturesFrom(state.board, i));
    quiet.push(...quietFrom(state.board, i));
  }
  if (captures.length && state.forcedCaptures) return captures;
  return captures.concat(quiet);
}

export function countPieces(board) {
  const counts = { black: 0, white: 0, blackKings: 0, whiteKings: 0 };
  for (const p of board) {
    if (!p) continue;
    counts[colorOf(p)]++;
    if (isKing(p)) counts[colorOf(p) + "Kings"]++;
  }
  return counts;
}

function finishIfOver(state) {
  const counts = countPieces(state.board);
  if (counts[state.turn] === 0 || legalMovesRaw(state).length === 0) {
    state.over = true;
    state.winner = opponent(state.turn);
    state.result = counts[state.turn] === 0 ? "captured-all" : "no-moves";
  }
  return state;
}
// legalMoves without the over-check (used inside finishIfOver).
function legalMovesRaw(state) {
  const saved = state.over; state.over = false;
  const moves = legalMoves(state); state.over = saved;
  return moves;
}

// Apply one step (quiet move or single jump). Returns a NEW state plus
// event info. If a jump can continue, turn stays and chainFrom is set.
export function applyMove(state, move) {
  const legal = legalMoves(state);
  const match = legal.find((m) => m.from === move.from && m.to === move.to);
  if (!match) throw new Error(`Illegal move ${move.from}->${move.to}`);
  const board = state.board.slice();
  let piece = board[match.from];
  board[match.from] = null;
  let captured = null;
  if (match.capture !== null) { captured = board[match.capture]; board[match.capture] = null; }
  let crowned = false;
  if (!isKing(piece) && (rowOf(match.to) === 0 || rowOf(match.to) === 7)) {
    piece = piece.toUpperCase(); crowned = true;
  }
  board[match.to] = piece;

  const next = { ...state, board, chainFrom: null, over: false, winner: null, result: null };
  let chained = false;
  if (match.capture !== null && !crowned && capturesFrom(board, match.to).length) {
    if (state.forcedCaptures) { next.chainFrom = match.to; chained = true; }
    else { next.chainFrom = match.to; next.canEndTurn = true; chained = true; }
  }
  if (!chained) { next.turn = opponent(state.turn); next.canEndTurn = false; }
  else next.canEndTurn = !state.forcedCaptures;
  finishIfOver(next);
  return { state: next, move: match, captured, crowned, chained: chained && !next.over };
}

// Kids mode only: decline a further jump and end the turn.
export function endTurn(state) {
  if (!state.canEndTurn) throw new Error("Cannot end turn now");
  const next = { ...state, board: state.board.slice(), turn: opponent(state.turn), chainFrom: null, canEndTurn: false };
  finishIfOver(next);
  return next;
}

export function resign(state, color) {
  return { ...state, board: state.board.slice(), over: true, winner: opponent(color), result: "resign", chainFrom: null, canEndTurn: false };
}

export function agreeDraw(state) {
  return { ...state, board: state.board.slice(), over: true, winner: null, result: "draw", chainFrom: null, canEndTurn: false };
}

export function moveNotation(move, crowned = false) {
  return squareName(move.from) + (move.capture !== null ? "×" : "–") + squareName(move.to) + (crowned ? "=K" : "");
}

// Game wrapper with history/undo. History entries are full prior states
// plus notation, so undo is exact (including mid-chain steps).
export function createGame(options = {}) {
  return { state: createState(options), history: [] };
}

export function playMove(game, move) {
  const { state, move: applied, captured, crowned, chained } = applyMove(game.state, move);
  return {
    game: {
      state,
      history: [...game.history, { state: game.state, notation: moveNotation(applied, crowned), color: game.state.turn }],
    },
    captured, crowned, chained,
  };
}

export function playEndTurn(game) {
  return { state: endTurn(game.state), history: [...game.history, { state: game.state, notation: "end turn", color: game.state.turn }] };
}

export function undo(game) {
  if (!game.history.length) return game;
  const last = game.history[game.history.length - 1];
  return { state: last.state, history: game.history.slice(0, -1) };
}
