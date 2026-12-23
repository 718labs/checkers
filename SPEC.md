# Checkers — Spec

718labs game. Client-only, zero-build vanilla HTML/CSS/ES modules.
Live target: https://718labs.github.io/checkers/ (GitHub Pages, `main`/root).

## Product

- Two-player pass-and-play Checkers on one device (Akito, Dec 23, 2026:
  airport family games queue, first of six). AI opponent is a later upgrade.
- Style: Five Dice collection tokens (deep slate/emerald/amber, Space
  Grotesk/Inter/JetBrains Mono), mobile-first responsive, modern clean,
  a bit gamey.
- Mobile-first: board fits phone width one-handed, no horizontal scroll,
  tap targets are full squares (≥40px at 360px wide), controls ≥52px.
- Input unified: board squares use Pointer Events (`pointerdown`), so
  mouse, trackpad, touch, and pen share one code path. Buttons use native
  click (fired for all input types + keyboard). Hover styles are gated
  behind `@media (hover: hover) and (pointer: fine)` and never required.

## Gameplay (American/English rules)

- 8×8 board, 12 pieces each on dark squares, Black first.
- Men move/capture diagonally forward; kings one square any diagonal.
- Forced captures default on (standard): capturing pieces glow, only
  captures legal. Toggle to Free (kids mode): captures optional, and
  after a jump the player may End turn instead of continuing.
- Multi-jumps chain with the same piece; crowning ends the turn.
- Legal destinations shown as dots (ring for captures); selected square
  highlighted; movable pieces pulse.
- Editable names, piece-count HUD, active-turn highlight, move history
  (algebraic, × for captures, =K for crowning), undo (exact, including
  mid-chain), restart/rematch, review board.
- Draw offer and resign, both confirmation-gated.
- Save/resume game, names, prefs, win stats (games, Black/White wins,
  draws) in localStorage. Undoing a finished game un-counts stats.
- Sounds via Web Audio with mute. Themes: dark, felt, light.

## Engine (AI-ready)

`src/engine.js` is pure, DOM-free, immutable: `initialBoard`,
`capturesFrom`, `quietFrom`, `legalMoves` (honors chain + forced rule),
`applyMove` (returns state, captured, crowned, chained), `endTurn`,
`resign`, `agreeDraw`, `countPieces`, `createGame`, `playMove`,
`playEndTurn`, `undo`. A future AI (minimax/alpha-beta) needs only
`legalMoves` + `applyMove`; note chain states keep the same side to move.

## PWA

- `manifest.webmanifest`: standalone, start_url/scope ".", theme
  `#0F172A`, icons 192/512 any + 512 maskable.
- `sw.js`: precaches app shell, cache-first static, network-first
  navigation with cache fallback, skipWaiting/clients.claim, old-cache
  cleanup. Offline play after first load.
- `src/pwa.js`: SW registration + install affordance
  (beforeinstallprompt button; iOS Share → Add to Home Screen hint;
  dismissible, remembered, hidden when standalone).
- Rules dialog includes permanent "Install on your phone" section.

## Asset versioning

CSS/JS entry assets carry shared `?v=YYYYMMDD-<short-sha>`. Bump the
version in `index.html`, the `pwa.js` import in `src/app.js`, and the
`sw.js` CACHE name + SHELL URLs together on any CSS/JS change.

## Tests

`npm test` — engine (openings, forced/free captures, multi-jump chain,
king capture directions, crowning ends turn, win by capture/no-moves,
undo, resign/draw, random playouts) + PWA/input wiring.
`npm run check` — syntax.
