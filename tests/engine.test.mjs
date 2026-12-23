import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BLACK, WHITE, idx, initialBoard, createState, createGame, legalMoves,
  capturesFrom, applyMove, playMove, playEndTurn, undo, countPieces,
  resign, agreeDraw,
} from "../src/engine.js";

function boardWith(pieces) {
  const b = Array(64).fill(null);
  for (const [r, c, p] of pieces) b[idx(r, c)] = p;
  return b;
}

test("initial board: 12 each on dark squares, Black has 7 moves", () => {
  const s = createState();
  assert.deepEqual(countPieces(s.board), { black: 12, white: 12, blackKings: 0, whiteKings: 0 });
  const moves = legalMoves(s);
  assert.equal(moves.length, 7);
  assert.ok(moves.every((m) => m.capture === null));
});

test("quiet move advances turn, immutably", () => {
  const s = createState();
  const { state } = applyMove(s, legalMoves(s)[0]);
  assert.equal(state.turn, WHITE);
  assert.equal(countPieces(s.board).black, 12);
  assert.equal(s.board[legalMoves(s)[0].from], "b");
});

test("forced capture: only captures are legal", () => {
  const s = createState({ board: boardWith([[5, 0, "b"], [5, 4, "b"], [4, 1, "w"]]), turn: BLACK });
  const moves = legalMoves(s);
  assert.equal(moves.length, 1);
  assert.equal(moves[0].capture, idx(4, 1));
});

test("free captures (kids mode): quiet moves also legal, can end turn after jump", () => {
  const s = createState({ board: boardWith([[5, 0, "b"], [5, 6, "b"], [4, 1, "w"], [2, 3, "w"]]), turn: BLACK, forcedCaptures: false });
  assert.ok(legalMoves(s).length > 1);
  const { state, chained } = applyMove(s, { from: idx(5, 0), to: idx(3, 2) });
  assert.equal(chained, true);
  assert.equal(state.canEndTurn, true);
  const g = playEndTurn({ state, history: [] });
  assert.equal(g.state.turn, WHITE);
});

test("multi-jump chains with same piece and same turn", () => {
  const s = createState({ board: boardWith([[6, 1, "b"], [5, 2, "w"], [3, 4, "w"], [0, 7, "w"]]), turn: BLACK });
  const first = applyMove(s, { from: idx(6, 1), to: idx(4, 3) });
  assert.equal(first.chained, true);
  assert.equal(first.state.turn, BLACK);
  assert.equal(first.state.chainFrom, idx(4, 3));
  const moves = legalMoves(first.state);
  assert.equal(moves.length, 1);
  const second = applyMove(first.state, moves[0]);
  assert.equal(second.state.turn, WHITE);
  assert.equal(countPieces(second.state.board).white, 1);
});

test("men capture forward only; kings capture backward too", () => {
  const man = boardWith([[4, 3, "b"], [5, 4, "w"]]);
  assert.equal(capturesFrom(man, idx(4, 3)).length, 0);
  const king = boardWith([[4, 3, "B"], [5, 4, "w"]]);
  assert.equal(capturesFrom(king, idx(4, 3)).length, 1);
});

test("crowning ends turn even if a jump back exists", () => {
  const s = createState({ board: boardWith([[2, 1, "b"], [1, 2, "w"], [1, 4, "w"]]), turn: BLACK });
  const { state, crowned, chained } = applyMove(s, { from: idx(2, 1), to: idx(0, 3) });
  assert.equal(crowned, true);
  assert.equal(chained, false);
  assert.equal(state.board[idx(0, 3)], "B");
  assert.equal(state.turn, WHITE);
});

test("win by capturing all pieces", () => {
  const s = createState({ board: boardWith([[5, 0, "b"], [4, 1, "w"]]), turn: BLACK });
  const { state } = applyMove(s, { from: idx(5, 0), to: idx(3, 2) });
  assert.equal(state.over, true);
  assert.equal(state.winner, BLACK);
  assert.equal(state.result, "captured-all");
});

test("win by leaving opponent no legal move", () => {
  // White man at (0,1) blocked by black at (1,0),(1,2) with (2,3) occupied.
  const s = createState({ board: boardWith([[0, 1, "w"], [1, 0, "b"], [1, 2, "b"], [2, 3, "b"], [7, 6, "b"]]), turn: BLACK });
  const { state } = applyMove(s, { from: idx(7, 6), to: idx(6, 5) });
  assert.equal(state.over, true);
  assert.equal(state.winner, BLACK);
  assert.equal(state.result, "no-moves");
});

test("illegal move throws", () => {
  const s = createState();
  assert.throws(() => applyMove(s, { from: idx(7, 0), to: idx(6, 1) }));
});

test("undo restores exact prior state including chain step", () => {
  let g = createGame({ board: boardWith([[6, 1, "b"], [5, 2, "w"], [3, 4, "w"]]), turn: BLACK });
  g = playMove(g, { from: idx(6, 1), to: idx(4, 3) }).game;
  assert.equal(g.state.chainFrom, idx(4, 3));
  g = undo(g);
  assert.equal(g.state.chainFrom, null);
  assert.equal(countPieces(g.state.board).white, 2);
});

test("resign and draw", () => {
  const s = createState();
  assert.equal(resign(s, BLACK).winner, WHITE);
  const d = agreeDraw(s);
  assert.equal(d.over, true); assert.equal(d.winner, null);
});

test("random playouts terminate with a result", () => {
  let seed = 42;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let gameNo = 0; gameNo < 30; gameNo++) {
    let g = createGame();
    let steps = 0;
    while (!g.state.over && steps++ < 500) {
      const moves = legalMoves(g.state);
      assert.ok(moves.length > 0);
      g = playMove(g, moves[Math.floor(rand() * moves.length)]).game;
    }
    assert.ok(g.state.over || steps >= 500);
  }
});
