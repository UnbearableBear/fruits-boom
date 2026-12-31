# Fruits Boom: notes for coding agents

A web game for young children (3 to 6 years old). Everything is in English: code, comments, docs and the few words in the interface. See README.md for the setup and the structure.

## Commands

- `npm run dev`: development server.
- `npm run check`: format, lint and type check. `npx vp check --fix` fixes what it can.
- `npm test`: all tests. They need Google Chrome, and save pictures in `screenshots/`.
- `npm run build`: production build in `dist/`.

Run `npm run check` and `npm test` after each change. The toolchain is Vite+ (`vp`); its docs are in `node_modules/vite-plus/docs`. Import `defineConfig` from `vite-plus` and the test functions from `vite-plus/test`, never from `vite` or `vitest`.

## Contributing

- `main` is protected: work on a branch and open a pull request. Only the maintainer merges.
- Never commit `dist/`.
- Each pull request is checked by `.github/workflows/ci.yml`. A merge into `main` puts the game online at https://fruits-boom.com (Cloudflare Workers, see `wrangler.jsonc`).
- Every file in `dist/` must be downloadable, or offline mode fails to install: no `_headers` or `_redirects` in `public/`.

## Good to know

- No framework and no runtime dependency: one canvas, drawn by one loop, `step(dt)` then `draw()` (`src/loop.ts`). Do not add an animation library: it would bring a second clock.
- Everything that changes during the game is in the `game` object (`src/state.ts`). Phases: `home`, `playing`, `results`.
- `view` (`src/view.ts`): `W` and `H` are the screen size, `D` the canvas pixels per CSS pixel (full resolution on computers, capped on phones), `S` is the drawing scale (= `H` in landscape), `R` the base fruit radius. Use `S` for sizes and particle speeds, `W` and `H` for positions.
- Everything must work in portrait and landscape, including a rotation during a round (`resize()`).
- Modules import each other in circles: only use imports inside functions, not while a module loads, except from `util.ts`, `view.ts` and `state.ts`.
- Moving shapes (`fill`, `stroke`, `clip`) are slow on phones, in Firefox above all: draw what does not change with `drawStill()` or `drawDisc()` (`src/sprites.ts`), which paint an image once. Never repaint an image on every frame.
- The landscape is drawn over the fireworks: they must stay in the background.
- Sounds: every `src/sounds/*.mp3` is loaded, under its file name. List new ones in CREDITS.md.
- `src/service-worker.js` is completed by the `offline` plugin in `vite.config.ts`. It is only active in the production build.
- `tests/driver.ts` runs in the page and plays the game faster than real time. Use it for new tests.

## Design choices to respect

- The children cannot read: no words on screen during the game. Only the settings panel, for grown-ups, has some.
- Sounds: real recordings only. Nothing metallic or synthetic, no notes or melody during the game, no voices. Fireworks and trees are silent, no applause on streaks. One piece of music only, at the final party, with a fade-in.
- Fruits split exactly along the stroke, not through the middle.
- Giant fruit: only one, the last fruit of the round. It is slashed freely, then an explosion button. It swells as a whole while its cuts light up, then the pieces drift apart slowly, exactly along the strokes.
- Only the sun and the moon react to a tap: they cast stars. Everything else is slashed, including the fruits dancing at the end.
- No burps, no farts.
- Thin fireworks, only every other time during the game.
- Characters only appear at the end. They dance but do not spin around, and have no arms or legs.
- The moon replaces the sun during the night party: one sets behind the hills, then the other rises.
- Already tried and rejected: vibrations, a hand showing the gesture, a child lock, synthetic voices, congratulation messages.
- Pastel cartoon style, in an original world (no existing characters).
