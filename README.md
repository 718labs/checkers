# Checkers

Two-player pass-and-play Checkers in the browser — part of the 718labs
games suite. Client-only, zero-build vanilla HTML/CSS/ES modules.

- Forced captures (standard rules) or Free mode for younger kids
- Multi-jumps, kings, legal-move highlights, undo, move history
- Draw offer, resign, editable names, win stats in localStorage
- Installable PWA: full-screen, offline after first load
- Mobile-first; mouse, trackpad, touch, and pen all supported

## Develop

```sh
npm test        # engine + PWA tests
npm run check   # syntax
python3 -m http.server 8000   # local serve
```

## Deploy

GitHub Pages from `main`/root: https://718labs.github.io/checkers/

CSS/JS assets are versioned `?v=YYYYMMDD-<short-sha>`; bump the version
in `index.html`, the `pwa.js` import, and `sw.js` CACHE + SHELL together
on any CSS/JS change. See SPEC.md.
